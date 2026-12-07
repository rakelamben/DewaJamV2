import csv
import io
from datetime import date
from typing import Any

import httpx
from fastapi import HTTPException

from oas import _request


def validate_period(date_from: date, date_to: date) -> None:
    if date_from > date_to:
        raise HTTPException(
            status_code=422,
            detail="Tanggal mulai tidak boleh melebihi tanggal akhir.",
        )
    if (date_to - date_from).days > 366:
        raise HTTPException(
            status_code=422, detail="Rentang laporan maksimal 366 hari."
        )


async def sales_report(
    client: httpx.AsyncClient,
    date_from: date,
    date_to: date,
    channel: str | None = None,
) -> dict[str, Any]:
    validate_period(date_from, date_to)
    params: dict[str, str] = {
        "select": "*",
        "summary_date": f"gte.{date_from}",
        "and": f"(summary_date.lte.{date_to})",
        "order": "summary_date.asc",
    }
    if channel:
        params["channel"] = f"eq.{channel}"
    rows = await _request(client, "GET", "mis_daily_sales_summary", params=params)
    items = []
    for row in rows:
        rev = float(row.get("total_pendapatan") or 0)
        hpp = float(row.get("total_hpp") or 0)
        profit = float(row.get("gross_profit") or 0)
        items.append(
            {
                "date": row.get("summary_date"),
                "channel": row.get("channel"),
                "transactions": int(row.get("jumlah_transaksi") or 0),
                "items": int(row.get("jumlah_item_terjual") or 0),
                "gross_sales": float(row.get("gross_sales") or 0),
                "shipping_revenue": float(row.get("pendapatan_ongkir") or 0),
                "total_revenue": rev,
                "total_hpp": hpp,
                "gross_profit": profit,
                "margin_percentage": (profit / rev * 100) if rev else 0.0,
                "canceled": int(row.get("jumlah_transaksi_batal") or 0),
            }
        )
    sum_rev = sum(r["total_revenue"] for r in items)
    sum_hpp = sum(r["total_hpp"] for r in items)
    sum_profit = sum(r["gross_profit"] for r in items)
    return {
        "period": {
            "date_from": date_from.isoformat(),
            "date_to": date_to.isoformat(),
            "channel": channel,
        },
        "summary": {
            "transactions": sum(row["transactions"] for row in items),
            "items": sum(row["items"] for row in items),
            "revenue": sum_rev,
            "total_hpp": sum_hpp,
            "gross_profit": sum_profit,
            "margin_percentage": (sum_profit / sum_rev * 100) if sum_rev else 0.0,
            "canceled": sum(row["canceled"] for row in items),
        },
        "items": items,
    }


async def profitability_report(
    client: httpx.AsyncClient,
    date_from: date,
    date_to: date,
    product_id: str | None = None,
    category: str | None = None,
) -> dict[str, Any]:
    validate_period(date_from, date_to)
    params: dict[str, str] = {
        "select": "*",
        "summary_date": f"gte.{date_from}",
        "and": f"(summary_date.lte.{date_to})",
        "order": "pendapatan.desc",
        "limit": "10000",
    }
    if product_id:
        params["product_id"] = f"eq.{product_id}"
    rows = await _request(client, "GET", "mis_product_daily_summary", params=params)
    products = await _request(
        client,
        "GET",
        "products",
        params={"select": "product_id,nama_barang,kategori,brand", "limit": "10000"},
    )
    product_map = {row["product_id"]: row for row in products}
    categories_set = sorted(
        {
            str(p.get("kategori")).strip()
            for p in products
            if p.get("kategori") and str(p.get("kategori")).strip()
        }
    )

    grouped: dict[str, dict[str, Any]] = {}
    for row in rows:
        key = str(row.get("product_id"))
        prod = product_map.get(key, {})
        prod_cat = prod.get("kategori") or row.get("kategori_snapshot")
        if category and (prod_cat or "").strip() != category:
            continue
        item = grouped.setdefault(
            key,
            {
                "product_id": key,
                "product_name": prod.get("nama_barang", key),
                "category": prod_cat,
                "brand": prod.get("brand") or row.get("brand_snapshot"),
                "qty_sold": 0,
                "revenue": 0.0,
                "hpp": 0.0,
                "profit": 0.0,
            },
        )
        item["qty_sold"] += int(row.get("qty_terjual") or 0)
        item["revenue"] += float(row.get("pendapatan") or 0)
        item["hpp"] += float(row.get("total_hpp") or 0)
        item["profit"] += float(row.get("profit") or 0)
    items = [
        {
            **item,
            "margin_percentage": (
                item["profit"] / item["revenue"] * 100 if item["revenue"] else 0.0
            ),
        }
        for item in grouped.values()
    ]
    revenue = sum(row["revenue"] for row in items)
    hpp = sum(row["hpp"] for row in items)
    profit = sum(row["profit"] for row in items)
    return {
        "period": {"date_from": date_from.isoformat(), "date_to": date_to.isoformat()},
        "categories": categories_set,
        "summary": {
            "revenue": revenue,
            "hpp": hpp,
            "gross_profit": profit,
            "margin_percentage": profit / revenue * 100 if revenue else 0.0,
        },
        "items": sorted(items, key=lambda row: row["revenue"], reverse=True),
    }


async def inventory_report(
    client: httpx.AsyncClient,
    date_from: date,
    date_to: date,
    stock_status: str = "all",
    category: str | None = None,
) -> dict[str, Any]:
    validate_period(date_from, date_to)
    params: dict[str, str] = {
        "select": "product_id,nama_barang,kategori,brand,harga,stok,minimum_stok,reorder_point",
        "order": "nama_barang.asc",
        "limit": "10000",
    }
    if category:
        params["kategori"] = f"eq.{category}"
    products = await _request(client, "GET", "products", params=params)
    movements = await _request(
        client,
        "GET",
        "mis_stock_movements",
        params={
            "select": "product_id,created_at",
            "created_at": f"gte.{date_from}T00:00:00Z",
            "and": f"(created_at.lte.{date_to}T23:59:59Z)",
            "order": "created_at.desc",
            "limit": "10000",
        },
    )
    costs = await _request(
        client,
        "GET",
        "mis_product_costs",
        params={
            "select": "product_id,harga_beli,berlaku_dari",
            "order": "berlaku_dari.desc",
            "limit": "10000",
        },
    )
    active_cost: dict[str, float] = {}
    for c in costs:
        pid = str(c.get("product_id"))
        if pid not in active_cost:
            active_cost[pid] = float(c.get("harga_beli") or 0)

    latest = {}
    for movement in movements:
        latest.setdefault(movement.get("product_id"), movement.get("created_at"))

    items = []
    in_stock_count = 0
    low_stock_count = 0
    out_of_stock_count = 0
    total_units = 0
    total_cost_value = 0.0
    total_retail_value = 0.0
    categories_set: set[str] = set()

    for product in products:
        cat = (product.get("kategori") or "").strip()
        if cat:
            categories_set.add(cat)
        pid = str(product.get("product_id"))
        stock = int(product.get("stok") or 0)
        retail_price = float(product.get("harga") or 0)
        unit_cost = active_cost.get(pid, round(retail_price * 0.65, 2))
        cost_val = round(stock * unit_cost, 2)
        retail_val = round(stock * retail_price, 2)

        threshold = max(
            int(product.get("reorder_point") or 0),
            int(product.get("minimum_stok") or 0),
            5,
        )
        state = (
            "out_of_stock"
            if stock <= 0
            else ("low_stock" if stock <= threshold else "in_stock")
        )
        total_units += stock
        total_cost_value += cost_val
        total_retail_value += retail_val
        if state == "in_stock":
            in_stock_count += 1
        elif state == "low_stock":
            low_stock_count += 1
        else:
            out_of_stock_count += 1
        if stock_status != "all" and stock_status != state:
            continue
        items.append(
            {
                "product_id": pid,
                "nama_barang": product.get("nama_barang"),
                "kategori": product.get("kategori"),
                "brand": product.get("brand"),
                "stok": stock,
                "reorder_point": threshold,
                "inventory_cost_value": cost_val,
                "inventory_retail_value": retail_val,
                "stock_status": state,
                "last_movement_at": latest.get(pid),
            }
        )
    return {
        "period": {"date_from": date_from.isoformat(), "date_to": date_to.isoformat()},
        "categories": sorted(categories_set),
        "summary": {
            "total_products": len(products),
            "in_stock": in_stock_count,
            "low_stock": low_stock_count,
            "out_of_stock": out_of_stock_count,
            "total_stock_units": total_units,
            "inventory_cost_value": round(total_cost_value, 2),
            "inventory_retail_value": round(total_retail_value, 2),
        },
        "items": items,
    }


CSV_HEADER_LABELS: dict[str, str] = {
    "date": "Tanggal",
    "channel": "Channel",
    "transactions": "Jumlah Transaksi",
    "items": "Item Terjual",
    "gross_sales": "Penjualan Kotor",
    "shipping_revenue": "Pendapatan Ongkir",
    "total_revenue": "Total Pendapatan",
    "total_hpp": "Total HPP",
    "gross_profit": "Laba Kotor",
    "canceled": "Transaksi Batal",
    "product_name": "Nama Produk",
    "category": "Kategori",
    "brand": "Brand",
    "qty_sold": "Unit Terjual",
    "revenue": "Pendapatan",
    "hpp": "Total HPP",
    "profit": "Laba Kotor",
    "margin_percentage": "Margin (%)",
    "nama_barang": "Nama Produk",
    "kategori": "Kategori",
    "stok": "Stok",
    "minimum_stok": "Stok Minimum",
    "reorder_point": "Reorder Point",
    "inventory_cost_value": "Nilai Persediaan (HPP)",
    "inventory_retail_value": "Potensi Nilai Jual",
    "stock_status": "Status Stok",
    "last_movement_at": "Mutasi Terakhir",
}


def to_csv(data: dict[str, Any], report_type: str) -> io.StringIO:
    output = io.StringIO()
    raw_rows = data.get("items", [])
    if not raw_rows:
        writer = csv.DictWriter(output, fieldnames=["Pesan"])
        writer.writeheader()
        writer.writerow({"Pesan": f"Tidak ada data untuk {report_type}."})
        output.seek(0)
        return output
    export_keys = [
        k for k in raw_rows[0].keys() if k != "product_id" and not k.endswith("_id")
    ]
    headers = [CSV_HEADER_LABELS.get(k, k) for k in export_keys]
    writer = csv.writer(output)
    writer.writerow(headers)
    for row in raw_rows:
        writer.writerow([row.get(k, "") for k in export_keys])
    output.seek(0)
    return output
