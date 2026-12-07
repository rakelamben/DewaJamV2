from datetime import datetime, timezone
from typing import Any

import httpx
from fastapi import HTTPException
from pydantic import BaseModel, Field

from auth import InternalUser
from oas import create_internal_notification, record_activity
from pos import _request

DELIVERY_STATUSES = {"pending", "ready", "shipped", "delivered"}
PICKUP_STATUSES = {"pending", "ready", "picked_up"}


class FulfillmentUpdateInput(BaseModel):
    status: str
    tracking_number: str | None = Field(default=None, max_length=120)
    notes: str | None = Field(default=None, max_length=500)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


async def list_fulfillments(
    status: str | None = None,
    method: str | None = None,
) -> list[dict[str, Any]]:
    params: dict[str, str] = {
        "select": "*",
        "order": "created_at.desc",
        "limit": "200",
    }
    if status:
        params["status"] = f"eq.{status}"
    if method:
        params["method"] = f"eq.{method}"

    async with httpx.AsyncClient(timeout=15) as client:
        rows = await _request(client, "GET", "fulfillments", params=params)
        if not rows:
            return []

        tx_ids = list({str(r["transaction_id"]) for r in rows if r.get("transaction_id")})
        store_ids = list({str(r["store_id"]) for r in rows if r.get("store_id")})

        tx_rows = (
            await _request(
                client,
                "GET",
                "transactions",
                params={
                    "transaction_id": f"in.({','.join(tx_ids)})",
                    "select": "transaction_id,no_invoice,tanggal_transaksi,total_harga,payment_method,payment_status,order_status,status,buyer_name_snapshot,buyer_phone_snapshot",
                },
            )
            if tx_ids
            else []
        )
        item_rows = (
            await _request(
                client,
                "GET",
                "transaction_items",
                params={
                    "transaction_id": f"in.({','.join(tx_ids)})",
                    "select": "item_id,transaction_id,product_id,nama_barang_snapshot,qty,harga_satuan,subtotal",
                },
            )
            if tx_ids
            else []
        )
        store_rows = (
            await _request(
                client,
                "GET",
                "stores",
                params={
                    "store_id": f"in.({','.join(store_ids)})",
                    "select": "store_id,name,address",
                },
            )
            if store_ids
            else []
        )

    tx_map = {str(t["transaction_id"]): t for t in tx_rows}
    store_map = {str(s["store_id"]): s for s in store_rows}
    items_by_tx: dict[str, list[dict[str, Any]]] = {}
    for item in item_rows:
        items_by_tx.setdefault(str(item["transaction_id"]), []).append(item)

    result: list[dict[str, Any]] = []
    for row in rows:
        tx_id = str(row["transaction_id"])
        tx = tx_map.get(tx_id)
        tx_items = items_by_tx.get(tx_id, [])
        result.append(
            {
                **row,
                "transaction": tx,
                "items": tx_items,
                "item_count": sum(int(i.get("qty") or 0) for i in tx_items),
                "store": store_map.get(str(row["store_id"])) if row.get("store_id") else None,
            }
        )
    return result


async def update_fulfillment(
    fulfillment_id: str,
    payload: FulfillmentUpdateInput,
    current_user: InternalUser,
) -> dict[str, Any]:
    next_status = payload.status.strip().lower()
    async with httpx.AsyncClient(timeout=15) as client:
        rows = await _request(
            client,
            "GET",
            "fulfillments",
            params={"fulfillment_id": f"eq.{fulfillment_id}", "select": "*"},
        )
        if not rows:
            raise HTTPException(status_code=404, detail="Data pengiriman tidak ditemukan.")
        current = rows[0]
        method = str(current.get("method") or "delivery")
        allowed = DELIVERY_STATUSES if method == "delivery" else PICKUP_STATUSES
        if next_status not in allowed:
            raise HTTPException(
                status_code=422,
                detail=f"Status '{next_status}' tidak valid untuk metode {method}.",
            )

        tx_rows = await _request(
            client,
            "GET",
            "transactions",
            params={
                "transaction_id": f"eq.{current['transaction_id']}",
                "select": "transaction_id,no_invoice,payment_status,order_status,status",
            },
        )
        if not tx_rows:
            raise HTTPException(status_code=404, detail="Transaksi terkait tidak ditemukan.")
        tx = tx_rows[0]
        if tx.get("payment_status") != "paid":
            raise HTTPException(
                status_code=409,
                detail="Pesanan belum lunas. Tunggu pembayaran terkonfirmasi sebelum diproses.",
            )

        patch_body: dict[str, Any] = {
            "status": next_status,
            "updated_at": _now_iso(),
        }
        if payload.tracking_number is not None:
            patch_body["tracking_number"] = payload.tracking_number.strip() or None
        if payload.notes is not None:
            patch_body["notes"] = payload.notes.strip() or None

        await _request(
            client,
            "PATCH",
            "fulfillments",
            params={"fulfillment_id": f"eq.{fulfillment_id}"},
            body=patch_body,
            prefer="return=minimal",
        )

        # Sync transaction status
        if next_status in {"delivered", "picked_up"}:
            await _request(
                client,
                "PATCH",
                "transactions",
                params={"transaction_id": f"eq.{current['transaction_id']}"},
                body={"order_status": "completed", "status": "completed"},
                prefer="return=minimal",
            )
        elif next_status in {"ready", "shipped"}:
            await _request(
                client,
                "PATCH",
                "transactions",
                params={"transaction_id": f"eq.{current['transaction_id']}"},
                body={"order_status": "processing", "status": "processing"},
                prefer="return=minimal",
            )

    invoice = tx.get("no_invoice") or current["transaction_id"]
    await record_activity(
        current_user,
        action="status_change",
        resource_type="fulfillment",
        resource_id=fulfillment_id,
        module="warehouse",
        status="success",
        description=f"Memperbarui pengiriman {invoice} menjadi {next_status}.",
        metadata={
            "no_invoice": invoice,
            "status": next_status,
            "tracking_number": payload.tracking_number,
        },
    )
    await create_internal_notification(
        "order_fulfillment_updated",
        title="Update Pengiriman Pesanan",
        message=f"Pesanan {invoice} diperbarui menjadi {next_status} oleh {current_user.name}.",
        severity="info",
        reference_table="fulfillments",
        reference_id=fulfillment_id,
        target_roles=["manager"],
    )

    refreshed = await list_fulfillments()
    for row in refreshed:
        if str(row["fulfillment_id"]) == fulfillment_id:
            return row
    return {**current, **patch_body}
