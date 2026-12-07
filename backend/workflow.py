from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

import httpx
from fastapi import HTTPException
from pydantic import BaseModel, Field

from core.auth import InternalUser, has_capability
from oas import _request, create_internal_notification, record_activity

APPROVAL_TYPES = {"adjustment", "damaged", "return_in", "return_out", "branch_replenishment"}
ROLE_AUTHORITY = {
    "staf_operasional": 1,
    "staf_gudang": 1,
    "manager": 2,
    "executive": 3,
    "admin": 4,
}
MOVEMENT_DELTAS = {
    "damaged": lambda qty: -abs(qty),
    "return_in": lambda qty: abs(qty),
    "return_out": lambda qty: -abs(qty),
    "branch_replenishment": lambda qty: abs(qty),
}


class WorkflowBulkItem(BaseModel):
    product_id: str
    qty: int = Field(gt=0)


class WorkflowCreateInput(BaseModel):
    product_id: str | None = None
    tipe_mutasi: str
    qty_change: int | None = None
    items: list[WorkflowBulkItem] | None = None
    alasan: str = Field(min_length=1, max_length=500)
    store_id: str | None = None
    transaction_id: str | None = None
    attachment_document_id: str | None = None


class WorkflowDecisionInput(BaseModel):
    catatan: str | None = Field(default=None, max_length=1000)


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _personnel_id(user: InternalUser) -> str | None:
    return user.entity_id if user.entity_type == "personnel" else None


def resolve_workflow_routing(tipe_mutasi: str, user: InternalUser) -> dict[str, Any]:
    """Determine approval routing based on request risk and requester authority (DoA + SoD)."""
    level = ROLE_AUTHORITY.get(user.role, 1)
    if tipe_mutasi == "branch_replenishment":
        if level >= 2:
            return {
                "auto_approve": True,
                "auto_execute": False,
                "approval_mode": "auto_approved_authority",
                "required_approver_roles": [],
            }
        return {
            "auto_approve": False,
            "auto_execute": False,
            "approval_mode": "standard",
            "required_approver_roles": ["manager", "executive", "admin"],
        }

    if level >= 3:
        return {
            "auto_approve": True,
            "auto_execute": True,
            "approval_mode": "auto_approved_authority",
            "required_approver_roles": [],
        }
    if user.role == "manager":
        return {
            "auto_approve": False,
            "auto_execute": False,
            "approval_mode": "escalated_to_executive",
            "required_approver_roles": ["executive", "admin"],
        }
    return {
        "auto_approve": False,
        "auto_execute": False,
        "approval_mode": "standard",
        "required_approver_roles": ["manager", "executive", "admin"],
    }


def _delta(movement_type: str, qty: int) -> int:
    if qty == 0:
        raise HTTPException(status_code=422, detail="Perubahan stok tidak boleh nol.")
    if movement_type == "adjustment":
        return qty
    return MOVEMENT_DELTAS[movement_type](qty)


async def _history(
    request_id: str,
    from_status: str | None,
    to_status: str,
    changed_by: str | None,
    reason: str | None = None,
    metadata: dict[str, Any] | None = None,
) -> None:
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            await _request(client, "POST", "workflow_status_history", body={
                "history_id": str(uuid4()),
                "request_id": request_id,
                "from_status": from_status,
                "to_status": to_status,
                "changed_by": changed_by,
                "reason": reason,
                "metadata": metadata or {},
                "created_at": _now(),
            }, prefer="return=minimal")
    except Exception:
        # History is important but must not turn a successfully completed
        # business operation into a false failure.
        await record_activity(None, action="history_failed", resource_type="workflow_request", resource_id=request_id, module="workflow", status="failed", description="Gagal mencatat riwayat status workflow.")


async def create_workflow(payload: WorkflowCreateInput, user: InternalUser) -> dict[str, Any]:
    if payload.tipe_mutasi not in APPROVAL_TYPES:
        raise HTTPException(status_code=422, detail="Tipe mutasi ini tidak membutuhkan workflow approval.")
    is_replenishment = payload.tipe_mutasi == "branch_replenishment"
    routing = resolve_workflow_routing(payload.tipe_mutasi, user)
    now_ts = _now()
    actor_id = _personnel_id(user)
    initial_status = "approved" if routing["auto_approve"] else "pending"
    approved_at = now_ts if routing["auto_approve"] else None
    auto_note = (
        f"Otomatis disetujui berdasarkan kewenangan peran ({user.role})."
        if routing["auto_approve"]
        else None
    )
    request_id = str(uuid4())

    if is_replenishment:
        if not payload.store_id:
            raise HTTPException(status_code=422, detail="Cabang tujuan wajib dipilih.")
        merged_qty: dict[str, int] = {}
        if payload.items:
            for entry in payload.items:
                merged_qty[entry.product_id] = merged_qty.get(entry.product_id, 0) + entry.qty
        elif payload.product_id and payload.qty_change and payload.qty_change > 0:
            merged_qty[payload.product_id] = payload.qty_change
        if not merged_qty:
            raise HTTPException(status_code=422, detail="Pilih minimal satu produk beserta jumlah unit.")

        async with httpx.AsyncClient(timeout=15) as client:
            stores = await _request(
                client,
                "GET",
                "stores",
                params={"store_id": f"eq.{payload.store_id}", "is_active": "eq.true", "select": "store_id,name"},
            )
            if not stores:
                raise HTTPException(status_code=404, detail="Cabang aktif tidak ditemukan.")
            store_name = str(stores[0]["name"])

            product_ids = ",".join(merged_qty.keys())
            products = await _request(
                client,
                "GET",
                "products",
                params={"product_id": f"in.({product_ids})", "select": "product_id,nama_barang,stok"},
            )
            by_id = {str(p["product_id"]): p for p in products}
            if len(by_id) != len(merged_qty):
                raise HTTPException(status_code=404, detail="Ada produk yang tidak ditemukan.")

            resolved_items: list[dict[str, Any]] = []
            for pid, qty in merged_qty.items():
                product = by_id[pid]
                stock = int(product["stok"])
                if qty > stock:
                    raise HTTPException(
                        status_code=409,
                        detail=f"Permintaan {product['nama_barang']} ({qty} unit) melebihi stok pusat ({stock} unit).",
                    )
                resolved_items.append(
                    {
                        "product_id": pid,
                        "product_name": product["nama_barang"],
                        "qty": qty,
                        "stok_sebelum": stock,
                    }
                )

            total_sku = len(resolved_items)
            total_qty = sum(item["qty"] for item in resolved_items)
            summary_label = (
                resolved_items[0]["product_name"]
                if total_sku == 1
                else f"{total_sku} produk ({total_qty} unit)"
            )
            request_title = f"Isi Ulang {store_name} — {summary_label}"
            request_body = {
                "request_id": request_id,
                "tipe_request": "branch_replenishment",
                "reference_table": "stores",
                "reference_id": payload.store_id,
                "deskripsi": payload.alasan.strip(),
                "requested_by": actor_id,
                "current_status": initial_status,
                "title": request_title,
                "priority": "normal",
                "requested_at": now_ts,
                "approved_at": approved_at,
                "metadata": {
                    "tipe_mutasi": "branch_replenishment",
                    "store_id": payload.store_id,
                    "store_name": store_name,
                    "items": resolved_items,
                    "total_sku": total_sku,
                    "total_qty": total_qty,
                    "qty_change": total_qty,
                    "product_name": summary_label,
                    "approval_mode": routing["approval_mode"],
                    "auto_approved": routing["auto_approve"],
                    "requester_role": user.role,
                    "required_approver_roles": routing["required_approver_roles"],
                },
                "created_at": now_ts,
                "updated_at": now_ts,
            }
            rows = await _request(client, "POST", "workflow_requests", body=request_body, prefer="return=representation")
            await _request(
                client,
                "POST",
                "workflow_approvals",
                body={
                    "approval_id": str(uuid4()),
                    "request_id": request_id,
                    "approver_id": actor_id if routing["auto_approve"] else None,
                    "status": initial_status,
                    "catatan": auto_note,
                    "approved_at": approved_at,
                    "decided_at": approved_at,
                    "decision": "auto_approved" if routing["auto_approve"] else None,
                    "created_at": now_ts,
                },
                prefer="return=minimal",
            )
        await _history(
            request_id,
            None,
            initial_status,
            actor_id,
            auto_note or payload.alasan,
            {"approval_mode": routing["approval_mode"], "auto_approved": routing["auto_approve"]},
        )
        await record_activity(
            user,
            action="create",
            resource_type="workflow_request",
            resource_id=request_id,
            module="workflow",
            status="success",
            description=(
                f"Membuat permintaan isi ulang cabang {store_name} ({summary_label}) — otomatis disetujui."
                if routing["auto_approve"]
                else f"Membuat permintaan isi ulang cabang {store_name} ({summary_label})."
            ),
            metadata=request_body["metadata"],
        )
        if routing["auto_approve"]:
            await create_internal_notification(
                "workflow_approved",
                title="Isi ulang cabang siap dikirim",
                message=f"{store_name}: {summary_label} (otomatis disetujui oleh {user.name}) siap dikirim gudang.",
                reference_table="workflow_requests",
                reference_id=request_id,
                target_roles=["staf_gudang", "manager", "admin"],
            )
        else:
            await create_internal_notification(
                "workflow_created",
                title="Permintaan isi ulang cabang baru",
                message=f"{store_name}: {summary_label} menunggu persetujuan.",
                reference_table="workflow_requests",
                reference_id=request_id,
                target_roles=routing["required_approver_roles"],
            )
        return rows[0] if rows else request_body

    if not payload.product_id or payload.qty_change is None:
        raise HTTPException(status_code=422, detail="Produk dan perubahan stok wajib diisi.")
    delta = _delta(payload.tipe_mutasi, payload.qty_change)
    async with httpx.AsyncClient(timeout=15) as client:
        products = await _request(client, "GET", "products", params={"product_id": f"eq.{payload.product_id}", "select": "product_id,nama_barang,stok"})
        if not products:
            raise HTTPException(status_code=404, detail="Produk tidak ditemukan.")
        product = products[0]
        old_stock = int(product["stok"])
        expected_stock = old_stock + delta
        if expected_stock < 0:
            raise HTTPException(status_code=409, detail="Stok hasil request tidak boleh negatif.")
        request_title = f"{payload.tipe_mutasi} - {product['nama_barang']}"
        request_body = {
            "request_id": request_id,
            "tipe_request": f"stock_{payload.tipe_mutasi}",
            "reference_table": "products",
            "reference_id": payload.product_id,
            "deskripsi": payload.alasan.strip(),
            "requested_by": actor_id,
            "current_status": initial_status,
            "title": request_title,
            "priority": "normal",
            "requested_at": now_ts,
            "approved_at": approved_at,
            "metadata": {
                "product_id": payload.product_id,
                "product_name": product["nama_barang"],
                "tipe_mutasi": payload.tipe_mutasi,
                "qty_change": delta,
                "stok_sebelum": old_stock,
                "stok_diharapkan": expected_stock,
                "transaction_id": payload.transaction_id,
                "attachment_document_id": payload.attachment_document_id,
                "approval_mode": routing["approval_mode"],
                "auto_approved": routing["auto_approve"],
                "requester_role": user.role,
                "required_approver_roles": routing["required_approver_roles"],
            },
            "created_at": now_ts,
            "updated_at": now_ts,
        }
        rows = await _request(client, "POST", "workflow_requests", body=request_body, prefer="return=representation")
        await _request(client, "POST", "workflow_approvals", body={
            "approval_id": str(uuid4()),
            "request_id": request_id,
            "approver_id": actor_id if routing["auto_approve"] else None,
            "status": initial_status,
            "catatan": auto_note,
            "approved_at": approved_at,
            "decided_at": approved_at,
            "decision": "auto_approved" if routing["auto_approve"] else None,
            "created_at": now_ts,
        }, prefer="return=minimal")
    await _history(
        request_id,
        None,
        initial_status,
        actor_id,
        auto_note or payload.alasan,
        {"approval_mode": routing["approval_mode"], "auto_approved": routing["auto_approve"]},
    )
    await record_activity(user, action="create", resource_type="workflow_request", resource_id=request_id, module="workflow", status="success", description=f"Membuat request {request_title}.", metadata=request_body["metadata"])
    if routing["auto_execute"]:
        created_row = rows[0] if rows else request_body
        return await execute_workflow(created_row, user)
    escalated_note = " (Eskalasi Executive/Admin)" if routing["approval_mode"] == "escalated_to_executive" else ""
    await create_internal_notification("workflow_created", title=f"Approval stok baru{escalated_note}", message=f"Request {payload.tipe_mutasi} untuk {product['nama_barang']} menunggu persetujuan.", reference_table="workflow_requests", reference_id=request_id, target_roles=routing["required_approver_roles"])
    return rows[0] if rows else request_body


async def list_workflows(user: InternalUser, status: str | None = None) -> list[dict[str, Any]]:
    params: dict[str, str] = {
        "select": "*",
        "order": "created_at.desc",
        "limit": "200",
        "tipe_request": "neq.branch_replenishment",
    }
    if status:
        params["current_status"] = f"eq.{status}"
    if not (has_capability(user, "oas.workflows.approve") or has_capability(user, "oas.activity_logs.view")):
        params["requested_by"] = f"eq.{user.entity_id}"
    async with httpx.AsyncClient(timeout=10) as client:
        rows = await _request(client, "GET", "workflow_requests", params=params)
        approvals = await _request(client, "GET", "workflow_approvals", params={"request_id": f"in.({','.join(str(row['request_id']) for row in rows)})", "select": "*"}) if rows else []
    by_request = {str(row["request_id"]): row for row in approvals}
    return [{**row, "approval": by_request.get(str(row["request_id"]))} for row in rows]


async def list_branch_replenishments(user: InternalUser, status: str | None = None) -> list[dict[str, Any]]:
    params: dict[str, str] = {
        "select": "*",
        "order": "created_at.desc",
        "limit": "200",
        "tipe_request": "eq.branch_replenishment",
    }
    if status:
        params["current_status"] = f"eq.{status}"
    if not (
        has_capability(user, "oas.workflows.approve")
        or has_capability(user, "oas.activity_logs.view")
        or has_capability(user, "tps.replenishment.fulfill")
        or has_capability(user, "tps.warehouse.create")
    ):
        params["requested_by"] = f"eq.{user.entity_id}"
    async with httpx.AsyncClient(timeout=10) as client:
        rows = await _request(client, "GET", "workflow_requests", params=params)
        approvals = await _request(client, "GET", "workflow_approvals", params={"request_id": f"in.({','.join(str(row['request_id']) for row in rows)})", "select": "*"}) if rows else []
    by_request = {str(row["request_id"]): row for row in approvals}
    return [{**row, "approval": by_request.get(str(row["request_id"]))} for row in rows]


async def get_workflow(request_id: str, user: InternalUser) -> dict[str, Any]:
    async with httpx.AsyncClient(timeout=10) as client:
        rows = await _request(client, "GET", "workflow_requests", params={"request_id": f"eq.{request_id}", "select": "*"})
        if not rows:
            raise HTTPException(status_code=404, detail="Workflow tidak ditemukan.")
        request = rows[0]
        is_warehouse_replenishment = has_capability(user, "tps.warehouse.create") and request.get("tipe_request") == "branch_replenishment"
        if not (has_capability(user, "oas.workflows.approve") or has_capability(user, "oas.activity_logs.view") or is_warehouse_replenishment) and str(request.get("requested_by")) != user.entity_id:
            raise HTTPException(status_code=403, detail="Workflow bukan milik Anda.")
        approvals = await _request(client, "GET", "workflow_approvals", params={"request_id": f"eq.{request_id}", "select": "*"})
        history = await _request(client, "GET", "workflow_status_history", params={"request_id": f"eq.{request_id}", "order": "created_at.asc"})
    return {**request, "approval": approvals[0] if approvals else None, "history": history}


async def decide_workflow(request_id: str, decision: str, payload: WorkflowDecisionInput, user: InternalUser) -> dict[str, Any]:
    if not has_capability(user, "oas.workflows.approve"):
        raise HTTPException(status_code=403, detail="Akun tidak memiliki izin untuk memproses approval.")
    async with httpx.AsyncClient(timeout=20) as client:
        requests = await _request(client, "GET", "workflow_requests", params={"request_id": f"eq.{request_id}", "select": "*"})
        if not requests:
            raise HTTPException(status_code=404, detail="Workflow tidak ditemukan.")
        request = requests[0]
        if request.get("current_status") != "pending":
            raise HTTPException(status_code=409, detail="Workflow sudah tidak menunggu approval.")
        if str(request.get("requested_by")) == user.entity_id:
            raise HTTPException(status_code=403, detail="Pengaju tidak dapat menyetujui request sendiri.")
        metadata = request.get("metadata") or {}
        required_roles = metadata.get("required_approver_roles")
        if (
            isinstance(required_roles, list)
            and required_roles
            and user.role != "admin"
            and user.role not in required_roles
        ):
            raise HTTPException(
                status_code=403,
                detail="Request ini dieskalasi dan hanya dapat disetujui oleh Executive atau Admin.",
            )
        if decision == "reject" and not (payload.catatan or "").strip():
            raise HTTPException(status_code=422, detail="Alasan penolakan wajib diisi.")
        approval_status = "approved" if decision == "approve" else "rejected"
        updated = await _request(client, "PATCH", "workflow_approvals", params={"request_id": f"eq.{request_id}", "status": "eq.pending"}, body={"approver_id": user.entity_id, "status": approval_status, "catatan": payload.catatan, "approved_at": _now(), "decided_at": _now(), "decision": decision}, prefer="return=representation")
        if not updated:
            raise HTTPException(status_code=409, detail="Approval sudah diproses oleh user lain.")
        next_status = "rejected" if decision == "reject" else "approved"
        request_updated = await _request(client, "PATCH", "workflow_requests", params={"request_id": f"eq.{request_id}", "current_status": "eq.pending"}, body={"current_status": next_status, "approved_at": _now() if decision == "approve" else None, "rejected_at": _now() if decision == "reject" else None, "updated_at": _now()}, prefer="return=representation")
        if not request_updated:
            raise HTTPException(status_code=409, detail="Status workflow berubah saat approval diproses.")
    await _history(request_id, "pending", "rejected" if decision == "reject" else "approved", user.entity_id, payload.catatan)
    await record_activity(user, action=decision, resource_type="workflow_request", resource_id=request_id, module="workflow", status="success", description=f"Workflow {decision}.", metadata={"catatan": payload.catatan})
    await create_internal_notification("workflow_rejected" if decision == "reject" else "workflow_approved", title=f"Workflow {decision}", message=payload.catatan or f"Workflow {decision} oleh {user.name}.", reference_table="workflow_requests", reference_id=request_id, target_roles=["staf_gudang", "staf_operasional"])
    if decision == "reject" or request.get("tipe_request") == "branch_replenishment":
        return await get_workflow(request_id, user)
    return await execute_workflow(request, user)


async def fulfill_workflow(request_id: str, payload: WorkflowDecisionInput, user: InternalUser) -> dict[str, Any]:
    if not (has_capability(user, "tps.replenishment.fulfill") or has_capability(user, "tps.warehouse.create")):
        raise HTTPException(status_code=403, detail="Akun tidak memiliki izin untuk memproses pengiriman gudang.")
    async with httpx.AsyncClient(timeout=15) as client:
        requests = await _request(client, "GET", "workflow_requests", params={"request_id": f"eq.{request_id}", "select": "*"})
        if not requests:
            raise HTTPException(status_code=404, detail="Workflow tidak ditemukan.")
        request = requests[0]
        if request.get("tipe_request") != "branch_replenishment":
            raise HTTPException(status_code=422, detail="Hanya permintaan isi ulang cabang yang dapat ditandai dikirim.")
        if request.get("current_status") != "approved":
            raise HTTPException(status_code=409, detail="Permintaan harus berstatus disetujui sebelum dikirim.")
        metadata = dict(request.get("metadata") or {})
        if payload.catatan and payload.catatan.strip():
            metadata["fulfillment_note"] = payload.catatan.strip()
        updated = await _request(
            client,
            "PATCH",
            "workflow_requests",
            params={"request_id": f"eq.{request_id}", "current_status": "eq.approved"},
            body={
                "current_status": "fulfilled",
                "executed_by": user.entity_id,
                "executed_at": _now(),
                "metadata": metadata,
                "updated_at": _now(),
            },
            prefer="return=representation",
        )
        if not updated:
            raise HTTPException(status_code=409, detail="Status workflow berubah saat diproses.")
    await _history(request_id, "approved", "fulfilled", user.entity_id, payload.catatan or "Barang dikirim ke cabang.", metadata)
    await record_activity(user, action="execute", resource_type="workflow_request", resource_id=request_id, module="workflow", status="success", description="Menandai permintaan isi ulang cabang sudah dikirim.", metadata={"fulfillment_note": metadata.get("fulfillment_note")})
    store_name = metadata.get("store_name") or "cabang"
    await create_internal_notification(
        "workflow_executed",
        title="Isi ulang cabang dikirim",
        message=f"Suplai ke {store_name} ({metadata.get('product_name', 'Produk')}) telah dikirim oleh {user.name}.",
        severity="success",
        reference_table="workflow_requests",
        reference_id=request_id,
        target_roles=["staf_operasional", "manager"],
    )
    return await get_workflow(request_id, user)


async def execute_workflow(request: dict[str, Any], user: InternalUser) -> dict[str, Any]:
    metadata = request.get("metadata") or {}
    product_id = str(metadata.get("product_id") or request.get("reference_id"))
    delta = int(metadata.get("qty_change", 0))
    request_id = str(request["request_id"])
    async with httpx.AsyncClient(timeout=20) as client:
        products = await _request(client, "GET", "products", params={"product_id": f"eq.{product_id}", "select": "product_id,stok"})
        if not products:
            raise HTTPException(status_code=404, detail="Produk workflow tidak ditemukan.")
        old_stock = int(products[0]["stok"])
        expected_snapshot = int(metadata.get("stok_sebelum", old_stock))
        if old_stock != expected_snapshot:
            await _request(client, "PATCH", "workflow_requests", params={"request_id": f"eq.{request_id}"}, body={"current_status": "failed", "execution_error": "Stok berubah sejak request dibuat.", "updated_at": _now()}, prefer="return=minimal")
            await _history(request_id, "approved", "failed", user.entity_id, "Stok berubah sejak request dibuat.")
            await create_internal_notification("workflow_stock_conflict", title="Konflik stok", message="Workflow tidak dapat dieksekusi karena stok berubah.", severity="critical", reference_table="workflow_requests", reference_id=request_id, target_roles=["manager", "admin"])
            raise HTTPException(status_code=409, detail="Stok berubah sejak request dibuat. Workflow gagal dieksekusi.")
        new_stock = old_stock + delta
        if new_stock < 0:
            raise HTTPException(status_code=409, detail="Stok akhir tidak boleh negatif.")
        changed = await _request(client, "PATCH", "products", params={"product_id": f"eq.{product_id}", "stok": f"eq.{old_stock}"}, body={"stok": new_stock}, prefer="return=representation")
        if not changed:
            raise HTTPException(status_code=409, detail="Stok berubah oleh proses lain.")
        movement_id = str(uuid4())
        try:
            movement = await _request(client, "POST", "mis_stock_movements", body={"movement_id": movement_id, "product_id": product_id, "tipe_mutasi": metadata.get("tipe_mutasi"), "qty_change": delta, "stok_sebelum": old_stock, "stok_sesudah": new_stock, "transaction_id": metadata.get("transaction_id"), "alasan": request.get("deskripsi"), "created_by": user.entity_id, "workflow_request_id": request_id}, prefer="return=representation")
            result = movement[0] if movement else {"movement_id": movement_id}
            await _request(client, "PATCH", "workflow_requests", params={"request_id": f"eq.{request_id}", "current_status": "eq.approved"}, body={"current_status": "executed", "executed_by": user.entity_id, "executed_at": _now(), "updated_at": _now()}, prefer="return=minimal")
        except Exception:
            await _request(client, "PATCH", "products", params={"product_id": f"eq.{product_id}", "stok": f"eq.{new_stock}"}, body={"stok": old_stock}, prefer="return=minimal")
            await _request(client, "PATCH", "workflow_requests", params={"request_id": f"eq.{request_id}"}, body={"current_status": "failed", "execution_error": "Gagal membuat stock movement.", "updated_at": _now()}, prefer="return=minimal")
            await _history(request_id, "approved", "failed", user.entity_id, "Gagal membuat stock movement.")
            raise
    await _history(request_id, "approved", "executed", user.entity_id, "Stock movement berhasil dibuat.", {"movement_id": result.get("movement_id")})
    await record_activity(user, action="execute", resource_type="stock_movement", resource_id=str(result.get("movement_id")), module="workflow", status="success", description="Workflow berhasil dieksekusi menjadi stock movement.", metadata={"workflow_request_id": request_id, "stok_sebelum": old_stock, "stok_sesudah": new_stock})
    await create_internal_notification("workflow_executed", title="Workflow selesai dieksekusi", message="Approval berhasil diterapkan ke stok.", severity="success", reference_table="workflow_requests", reference_id=request_id, target_roles=["manager", "admin"])
    return await get_workflow(request_id, user)
