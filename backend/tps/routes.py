from uuid import uuid4

import httpx
from fastapi import APIRouter, Depends, HTTPException

from core.auth import InternalUser, require_capability
from core.config import SCHEMA_TPS
from core.db import db_request
from dss.schemas import SupplierBody
from masterdata import (
    ProductCostInput,
    ProductInput,
    StoreInput,
    SupplierUpdateInput,
    create_master_product,
    create_master_store,
    delete_master_product,
    delete_master_store,
    list_master_products,
    list_master_stores,
    set_product_cost,
    update_master_product,
    update_master_store,
    update_master_supplier,
)
from oas import record_activity
from pos import (
    CancelTransactionInput,
    PosTransactionInput,
    cancel_transaction,
    create_transaction,
    get_transaction,
    list_products,
    list_today_transactions,
)
from warehouse import StockMovementInput, create_movement, get_movements, get_stock
from fulfillment import FulfillmentUpdateInput, list_fulfillments, update_fulfillment
from purchases import (
    PurchaseCancelInput,
    PurchaseCreateInput,
    PurchaseReceiveInput,
    cancel_purchase,
    create_purchase,
    list_purchases,
    receive_purchase,
)
from workflow import (
    WorkflowCreateInput,
    WorkflowDecisionInput,
    create_workflow,
    decide_workflow,
    fulfill_workflow,
    list_branch_replenishments,
)

router = APIRouter(prefix="/api/tps", tags=["TPS"])


# --- POS ---
@router.get("/pos/products")
async def read_pos_products(
    _: InternalUser = Depends(require_capability("tps.pos.access")),
):
    return await list_products()


@router.post("/pos/transactions")
async def create_pos_transaction(
    payload: PosTransactionInput,
    current_user: InternalUser = Depends(require_capability("tps.pos.create")),
):
    return await create_transaction(payload, current_user)


@router.get("/pos/transactions/today")
async def read_today_pos_transactions(
    _: InternalUser = Depends(require_capability("tps.pos.view")),
):
    return await list_today_transactions()


@router.get("/pos/transactions/{transaction_id}")
async def read_pos_transaction(
    transaction_id: str,
    _: InternalUser = Depends(require_capability("tps.pos.view")),
):
    return await get_transaction(transaction_id)


@router.post("/pos/transactions/{transaction_id}/cancel")
async def cancel_pos_transaction(
    transaction_id: str,
    payload: CancelTransactionInput,
    current_user: InternalUser = Depends(require_capability("tps.pos.create")),
):
    return await cancel_transaction(transaction_id, payload, current_user)


# --- Warehouse ---
@router.get("/warehouse/stock")
async def read_warehouse_stock(
    _: InternalUser = Depends(require_capability("tps.warehouse.view")),
):
    return await get_stock()


@router.get("/warehouse/movements")
async def read_warehouse_movements(
    product_id: str | None = None,
    tipe_mutasi: str | None = None,
    _: InternalUser = Depends(require_capability("tps.warehouse.view")),
):
    return await get_movements(product_id, tipe_mutasi)


@router.post("/warehouse/movements", status_code=201)
async def add_warehouse_movement(
    payload: StockMovementInput,
    current_user: InternalUser = Depends(require_capability("tps.warehouse.create")),
):
    if payload.tipe_mutasi in {"adjustment", "damaged", "return_in", "return_out"}:
        raise HTTPException(
            status_code=409,
            detail="Tipe mutasi ini harus diajukan melalui workflow approval.",
        )
    return await create_movement(payload, current_user)


# --- Branch Replenishment (Suplai Cabang) ---
@router.get("/replenishments")
async def read_branch_replenishments(
    status: str | None = None,
    current_user: InternalUser = Depends(require_capability("tps.replenishment.view")),
):
    return await list_branch_replenishments(current_user, status)


@router.post("/replenishments", status_code=201)
async def add_branch_replenishment(
    payload: WorkflowCreateInput,
    current_user: InternalUser = Depends(require_capability("tps.replenishment.create")),
):
    normalized = payload.model_copy(update={"tipe_mutasi": "branch_replenishment"})
    return await create_workflow(normalized, current_user)


@router.post("/replenishments/{request_id}/approve")
async def approve_branch_replenishment(
    request_id: str,
    payload: WorkflowDecisionInput,
    current_user: InternalUser = Depends(require_capability("oas.workflows.approve")),
):
    return await decide_workflow(request_id, "approve", payload, current_user)


@router.post("/replenishments/{request_id}/reject")
async def reject_branch_replenishment(
    request_id: str,
    payload: WorkflowDecisionInput,
    current_user: InternalUser = Depends(require_capability("oas.workflows.approve")),
):
    return await decide_workflow(request_id, "reject", payload, current_user)


@router.post("/replenishments/{request_id}/fulfill")
async def fulfill_branch_replenishment_route(
    request_id: str,
    payload: WorkflowDecisionInput,
    current_user: InternalUser = Depends(require_capability("tps.replenishment.fulfill")),
):
    return await fulfill_workflow(request_id, payload, current_user)


# --- Supplier Purchase Orders (PO & Inbound Receiving) ---
@router.get("/purchases")
async def read_supplier_purchases(
    status: str | None = None,
    supplier_id: str | None = None,
    _: InternalUser = Depends(require_capability("tps.purchases.view")),
):
    return await list_purchases(status, supplier_id)


@router.post("/purchases", status_code=201)
async def add_supplier_purchase(
    payload: PurchaseCreateInput,
    current_user: InternalUser = Depends(require_capability("tps.purchases.create")),
):
    return await create_purchase(payload, current_user)


@router.post("/purchases/{purchase_id}/receive")
async def receive_supplier_purchase(
    purchase_id: str,
    payload: PurchaseReceiveInput,
    current_user: InternalUser = Depends(require_capability("tps.purchases.receive")),
):
    return await receive_purchase(purchase_id, payload, current_user)


@router.post("/purchases/{purchase_id}/cancel")
async def cancel_supplier_purchase(
    purchase_id: str,
    payload: PurchaseCancelInput,
    current_user: InternalUser = Depends(require_capability("tps.purchases.create")),
):
    return await cancel_purchase(purchase_id, payload, current_user)


# --- Online Order Fulfillment ---
@router.get("/fulfillments")
async def read_order_fulfillments(
    status: str | None = None,
    method: str | None = None,
    _: InternalUser = Depends(require_capability("tps.fulfillment.view")),
):
    return await list_fulfillments(status, method)


@router.patch("/fulfillments/{fulfillment_id}")
async def patch_order_fulfillment(
    fulfillment_id: str,
    payload: FulfillmentUpdateInput,
    current_user: InternalUser = Depends(require_capability("tps.fulfillment.manage")),
):
    return await update_fulfillment(fulfillment_id, payload, current_user)


# --- Master Data: Products ---
@router.get("/products")
async def read_master_products(
    _: InternalUser = Depends(require_capability("tps.products.view")),
):
    return await list_master_products()


@router.post("/products", status_code=201)
async def add_master_product(
    payload: ProductInput,
    _: InternalUser = Depends(require_capability("tps.products.manage")),
):
    return await create_master_product(payload)


@router.patch("/products/{product_id}")
async def edit_master_product(
    product_id: str,
    payload: ProductInput,
    _: InternalUser = Depends(require_capability("tps.products.manage")),
):
    return await update_master_product(product_id, payload)


@router.delete("/products/{product_id}")
async def remove_master_product(
    product_id: str,
    _: InternalUser = Depends(require_capability("tps.products.manage")),
):
    return await delete_master_product(product_id)


@router.post("/products/{product_id}/cost", status_code=201)
async def add_product_cost(
    product_id: str,
    payload: ProductCostInput,
    current_user: InternalUser = Depends(require_capability("tps.products.manage")),
):
    return await set_product_cost(product_id, payload, current_user)


# --- Master Data: Stores ---
@router.get("/stores")
async def read_master_stores(
    _: InternalUser = Depends(require_capability("tps.stores.view")),
):
    return await list_master_stores()


@router.post("/stores", status_code=201)
async def add_master_store(
    payload: StoreInput,
    _: InternalUser = Depends(require_capability("tps.stores.manage")),
):
    return await create_master_store(payload)


@router.patch("/stores/{store_id}")
async def edit_master_store(
    store_id: str,
    payload: StoreInput,
    _: InternalUser = Depends(require_capability("tps.stores.manage")),
):
    return await update_master_store(store_id, payload)


@router.delete("/stores/{store_id}")
async def remove_master_store(
    store_id: str,
    _: InternalUser = Depends(require_capability("tps.stores.manage")),
):
    return await delete_master_store(store_id)


# --- Master Data: Suppliers ---
@router.get("/suppliers")
async def read_suppliers(
    _: InternalUser = Depends(require_capability("tps.suppliers.view")),
):
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            return await db_request(
                client,
                "GET",
                "suppliers",
                schema=SCHEMA_TPS,
                params={"order": "nama.asc"},
            )
    except RuntimeError as error:
        raise HTTPException(status_code=502, detail="Gagal mengakses data supplier.") from error


@router.post("/suppliers", status_code=201)
async def create_supplier(
    payload: SupplierBody,
    user: InternalUser = Depends(require_capability("tps.suppliers.manage")),
):
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            rows = await db_request(
                client,
                "POST",
                "suppliers",
                schema=SCHEMA_TPS,
                body={"supplier_id": str(uuid4()), **payload.model_dump()},
                prefer="return=representation",
            )
            result = rows[0]
    except RuntimeError as error:
        raise HTTPException(status_code=502, detail="Gagal menyimpan data supplier.") from error
    await record_activity(
        user,
        action="create",
        resource_type="suppliers",
        resource_id=result["supplier_id"],
        module="tps",
        status="success",
        description="Membuat master supplier.",
    )
    return result


@router.patch("/suppliers/{supplier_id}")
async def edit_supplier(
    supplier_id: str,
    payload: SupplierUpdateInput,
    user: InternalUser = Depends(require_capability("tps.suppliers.manage")),
):
    return await update_master_supplier(supplier_id, payload, user)
