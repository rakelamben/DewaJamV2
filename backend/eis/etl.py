from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Any
from uuid import uuid4

import httpx

from auth import InternalUser

from .analytics import compute_rfm_segments, to_float, to_int
from .database import EIS_SCHEMA, OLTP_SCHEMA, request, upsert_rows


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _personnel_id(user: InternalUser) -> str | None:
    return user.entity_id if user.entity_type == "personnel" else None


async def run_eis_etl(
    client: httpx.AsyncClient,
    user: InternalUser,
    *,
    date_from: date,
    date_to: date,
    snapshot_date: date,
    run_rfm_snapshot: bool = True,
) -> dict[str, Any]:
    """Idempotent ETL using PostgREST upsert (resolution=merge-duplicates)."""
    run_id = str(uuid4())
    started_at = _now_iso()
    etl_logged = False
    try:
        await request(
            client,
            "POST",
            "etl_runs",
            schema=EIS_SCHEMA,
            body={
                "run_id": run_id,
                "date_from": date_from.isoformat(),
                "date_to": date_to.isoformat(),
                "snapshot_date": snapshot_date.isoformat(),
                "status": "running",
                "summary": {},
                "triggered_by": _personnel_id(user),
                "started_at": started_at,
            },
            prefer="return=minimal",
        )
        etl_logged = True
    except RuntimeError:
        etl_logged = False

    try:
        # 1. Extract Sales Daily Summary (MIS -> fallback to transactions if empty)
        mis_daily = await request(
            client,
            "GET",
            "mis_daily_sales_summary",
            schema=OLTP_SCHEMA,
            params={
                "select": "*",
                "and": f"(summary_date.gte.{date_from.isoformat()},summary_date.lte.{date_to.isoformat()})",
                "order": "summary_date.asc",
                "limit": "10000",
            },
        )
        sales_fact_rows: list[dict[str, Any]] = []
        now_ts = _now_iso()

        if mis_daily:
            for row in mis_daily:
                sales_fact_rows.append(
                    {
                        "fact_date": str(row.get("summary_date")),
                        "channel": str(row.get("channel") or "pos"),
                        "transaction_count": to_int(row.get("jumlah_transaksi")),
                        "cancelled_transaction_count": to_int(row.get("jumlah_transaksi_batal")),
                        "item_count": to_int(row.get("jumlah_item_terjual")),
                        "gross_sales": to_float(row.get("gross_sales")),
                        "shipping_revenue": to_float(row.get("pendapatan_ongkir")),
                        "total_revenue": to_float(row.get("total_pendapatan") or row.get("gross_sales")),
                        "total_cost": to_float(row.get("total_hpp")),
                        "gross_profit": to_float(row.get("gross_profit")),
                        "unique_customer_count": to_int(row.get("pelanggan_unik")),
                        "new_customer_count": to_int(row.get("pelanggan_baru")),
                        "source_generated_at": row.get("generated_at"),
                        "etl_loaded_at": now_ts,
                    }
                )
        else:
            trx_rows = await request(
                client,
                "GET",
                "transactions",
                schema=OLTP_SCHEMA,
                params={
                    "select": "transaction_id,customer_id,tanggal_transaksi,total_harga,subtotal,shipping_fee,status,channel",
                    "and": f"(tanggal_transaksi.gte.{date_from.isoformat()}T00:00:00+07:00,tanggal_transaksi.lte.{date_to.isoformat()}T23:59:59+07:00)",
                    "limit": "10000",
                },
            )
            agg_sales: dict[tuple[str, str], dict[str, Any]] = {}
            for trx in trx_rows:
                day = str(trx.get("tanggal_transaksi") or "")[:10]
                if not day:
                    continue
                ch = str(trx.get("channel") or "pos")
                bucket = agg_sales.setdefault(
                    (day, ch),
                    {
                        "transaction_count": 0,
                        "cancelled_transaction_count": 0,
                        "gross_sales": 0.0,
                        "shipping_revenue": 0.0,
                        "total_revenue": 0.0,
                        "customers": set(),
                    },
                )
                status = str(trx.get("status") or "").lower()
                if status in {"canceled", "cancelled", "batal", "failed"}:
                    bucket["cancelled_transaction_count"] += 1
                    continue
                bucket["transaction_count"] += 1
                total = to_float(trx.get("total_harga"))
                ship = to_float(trx.get("shipping_fee"))
                sub = to_float(trx.get("subtotal"), total - ship)
                bucket["gross_sales"] += sub
                bucket["shipping_revenue"] += ship
                bucket["total_revenue"] += total
                if trx.get("customer_id"):
                    bucket["customers"].add(str(trx["customer_id"]))

            for (day, ch), b in agg_sales.items():
                est_cost = round(b["gross_sales"] * 0.65, 2)
                sales_fact_rows.append(
                    {
                        "fact_date": day,
                        "channel": ch,
                        "transaction_count": b["transaction_count"],
                        "cancelled_transaction_count": b["cancelled_transaction_count"],
                        "item_count": b["transaction_count"],
                        "gross_sales": round(b["gross_sales"], 2),
                        "shipping_revenue": round(b["shipping_revenue"], 2),
                        "total_revenue": round(b["total_revenue"], 2),
                        "total_cost": est_cost,
                        "gross_profit": round(b["total_revenue"] - est_cost, 2),
                        "unique_customer_count": len(b["customers"]),
                        "new_customer_count": 0,
                        "source_generated_at": now_ts,
                        "etl_loaded_at": now_ts,
                    }
                )

        sales_count = await upsert_rows(
            client,
            "sales_daily_facts",
            sales_fact_rows,
            on_conflict="fact_date,channel",
        )

        # 2. Extract Products & Latest HPP
        products = await request(
            client,
            "GET",
            "products",
            schema=OLTP_SCHEMA,
            params={
                "select": "product_id,nama_barang,kategori,brand,harga,stok,minimum_stok,reorder_point,updated_at",
                "limit": "10000",
            },
        )
        prod_map = {str(p["product_id"]): p for p in products if p.get("product_id")}

        costs = await request(
            client,
            "GET",
            "mis_product_costs",
            schema=OLTP_SCHEMA,
            params={"select": "product_id,harga_beli,berlaku_dari", "order": "berlaku_dari.desc", "limit": "10000"},
        )
        latest_cost: dict[str, float] = {}
        for c in costs:
            pid = str(c.get("product_id") or "")
            if pid and pid not in latest_cost:
                latest_cost[pid] = to_float(c.get("harga_beli"))

        # 3. Product Daily Facts (from mis_product_daily_summary)
        mis_prod_daily = await request(
            client,
            "GET",
            "mis_product_daily_summary",
            schema=OLTP_SCHEMA,
            params={
                "select": "*",
                "and": f"(summary_date.gte.{date_from.isoformat()},summary_date.lte.{date_to.isoformat()})",
                "limit": "10000",
            },
        )
        product_fact_rows: list[dict[str, Any]] = []
        for row in mis_prod_daily:
            pid = str(row.get("product_id") or "")
            if not pid:
                continue
            pinfo = prod_map.get(pid, {})
            product_fact_rows.append(
                {
                    "fact_date": str(row.get("summary_date")),
                    "product_id": pid,
                    "product_name": str(pinfo.get("nama_barang") or pid),
                    "category": row.get("kategori_snapshot") or pinfo.get("kategori"),
                    "brand": row.get("brand_snapshot") or pinfo.get("brand"),
                    "quantity_sold": to_int(row.get("qty_terjual")),
                    "revenue": to_float(row.get("pendapatan")),
                    "total_cost": to_float(row.get("total_hpp")),
                    "profit": to_float(row.get("profit")),
                    "ending_stock": to_int(row.get("stok_akhir"), to_int(pinfo.get("stok"))),
                    "source_generated_at": row.get("generated_at"),
                    "etl_loaded_at": now_ts,
                }
            )
        product_facts_count = await upsert_rows(
            client,
            "product_daily_facts",
            product_fact_rows,
            on_conflict="fact_date,product_id",
        )

        # 4. Inventory Snapshots
        inv_rows: list[dict[str, Any]] = []
        for pid, p in prod_map.items():
            stok = to_int(p.get("stok"))
            min_stok = to_int(p.get("minimum_stok"), 5)
            rop = to_int(p.get("reorder_point"), min_stok)
            unit_cost = latest_cost.get(pid, round(to_float(p.get("harga")) * 0.65, 2))
            status = "out" if stok <= 0 else ("low" if stok <= (rop or min_stok or 5) else "normal")
            inv_rows.append(
                {
                    "snapshot_date": snapshot_date.isoformat(),
                    "product_id": pid,
                    "product_name": str(p.get("nama_barang") or pid),
                    "category": p.get("kategori"),
                    "brand": p.get("brand"),
                    "stock_quantity": stok,
                    "minimum_stock": min_stok,
                    "reorder_point": rop,
                    "unit_cost": round(unit_cost, 2),
                    "inventory_value": round(max(0, stok) * unit_cost, 2),
                    "stock_status": status,
                    "source_updated_at": p.get("updated_at"),
                    "etl_loaded_at": now_ts,
                }
            )
        inventory_count = await upsert_rows(
            client,
            "inventory_snapshots",
            inv_rows,
            on_conflict="snapshot_date,product_id",
        )

        # 5. Supplier Performance Snapshots
        suppliers = await request(
            client, "GET", "suppliers", schema=OLTP_SCHEMA, params={"select": "supplier_id,nama", "limit": "5000"}
        )
        purchases = await request(
            client,
            "GET",
            "supplier_purchases",
            schema=OLTP_SCHEMA,
            params={"select": "purchase_id,supplier_id,tanggal_estimasi_terima,tanggal_terima,status", "limit": "10000"},
        )
        po_items = await request(
            client,
            "GET",
            "supplier_purchase_items",
            schema=OLTP_SCHEMA,
            params={"select": "purchase_id,qty_pesan,qty_terima,qty_rusak,qty_retur", "limit": "10000"},
        )
        items_by_po: dict[str, list[dict[str, Any]]] = defaultdict(list)
        for item in po_items:
            items_by_po[str(item.get("purchase_id"))].append(item)

        pos_by_supplier: dict[str, list[dict[str, Any]]] = defaultdict(list)
        for po in purchases:
            if str(po.get("status") or "").lower() == "dibatalkan":
                continue
            pos_by_supplier[str(po.get("supplier_id"))].append(po)

        supplier_rows: list[dict[str, Any]] = []
        for sup in suppliers:
            sid = str(sup["supplier_id"])
            s_pos = pos_by_supplier.get(sid, [])
            ordered = 0.0
            received = 0.0
            damaged = 0.0
            returned = 0.0
            delivered_pos = 0
            on_time_pos = 0
            for po in s_pos:
                for it in items_by_po.get(str(po["purchase_id"]), []):
                    ordered += to_float(it.get("qty_pesan"))
                    received += to_float(it.get("qty_terima"))
                    damaged += to_float(it.get("qty_rusak"))
                    returned += to_float(it.get("qty_retur"))
                est = str(po.get("tanggal_estimasi_terima") or "")[:10]
                rec = str(po.get("tanggal_terima") or "")[:10]
                if rec:
                    delivered_pos += 1
                    if not est or rec <= est:
                        on_time_pos += 1

            fill_rate = round((received / ordered * 100.0) if ordered > 0 else 0.0, 2)
            defect_rate = round((damaged / received * 100.0) if received > 0 else 0.0, 2)
            on_time_rate = round((on_time_pos / delivered_pos * 100.0) if delivered_pos > 0 else 0.0, 2)
            supplier_rows.append(
                {
                    "snapshot_date": snapshot_date.isoformat(),
                    "supplier_id": sid,
                    "supplier_name": str(sup.get("nama") or sid),
                    "purchase_order_count": len(s_pos),
                    "quantity_ordered": ordered,
                    "quantity_received": received,
                    "quantity_damaged": damaged,
                    "quantity_returned": returned,
                    "fill_rate_percent": fill_rate,
                    "defect_rate_percent": defect_rate,
                    "on_time_rate_percent": on_time_rate,
                    "etl_loaded_at": now_ts,
                }
            )
        supplier_count = await upsert_rows(
            client,
            "supplier_performance_snapshots",
            supplier_rows,
            on_conflict="snapshot_date,supplier_id",
        )

        # 6. Optional Customer RFM Snapshot
        rfm_count = 0
        if run_rfm_snapshot:
            try:
                lookback_start = (snapshot_date - timedelta(days=365)).isoformat()
                all_trx = await request(
                    client,
                    "GET",
                    "transactions",
                    schema=OLTP_SCHEMA,
                    params={
                        "select": "customer_id,tanggal_transaksi,total_harga,status",
                        "tanggal_transaksi": f"gte.{lookback_start}T00:00:00Z",
                        "limit": "10000",
                    },
                )
                customers = await request(
                    client, "GET", "customers", schema=OLTP_SCHEMA, params={"select": "customer_id,nama", "limit": "10000"}
                )
                rfm_items = compute_rfm_segments(all_trx, customers, snapshot_date)
                rfm_rows = [
                    {**item, "snapshot_date": snapshot_date.isoformat(), "etl_loaded_at": now_ts}
                    for item in rfm_items
                ]
                rfm_count = await upsert_rows(
                    client,
                    "customer_rfm_snapshots",
                    rfm_rows,
                    on_conflict="snapshot_date,customer_id",
                )
            except RuntimeError:
                rfm_count = 0

        summary = {
            "sales_daily_facts": sales_count,
            "product_daily_facts": product_facts_count,
            "inventory_snapshots": inventory_count,
            "supplier_performance_snapshots": supplier_count,
            "customer_rfm_snapshots": rfm_count,
        }
        if etl_logged:
            await request(
                client,
                "PATCH",
                "etl_runs",
                schema=EIS_SCHEMA,
                params={"run_id": f"eq.{run_id}"},
                body={"status": "success", "summary": summary, "finished_at": _now_iso()},
                prefer="return=minimal",
            )
        return {
            "run_id": run_id,
            "status": "success",
            "date_from": date_from.isoformat(),
            "date_to": date_to.isoformat(),
            "snapshot_date": snapshot_date.isoformat(),
            "summary": summary,
            "finished_at": _now_iso(),
        }
    except Exception as exc:
        if etl_logged:
            try:
                await request(
                    client,
                    "PATCH",
                    "etl_runs",
                    schema=EIS_SCHEMA,
                    params={"run_id": f"eq.{run_id}"},
                    body={"status": "failed", "error_message": str(exc)[:500], "finished_at": _now_iso()},
                    prefer="return=minimal",
                )
            except Exception:
                pass
        raise
