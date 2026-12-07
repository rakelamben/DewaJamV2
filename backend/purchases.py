from datetime import date, datetime, timezone
from typing import Any
from uuid import uuid4

import httpx
from fastapi import HTTPException
from pydantic import BaseModel, Field

from auth import InternalUser
from oas import create_internal_notification, record_activity
from pos import _request


class PurchaseItemInput(BaseModel):
    product_id: str
    qty_pesan: int = Field(ge=1)
    harga_beli_satuan: float = Field(ge=0)


class PurchaseCreateInput(BaseModel):
    supplier_id: str
    no_po: str | None = Field(default=None, max_length=60)
    tanggal_pesan: str | None = None
    tanggal_estimasi_terima: str | None = None
    catatan: str | None = Field(default=None, max_length=500)
    items: list[PurchaseItemInput] = Field(min_length=1)


class ReceiveItemInput(BaseModel):
    item_id: str
    qty_terima: int = Field(ge=0)
    qty_rusak: int = Field(default=0, ge=0)
    qty_retur: int = Field(default=0, ge=0)


class PurchaseReceiveInput(BaseModel):
    tanggal_terima: str | None = None
    catatan: str | None = Field(default=None, max_length=500)
    items: list[ReceiveItemInput] = Field(min_length=1)


class PurchaseCancelInput(BaseModel):
    catatan: str | None = Field(default=None, max_length=500)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


async def list_purchases(
    status: str | None = None,
    supplier_id: str | None = None,
) -> list[dict[str, Any]]:
    params: dict[str, str] = {
        "select": "*",
        "order": "tanggal_pesan.desc,created_at.desc",
        "limit": "150",
    }
    if status:
        params["status"] = f"eq.{status}"
    if supplier_id:
        params["supplier_id"] = f"eq.{supplier_id}"

    async with httpx.AsyncClient(timeout=15) as client:
        purchases = await _request(client, "GET", "supplier_purchases", params=params)
        if not purchases:
            return []

        purchase_ids = [str(p["purchase_id"]) for p in purchases]
        supplier_ids = list({str(p["supplier_id"]) for p in purchases if p.get("supplier_id")})

        suppliers_rows = (
            await _request(
                client,
                "GET",
                "suppliers",
                params={"supplier_id": f"in.({','.join(supplier_ids)})", "select": "supplier_id,nama,kontak"},
            )
            if supplier_ids
            else []
        )
        items_rows = await _request(
            client,
            "GET",
            "supplier_purchase_items",
            params={"purchase_id": f"in.({','.join(purchase_ids)})", "select": "*"},
        )

        product_ids = list({str(item["product_id"]) for item in items_rows if item.get("product_id")})
        products_rows = (
            await _request(
                client,
                "GET",
                "products",
                params={"product_id": f"in.({','.join(product_ids)})", "select": "product_id,nama_barang,brand,kategori,stok"},
            )
            if product_ids
            else []
        )

    suppliers_map = {str(s["supplier_id"]): s for s in suppliers_rows}
    products_map = {str(p["product_id"]): p for p in products_rows}

    items_by_purchase: dict[str, list[dict[str, Any]]] = {}
    for item in items_rows:
        pid = str(item["purchase_id"])
        prod = products_map.get(str(item["product_id"]))
        items_by_purchase.setdefault(pid, []).append({**item, "product": prod})

    today_str = date.today().isoformat()
    result: list[dict[str, Any]] = []
    for po in purchases:
        po_id = str(po["purchase_id"])
        po_items = items_by_purchase.get(po_id, [])
        total_pesan = sum(int(i.get("qty_pesan") or 0) for i in po_items)
        total_terima = sum(int(i.get("qty_terima") or 0) for i in po_items)
        total_rusak = sum(int(i.get("qty_rusak") or 0) for i in po_items)
        total_retur = sum(int(i.get("qty_retur") or 0) for i in po_items)
        total_nominal = sum(
            float(i.get("qty_pesan") or 0) * float(i.get("harga_beli_satuan") or 0)
            for i in po_items
        )
        est = str(po.get("tanggal_estimasi_terima") or "")[:10]
        rec = str(po.get("tanggal_terima") or "")[:10]
        is_delayed = bool(
            est
            and (
                (rec and rec > est)
                or (not rec and po.get("status") in {"dipesan", "diterima_sebagian"} and today_str > est)
            )
        )
        result.append(
            {
                **po,
                "supplier": suppliers_map.get(str(po["supplier_id"])),
                "items": po_items,
                "total_sku": len(po_items),
                "total_qty_pesan": total_pesan,
                "total_qty_terima": total_terima,
                "total_qty_rusak": total_rusak,
                "total_qty_retur": total_retur,
                "total_nominal": total_nominal,
                "is_delayed": is_delayed,
            }
        )
    return result


async def create_purchase(payload: PurchaseCreateInput, current_user: InternalUser) -> dict[str, Any]:
    # Deduplicate / validate products
    seen_products: set[str] = set()
    for item in payload.items:
        if item.product_id in seen_products:
            raise HTTPException(status_code=422, detail="Produk tidak boleh duplikat dalam satu PO.")
        seen_products.add(item.product_id)

    order_date = (payload.tanggal_pesan or date.today().isoformat())[:10]
    est_date = payload.tanggal_estimasi_terima[:10] if payload.tanggal_estimasi_terima else None
    if est_date and est_date < order_date:
        raise HTTPException(status_code=422, detail="Tanggal estimasi terima tidak boleh sebelum tanggal pesan.")

    no_po = (payload.no_po or "").strip() or f"PO-{date.today().strftime('%Y%m%d')}-{str(uuid4())[:4].upper()}"
    purchase_id = str(uuid4())

    async with httpx.AsyncClient(timeout=15) as client:
        suppliers = await _request(
            client,
            "GET",
            "suppliers",
            params={"supplier_id": f"eq.{payload.supplier_id}", "select": "supplier_id,nama"},
        )
        if not suppliers:
            raise HTTPException(status_code=404, detail="Supplier tidak ditemukan.")
        supplier_name = str(suppliers[0].get("nama") or "Supplier")

        product_rows = await _request(
            client,
            "GET",
            "products",
            params={"product_id": f"in.({','.join(seen_products)})", "select": "product_id,nama_barang"},
        )
        if len(product_rows) != len(seen_products):
            raise HTTPException(status_code=404, detail="Sebagian produk pada PO tidak ditemukan.")

        po_body = {
            "purchase_id": purchase_id,
            "no_po": no_po,
            "supplier_id": payload.supplier_id,
            "tanggal_pesan": order_date,
            "tanggal_estimasi_terima": est_date,
            "status": "dipesan",
            "catatan": payload.catatan.strip() if payload.catatan and payload.catatan.strip() else None,
            "created_by": current_user.entity_id if current_user.entity_type == "personnel" else None,
            "created_at": _now_iso(),
        }
        await _request(client, "POST", "supplier_purchases", body=po_body, prefer="return=representation")

        item_bodies = [
            {
                "item_id": str(uuid4()),
                "purchase_id": purchase_id,
                "product_id": item.product_id,
                "qty_pesan": item.qty_pesan,
                "qty_terima": 0,
                "qty_rusak": 0,
                "qty_retur": 0,
                "harga_beli_satuan": item.harga_beli_satuan,
            }
            for item in payload.items
        ]
        try:
            await _request(client, "POST", "supplier_purchase_items", body=item_bodies, prefer="return=representation")
        except Exception:
            await _request(client, "DELETE", "supplier_purchases", params={"purchase_id": f"eq.{purchase_id}"}, prefer="return=minimal")
            raise

    await record_activity(
        current_user,
        action="create",
        resource_type="supplier_purchase",
        resource_id=purchase_id,
        module="warehouse",
        status="success",
        description=f"Membuat PO {no_po} ke {supplier_name} ({len(payload.items)} SKU).",
        metadata={"no_po": no_po, "supplier_id": payload.supplier_id, "sku_count": len(payload.items)},
    )
    await create_internal_notification(
        "supplier_po_created",
        title="PO Supplier Baru",
        message=f"PO {no_po} ke {supplier_name} ({len(payload.items)} SKU) menunggu penerimaan gudang.",
        severity="info",
        reference_table="supplier_purchases",
        reference_id=purchase_id,
        target_roles=["staf_gudang", "manager"],
    )
    rows = await list_purchases()
    for row in rows:
        if str(row["purchase_id"]) == purchase_id:
            return row
    return po_body


async def receive_purchase(purchase_id: str, payload: PurchaseReceiveInput, current_user: InternalUser) -> dict[str, Any]:
    received_date = (payload.tanggal_terima or date.today().isoformat())[:10]

    async with httpx.AsyncClient(timeout=20) as client:
        pos = await _request(client, "GET", "supplier_purchases", params={"purchase_id": f"eq.{purchase_id}", "select": "*"})
        if not pos:
            raise HTTPException(status_code=404, detail="PO tidak ditemukan.")
        po = pos[0]
        if po.get("status") not in {"dipesan", "diterima_sebagian"}:
            raise HTTPException(status_code=409, detail="PO ini sudah selesai diterima atau dibatalkan.")

        existing_items = await _request(
            client,
            "GET",
            "supplier_purchase_items",
            params={"purchase_id": f"eq.{purchase_id}", "select": "*"},
        )
        items_by_id = {str(i["item_id"]): i for i in existing_items}

        total_added_good = 0
        total_added_received = 0
        updates: list[tuple[dict[str, Any], int, int, int, int]] = []

        for entry in payload.items:
            existing = items_by_id.get(entry.item_id)
            if not existing:
                raise HTTPException(status_code=404, detail=f"Item PO {entry.item_id} tidak ditemukan.")
            if entry.qty_rusak + entry.qty_retur > entry.qty_terima:
                raise HTTPException(status_code=422, detail="Jumlah rusak dan retur tidak boleh melebihi jumlah diterima.")
            prev_terima = int(existing.get("qty_terima") or 0)
            qty_pesan = int(existing.get("qty_pesan") or 0)
            if prev_terima + entry.qty_terima > qty_pesan:
                raise HTTPException(status_code=422, detail="Total diterima melebihi jumlah pesanan pada PO.")
            good_qty = entry.qty_terima - entry.qty_rusak - entry.qty_retur
            total_added_good += good_qty
            total_added_received += entry.qty_terima
            if entry.qty_terima > 0:
                updates.append((existing, entry.qty_terima, entry.qty_rusak, entry.qty_retur, good_qty))

        if total_added_received == 0:
            raise HTTPException(status_code=422, detail="Masukkan minimal 1 unit barang yang diterima.")

        # Apply item updates + stock increments + purchase_in movements
        for existing, add_terima, add_rusak, add_retur, good_qty in updates:
            new_terima = int(existing.get("qty_terima") or 0) + add_terima
            new_rusak = int(existing.get("qty_rusak") or 0) + add_rusak
            new_retur = int(existing.get("qty_retur") or 0) + add_retur
            await _request(
                client,
                "PATCH",
                "supplier_purchase_items",
                params={"item_id": f"eq.{existing['item_id']}"},
                body={
                    "qty_terima": new_terima,
                    "qty_rusak": new_rusak,
                    "qty_retur": new_retur,
                },
                prefer="return=minimal",
            )
            if good_qty > 0:
                prod_rows = await _request(
                    client,
                    "GET",
                    "products",
                    params={"product_id": f"eq.{existing['product_id']}", "select": "product_id,stok"},
                )
                if prod_rows:
                    old_stock = int(prod_rows[0]["stok"])
                    new_stock = old_stock + good_qty
                    await _request(
                        client,
                        "PATCH",
                        "products",
                        params={"product_id": f"eq.{existing['product_id']}", "stok": f"eq.{old_stock}"},
                        body={"stok": new_stock},
                        prefer="return=minimal",
                    )
                    movement = {
                        "movement_id": str(uuid4()),
                        "product_id": existing["product_id"],
                        "purchase_id": purchase_id,
                        "tipe_mutasi": "purchase_in",
                        "qty_change": good_qty,
                        "stok_sebelum": old_stock,
                        "stok_sesudah": new_stock,
                        "alasan": f"Penerimaan PO {po['no_po']}" + (f" — {payload.catatan.strip()}" if payload.catatan and payload.catatan.strip() else ""),
                        "created_by": current_user.entity_id if current_user.entity_type == "personnel" else None,
                        "created_at": _now_iso(),
                    }
                    await _request(client, "POST", "mis_stock_movements", body=movement, prefer="return=minimal")
                    from mis_sync import record_product_cost_from_po
                    await record_product_cost_from_po(
                        product_id=str(existing["product_id"]),
                        harga_beli=float(existing.get("harga_beli_satuan") or 0),
                        supplier_id=str(po.get("supplier_id")) if po.get("supplier_id") else None,
                        supplier_nama=None,
                        no_po=str(po.get("no_po") or purchase_id),
                        user=current_user,
                    )

        # Determine next PO status
        refreshed_items = await _request(
            client,
            "GET",
            "supplier_purchase_items",
            params={"purchase_id": f"eq.{purchase_id}", "select": "qty_pesan,qty_terima"},
        )
        all_received = all(int(i.get("qty_terima") or 0) >= int(i.get("qty_pesan") or 0) for i in refreshed_items)
        next_status = "diterima" if all_received else "diterima_sebagian"

        po_patch: dict[str, Any] = {
            "status": next_status,
            "tanggal_terima": received_date,
        }
        if payload.catatan and payload.catatan.strip():
            existing_note = (po.get("catatan") or "").strip()
            po_patch["catatan"] = f"{existing_note} | Terima ({received_date}): {payload.catatan.strip()}".strip(" |")

        await _request(
            client,
            "PATCH",
            "supplier_purchases",
            params={"purchase_id": f"eq.{purchase_id}"},
            body=po_patch,
            prefer="return=minimal",
        )

    await record_activity(
        current_user,
        action="update",
        resource_type="supplier_purchase",
        resource_id=purchase_id,
        module="warehouse",
        status="success",
        description=f"Menerima {total_added_received} unit ({total_added_good} unit layak masuk stok) untuk PO {po['no_po']}.",
        metadata={"no_po": po["no_po"], "status": next_status, "good_qty": total_added_good},
    )
    await create_internal_notification(
        "supplier_po_received",
        title="Penerimaan PO Supplier",
        message=f"PO {po['no_po']} dicatat {next_status.replace('_', ' ')} oleh {current_user.name} (+{total_added_good} unit layak ke stok).",
        severity="info" if next_status == "diterima" else "warning",
        reference_table="supplier_purchases",
        reference_id=purchase_id,
        target_roles=["manager", "admin"],
    )
    rows = await list_purchases()
    for row in rows:
        if str(row["purchase_id"]) == purchase_id:
            return row
    return po


async def cancel_purchase(purchase_id: str, payload: PurchaseCancelInput, current_user: InternalUser) -> dict[str, Any]:
    async with httpx.AsyncClient(timeout=15) as client:
        pos = await _request(client, "GET", "supplier_purchases", params={"purchase_id": f"eq.{purchase_id}", "select": "*"})
        if not pos:
            raise HTTPException(status_code=404, detail="PO tidak ditemukan.")
        po = pos[0]
        if po.get("status") != "dipesan":
            raise HTTPException(status_code=409, detail="Hanya PO berstatus dipesan yang dapat dibatalkan.")
        note = (payload.catatan or "").strip()
        po_patch: dict[str, Any] = {"status": "dibatalkan"}
        if note:
            existing_note = (po.get("catatan") or "").strip()
            po_patch["catatan"] = f"{existing_note} | Dibatalkan: {note}".strip(" |")
        await _request(
            client,
            "PATCH",
            "supplier_purchases",
            params={"purchase_id": f"eq.{purchase_id}"},
            body=po_patch,
            prefer="return=minimal",
        )
    await record_activity(
        current_user,
        action="cancel",
        resource_type="supplier_purchase",
        resource_id=purchase_id,
        module="warehouse",
        status="success",
        description=f"Membatalkan PO {po['no_po']}.",
        metadata={"no_po": po["no_po"], "catatan": payload.catatan},
    )
    rows = await list_purchases()
    for row in rows:
        if str(row["purchase_id"]) == purchase_id:
            return row
    return po
