from datetime import date, datetime, timedelta, timezone
from typing import Any

import httpx
from fastapi import HTTPException

from auth import InternalUser
from mis_sync import _wib_date_str
from oas import _request

WIB = timezone(timedelta(hours=7))


def _date_range(date_from: str | None, date_to: str | None) -> tuple[str, str]:
    try:
        end = date.fromisoformat(date_to) if date_to else datetime.now(WIB).date()
        start = date.fromisoformat(date_from) if date_from else end - timedelta(days=29)
    except ValueError as exc:
        raise HTTPException(
            status_code=422, detail="Format tanggal harus YYYY-MM-DD."
        ) from exc
    if start > end:
        raise HTTPException(
            status_code=422,
            detail="Tanggal mulai tidak boleh melebihi tanggal akhir.",
        )
    if (end - start).days > 366:
        raise HTTPException(
            status_code=422, detail="Rentang laporan maksimal 366 hari."
        )
    return start.isoformat(), end.isoformat()


def _number(value: Any) -> float:
    try:
        return float(value or 0)
    except (TypeError, ValueError):
        return 0


def _pct_delta(current: float, previous: float) -> float | None:
    if previous == 0:
        return None if current == 0 else 100.0
    return round(((current - previous) / abs(previous)) * 100.0, 1)


async def get_dashboard(
    user: InternalUser,
    *,
    date_from: str | None = None,
    date_to: str | None = None,
    channel: str | None = None,
) -> dict[str, Any]:
    start, end = _date_range(date_from, date_to)
    start_d = date.fromisoformat(start)
    end_d = date.fromisoformat(end)
    span_days = (end_d - start_d).days + 1
    prev_end_d = start_d - timedelta(days=1)
    prev_start_d = prev_end_d - timedelta(days=span_days - 1)

    summary_params: dict[str, str] = {
        "select": "*",
        "and": f"(summary_date.gte.{start},summary_date.lte.{end})",
        "order": "summary_date.asc",
    }
    prev_summary_params: dict[str, str] = {
        "select": "total_pendapatan,gross_sales,gross_profit,jumlah_transaksi",
        "and": f"(summary_date.gte.{prev_start_d.isoformat()},summary_date.lte.{prev_end_d.isoformat()})",
    }
    if channel:
        summary_params["channel"] = f"eq.{channel}"
        prev_summary_params["channel"] = f"eq.{channel}"

    utc_start = (start_d - timedelta(days=1)).isoformat()
    utc_end = (end_d + timedelta(days=1)).isoformat()

    async with httpx.AsyncClient(timeout=20) as client:
        daily_rows = await _request(
            client, "GET", "mis_daily_sales_summary", params=summary_params
        )
        prev_daily_rows = await _request(
            client, "GET", "mis_daily_sales_summary", params=prev_summary_params
        )
        product_rows = await _request(
            client,
            "GET",
            "mis_product_daily_summary",
            params={
                "select": "*",
                "and": f"(summary_date.gte.{start},summary_date.lte.{end})",
                "order": "summary_date.desc",
                "limit": "10000",
            },
        )
        products = await _request(
            client,
            "GET",
            "products",
            params={
                "select": "product_id,nama_barang,kategori,brand,stok,minimum_stok,reorder_point",
                "limit": "10000",
            },
        )
        transaction_params: dict[str, str] = {
            "select": "transaction_id,customer_id,status,order_status,payment_status,total_harga,channel,tanggal_transaksi",
            "and": f"(tanggal_transaksi.gte.{utc_start}T00:00:00Z,tanggal_transaksi.lte.{utc_end}T23:59:59Z)",
            "limit": "10000",
        }
        if channel:
            transaction_params["channel"] = f"eq.{channel}"
        transaction_rows = await _request(
            client, "GET", "transactions", params=transaction_params
        )

        # Filter transactions accurately to WIB date range
        scoped_tx = []
        for row in transaction_rows:
            wib_day = _wib_date_str(row.get("tanggal_transaksi"))
            if wib_day and start <= wib_day <= end:
                scoped_tx.append(row)

        channel_item_rows: list[dict[str, Any]] = []
        if channel and scoped_tx:
            valid_tx_ids = [
                str(t["transaction_id"])
                for t in scoped_tx
                if str(t.get("status") or "").lower()
                not in {"canceled", "cancelled", "dibatalkan"}
                and (channel != "marketplace" or t.get("payment_status") == "paid")
            ]
            if valid_tx_ids:
                channel_item_rows = await _request(
                    client,
                    "GET",
                    "transaction_items",
                    params={
                        "transaction_id": f"in.({','.join(valid_tx_ids)})",
                        "select": "product_id,qty,subtotal,harga_satuan",
                        "limit": "10000",
                    },
                )

    categories = {str(row.get("product_id")): row for row in products}
    daily_map: dict[str, dict[str, Any]] = {}
    channel_map: dict[str, dict[str, Any]] = {}
    totals = {
        "transactions": 0,
        "items": 0,
        "revenue": 0.0,
        "hpp": 0.0,
        "profit": 0.0,
        "shipping": 0.0,
        "unique_customers": 0,
        "new_customers": 0,
        "canceled": 0,
    }
    for row in daily_rows:
        day = str(row.get("summary_date"))
        channel_name = str(row.get("channel") or "unknown")
        entry = daily_map.setdefault(
            day, {"date": day, "revenue": 0.0, "profit": 0.0, "transactions": 0, "items": 0}
        )
        entry["revenue"] += _number(row.get("total_pendapatan") or row.get("gross_sales"))
        entry["profit"] += _number(row.get("gross_profit"))
        entry["transactions"] += int(_number(row.get("jumlah_transaksi")))
        entry["items"] += int(_number(row.get("jumlah_item_terjual")))
        channel_entry = channel_map.setdefault(
            channel_name,
            {"channel": channel_name, "revenue": 0.0, "profit": 0.0, "transactions": 0},
        )
        channel_entry["revenue"] += _number(
            row.get("total_pendapatan") or row.get("gross_sales")
        )
        channel_entry["profit"] += _number(row.get("gross_profit"))
        channel_entry["transactions"] += int(_number(row.get("jumlah_transaksi")))
        totals["transactions"] += int(_number(row.get("jumlah_transaksi")))
        totals["items"] += int(_number(row.get("jumlah_item_terjual")))
        totals["revenue"] += _number(row.get("total_pendapatan") or row.get("gross_sales"))
        totals["hpp"] += _number(row.get("total_hpp"))
        totals["profit"] += _number(row.get("gross_profit"))
        totals["shipping"] += _number(row.get("pendapatan_ongkir"))
        totals["new_customers"] += int(_number(row.get("pelanggan_baru")))
        totals["canceled"] += int(_number(row.get("jumlah_transaksi_batal")))

    # Distinct unique customers across the period + status breakdown
    status_map: dict[str, dict[str, Any]] = {}
    unique_customer_ids: set[str] = set()
    walkin_tx_count = 0
    for row in scoped_tx:
        status_name = str(row.get("status") or "unknown")
        current = status_map.setdefault(
            status_name, {"status": status_name, "count": 0, "revenue": 0.0}
        )
        current["count"] += 1
        current["revenue"] += _number(row.get("total_harga"))
        if status_name.lower() not in {"canceled", "cancelled", "dibatalkan"}:
            cid = row.get("customer_id")
            if cid:
                unique_customer_ids.add(str(cid))
            else:
                walkin_tx_count += 1
    totals["unique_customers"] = len(unique_customer_ids) + walkin_tx_count

    if not daily_rows:
        for row in scoped_tx:
            if str(row.get("status") or "").lower() in {"canceled", "cancelled", "dibatalkan"}:
                continue
            if str(row.get("channel") or "").lower() == "marketplace" and row.get("payment_status") != "paid":
                continue
            day = _wib_date_str(row.get("tanggal_transaksi"))
            if not day:
                continue
            entry = daily_map.setdefault(
                day, {"date": day, "revenue": 0.0, "profit": 0.0, "transactions": 0, "items": 0}
            )
            entry["revenue"] += _number(row.get("total_harga"))
            entry["transactions"] += 1
            totals["revenue"] += _number(row.get("total_harga"))
            totals["transactions"] += 1

    # Top products: channel-scoped when channel filter is active, otherwise from summary
    product_map: dict[str, dict[str, Any]] = {}
    if channel:
        for item in channel_item_rows:
            product_id = str(item.get("product_id"))
            qty = int(_number(item.get("qty")))
            rev = _number(item.get("subtotal")) or (_number(item.get("harga_satuan")) * qty)
            entry = product_map.setdefault(
                product_id,
                {
                    "product_id": product_id,
                    "name": categories.get(product_id, {}).get("nama_barang", product_id),
                    "qty": 0,
                    "revenue": 0.0,
                    "profit": 0.0,
                },
            )
            entry["qty"] += qty
            entry["revenue"] += rev
    else:
        for row in product_rows:
            product_id = str(row.get("product_id"))
            entry = product_map.setdefault(
                product_id,
                {
                    "product_id": product_id,
                    "name": categories.get(product_id, {}).get("nama_barang", product_id),
                    "qty": 0,
                    "revenue": 0.0,
                    "profit": 0.0,
                },
            )
            entry["qty"] += int(_number(row.get("qty_terjual")))
            entry["revenue"] += _number(row.get("pendapatan"))
            entry["profit"] += _number(row.get("profit"))

    low_stock = []
    for row in products:
        threshold = max(
            int(_number(row.get("reorder_point"))),
            int(_number(row.get("minimum_stok"))),
            5,
        )
        if int(_number(row.get("stok"))) <= threshold:
            low_stock.append({**row, "stock_threshold": threshold})

    # Period-over-period comparison
    prev_rev = sum(
        _number(r.get("total_pendapatan") or r.get("gross_sales"))
        for r in prev_daily_rows
    )
    prev_profit = sum(_number(r.get("gross_profit")) for r in prev_daily_rows)
    prev_tx = sum(int(_number(r.get("jumlah_transaksi"))) for r in prev_daily_rows)
    avg_tx = totals["revenue"] / totals["transactions"] if totals["transactions"] else 0.0
    prev_avg_tx = prev_rev / prev_tx if prev_tx else 0.0

    return {
        "period": {"date_from": start, "date_to": end, "channel": channel},
        "kpis": {
            **totals,
            "average_transaction": avg_tx,
            "margin": totals["profit"] / totals["revenue"] * 100
            if totals["revenue"]
            else 0,
        },
        "comparison": {
            "revenue_pct": _pct_delta(totals["revenue"], prev_rev),
            "profit_pct": _pct_delta(totals["profit"], prev_profit),
            "transactions_pct": _pct_delta(float(totals["transactions"]), float(prev_tx)),
            "average_transaction_pct": _pct_delta(avg_tx, prev_avg_tx),
        },
        "daily": sorted(daily_map.values(), key=lambda row: row["date"]),
        "channels": sorted(
            channel_map.values(), key=lambda row: row["revenue"], reverse=True
        ),
        "statuses": sorted(
            status_map.values(), key=lambda row: row["count"], reverse=True
        ),
        "top_products": sorted(
            product_map.values(), key=lambda row: row["revenue"], reverse=True
        )[:10],
        "low_stock": sorted(low_stock, key=lambda row: int(_number(row.get("stok")))),
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }
