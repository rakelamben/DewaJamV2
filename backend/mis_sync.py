import logging
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Any
from uuid import uuid4

import httpx

from auth import InternalUser
from pos import _request

logger = logging.getLogger(__name__)
WIB = timezone(timedelta(hours=7))


def _wib_date_str(iso_ts: str | None) -> str | None:
    if not iso_ts:
        return None
    raw = str(iso_ts).strip()
    if len(raw) == 10 and raw[4] == "-" and raw[7] == "-":
        return raw
    try:
        dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(WIB).date().isoformat()
    except ValueError:
        return raw[:10] if len(raw) >= 10 else None


def _num(val: Any) -> float:
    try:
        return float(val or 0)
    except (TypeError, ValueError):
        return 0.0


def _resolve_unit_cost(
    product_id: str,
    tx_date: str,
    costs_by_product: dict[str, list[dict[str, Any]]],
    selling_price: float,
) -> float:
    candidates = costs_by_product.get(product_id, [])
    for cost in candidates:
        start = str(cost.get("berlaku_dari") or "")[:10]
        end = str(cost.get("berlaku_sampai") or "")[:10]
        if start and tx_date < start:
            continue
        if end and tx_date > end:
            continue
        return _num(cost.get("harga_beli"))
    if candidates:
        return _num(candidates[0].get("harga_beli"))
    return round(selling_price * 0.65, 2)


async def sync_mis_summaries(
    date_from: date | None = None,
    date_to: date | None = None,
) -> dict[str, Any]:
    """Recompute and upsert mis_daily_sales_summary and mis_product_daily_summary from TPS transactions."""
    end_date = date_to or datetime.now(WIB).date()
    start_date = date_from or (end_date - timedelta(days=29))
    if start_date > end_date:
        start_date, end_date = end_date, start_date

    # Fetch slightly wider UTC window (+/- 1 day) then filter precisely by WIB date
    utc_start = (start_date - timedelta(days=1)).isoformat()
    utc_end = (end_date + timedelta(days=1)).isoformat()

    async with httpx.AsyncClient(timeout=30) as client:
        tx_rows = await _request(
            client,
            "GET",
            "transactions",
            params={
                "select": "transaction_id,customer_id,channel,tanggal_transaksi,total_harga,subtotal,shipping_fee,status,order_status,payment_status",
                "and": f"(tanggal_transaksi.gte.{utc_start}T00:00:00Z,tanggal_transaksi.lte.{utc_end}T23:59:59Z)",
                "limit": "10000",
            },
        )
        products_rows = await _request(
            client,
            "GET",
            "products",
            params={"select": "product_id,kategori,brand,stok,harga", "limit": "10000"},
        )
        costs_rows = await _request(
            client,
            "GET",
            "mis_product_costs",
            params={"select": "product_id,harga_beli,berlaku_dari,berlaku_sampai", "order": "berlaku_dari.desc", "limit": "10000"},
        )

        # Filter transactions into WIB date range
        scoped_tx: list[tuple[str, dict[str, Any]]] = []
        for tx in tx_rows:
            wib_day = _wib_date_str(tx.get("tanggal_transaksi"))
            if wib_day and start_date.isoformat() <= wib_day <= end_date.isoformat():
                scoped_tx.append((wib_day, tx))

        tx_ids = [str(tx["transaction_id"]) for _, tx in scoped_tx]
        item_rows = (
            await _request(
                client,
                "GET",
                "transaction_items",
                params={
                    "transaction_id": f"in.({','.join(tx_ids)})",
                    "select": "transaction_id,product_id,qty,harga_satuan,subtotal",
                    "limit": "20000",
                },
            )
            if tx_ids
            else []
        )

        # Build lookup maps
        products_map = {str(p["product_id"]): p for p in products_rows}
        costs_by_product: dict[str, list[dict[str, Any]]] = defaultdict(list)
        for cost in costs_rows:
            costs_by_product[str(cost["product_id"])].append(cost)

        items_by_tx: dict[str, list[dict[str, Any]]] = defaultdict(list)
        for item in item_rows:
            items_by_tx[str(item["transaction_id"])].append(item)

        daily_agg: dict[tuple[str, str], dict[str, Any]] = {}
        daily_customers: dict[tuple[str, str], set[str]] = defaultdict(set)
        product_agg: dict[tuple[str, str], dict[str, Any]] = {}

        for wib_day, tx in scoped_tx:
            tx_id = str(tx["transaction_id"])
            channel = str(tx.get("channel") or "pos")
            tx_status = str(tx.get("status") or "").lower()
            order_status = str(tx.get("order_status") or "").lower()
            payment_status = str(tx.get("payment_status") or "").lower()
            is_canceled = tx_status in {"canceled", "cancelled", "dibatalkan"} or order_status in {"canceled", "cancelled"}
            if channel == "marketplace":
                is_paid_or_completed = not is_canceled and payment_status == "paid"
            else:
                is_paid_or_completed = not is_canceled and (
                    payment_status == "paid" or tx_status in {"completed", "selesai"}
                )

            d_key = (wib_day, channel)
            d_entry = daily_agg.setdefault(
                d_key,
                {
                    "summary_date": wib_day,
                    "channel": channel,
                    "jumlah_transaksi": 0,
                    "jumlah_transaksi_batal": 0,
                    "jumlah_item_terjual": 0,
                    "gross_sales": 0.0,
                    "pendapatan_ongkir": 0.0,
                    "total_pendapatan": 0.0,
                    "total_hpp": 0.0,
                    "gross_profit": 0.0,
                },
            )

            if is_canceled:
                d_entry["jumlah_transaksi_batal"] += 1
                continue

            if not is_paid_or_completed:
                continue

            tx_items = items_by_tx.get(tx_id, [])
            tx_hpp = 0.0
            tx_qty = 0
            for item in tx_items:
                pid = str(item.get("product_id"))
                qty = int(item.get("qty") or 0)
                unit_price = _num(item.get("harga_satuan"))
                line_rev = _num(item.get("subtotal")) or (unit_price * qty)
                unit_cost = _resolve_unit_cost(pid, wib_day, costs_by_product, unit_price)
                line_hpp = round(unit_cost * qty, 2)
                line_profit = round(line_rev - line_hpp, 2)

                tx_hpp += line_hpp
                tx_qty += qty

                p_key = (wib_day, pid)
                prod_info = products_map.get(pid, {})
                p_entry = product_agg.setdefault(
                    p_key,
                    {
                        "summary_date": wib_day,
                        "product_id": pid,
                        "kategori_snapshot": prod_info.get("kategori"),
                        "brand_snapshot": prod_info.get("brand"),
                        "qty_terjual": 0,
                        "pendapatan": 0.0,
                        "total_hpp": 0.0,
                        "profit": 0.0,
                        "stok_akhir": int(prod_info.get("stok") or 0),
                    },
                )
                p_entry["qty_terjual"] += qty
                p_entry["pendapatan"] = round(p_entry["pendapatan"] + line_rev, 2)
                p_entry["total_hpp"] = round(p_entry["total_hpp"] + line_hpp, 2)
                p_entry["profit"] = round(p_entry["profit"] + line_profit, 2)

            shipping = _num(tx.get("shipping_fee"))
            total_rev = _num(tx.get("total_harga"))
            gross_sales = _num(tx.get("subtotal")) or max(0.0, total_rev - shipping)

            d_entry["jumlah_transaksi"] += 1
            d_entry["jumlah_item_terjual"] += tx_qty
            d_entry["gross_sales"] = round(d_entry["gross_sales"] + gross_sales, 2)
            d_entry["pendapatan_ongkir"] = round(d_entry["pendapatan_ongkir"] + shipping, 2)
            d_entry["total_pendapatan"] = round(d_entry["total_pendapatan"] + total_rev, 2)
            d_entry["total_hpp"] = round(d_entry["total_hpp"] + tx_hpp, 2)
            d_entry["gross_profit"] = round(d_entry["total_pendapatan"] - d_entry["pendapatan_ongkir"] - d_entry["total_hpp"], 2)

            if tx.get("customer_id"):
                daily_customers[d_key].add(str(tx["customer_id"]))

        now_iso = datetime.now(timezone.utc).isoformat()

        # Delete stale summaries in range before upserting fresh aggregates
        range_filter = f"(summary_date.gte.{start_date.isoformat()},summary_date.lte.{end_date.isoformat()})"
        await _request(client, "DELETE", "mis_daily_sales_summary", params={"and": range_filter}, prefer="return=minimal")
        await _request(client, "DELETE", "mis_product_daily_summary", params={"and": range_filter}, prefer="return=minimal")

        daily_bodies = [
            {
                "summary_id": str(uuid4()),
                **entry,
                "pelanggan_unik": len(daily_customers.get(key, set())) or entry["jumlah_transaksi"],
                "pelanggan_baru": 0,
                "generated_at": now_iso,
            }
            for key, entry in daily_agg.items()
        ]
        if daily_bodies:
            await _request(
                client,
                "POST",
                "mis_daily_sales_summary",
                params={"on_conflict": "summary_date,channel"},
                body=daily_bodies,
                prefer="return=minimal,resolution=merge-duplicates",
            )

        product_bodies = [
            {
                "summary_id": str(uuid4()),
                **entry,
                "generated_at": now_iso,
            }
            for entry in product_agg.values()
        ]
        if product_bodies:
            await _request(
                client,
                "POST",
                "mis_product_daily_summary",
                params={"on_conflict": "summary_date,product_id"},
                body=product_bodies,
                prefer="return=minimal,resolution=merge-duplicates",
            )

    return {
        "date_from": start_date.isoformat(),
        "date_to": end_date.isoformat(),
        "daily_rows_synced": len(daily_agg),
        "product_rows_synced": len(product_agg),
    }


async def sync_mis_for_date_best_effort(target_date: date | None = None) -> None:
    d = target_date or datetime.now(WIB).date()
    try:
        await sync_mis_summaries(d, d)
    except Exception:
        logger.exception("Best-effort MIS summary sync failed for %s", d.isoformat())


async def record_product_cost_from_po(
    product_id: str,
    harga_beli: float,
    supplier_id: str | None,
    supplier_nama: str | None,
    no_po: str,
    user: InternalUser,
) -> None:
    """Record latest product cost (HPP) into mis_product_costs when PO is received."""
    if harga_beli < 0:
        return
    today_str = datetime.now(WIB).date().isoformat()
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            await _request(
                client,
                "POST",
                "mis_product_costs",
                body={
                    "cost_id": str(uuid4()),
                    "product_id": product_id,
                    "harga_beli": harga_beli,
                    "berlaku_dari": today_str,
                    "berlaku_sampai": None,
                    "supplier_id": supplier_id,
                    "supplier_nama": supplier_nama,
                    "catatan": f"Otomatis dari penerimaan {no_po}",
                    "created_by": user.entity_id if user.entity_type == "personnel" else None,
                    "created_at": datetime.now(timezone.utc).isoformat(),
                },
                prefer="return=minimal",
            )
    except Exception:
        logger.exception("Best-effort record_product_cost_from_po failed for %s", product_id)
