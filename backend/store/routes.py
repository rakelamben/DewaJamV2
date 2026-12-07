import httpx
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials

from customer_auth import (
    CustomerProfileUpdate,
    CustomerRegisterInput,
    customer_bearer,
    get_customer_profile,
    register_customer,
    update_customer_profile,
)
from customer_cart import (
    CartItemInput,
    add_cart_item,
    clear_cart,
    delete_cart_item,
    get_cart,
    update_cart_item,
)
from customer_marketplace import (
    AddressInput,
    AddressUpdate,
    MarketplaceCheckoutInput,
    confirm_marketplace_payment,
    create_address,
    create_marketplace_transaction,
    delete_address,
    get_customer_order,
    list_addresses,
    list_customer_orders,
    list_marketplace_stores,
    update_address,
)
from es.schemas import ConsultBody
from es.services import get_customer_advisor_schema, run_consultation
from pos import get_product, list_products

router = APIRouter(prefix="/api/store", tags=["Storefront"])


@router.post("/auth/register", status_code=201)
async def create_customer_profile(
    payload: CustomerRegisterInput,
    credentials: HTTPAuthorizationCredentials | None = Depends(customer_bearer),
):
    return await register_customer(payload, credentials)


@router.get("/profile")
async def read_customer_profile(
    credentials: HTTPAuthorizationCredentials | None = Depends(customer_bearer),
):
    return await get_customer_profile(credentials)


@router.patch("/profile")
async def edit_customer_profile(
    payload: CustomerProfileUpdate,
    credentials: HTTPAuthorizationCredentials | None = Depends(customer_bearer),
):
    return await update_customer_profile(payload, credentials)


@router.get("/products")
async def read_store_products():
    return await list_products()


@router.get("/products/{product_id}")
async def read_store_product(product_id: str):
    return await get_product(product_id)


@router.get("/stores")
async def read_store_locations():
    return await list_marketplace_stores()


@router.get("/cart")
async def read_customer_cart(
    credentials: HTTPAuthorizationCredentials | None = Depends(customer_bearer),
):
    return await get_cart(credentials)


@router.post("/cart/items")
async def add_customer_cart_item(
    payload: CartItemInput,
    credentials: HTTPAuthorizationCredentials | None = Depends(customer_bearer),
):
    return await add_cart_item(payload, credentials)


@router.patch("/cart/items/{cart_item_id}")
async def edit_customer_cart_item(
    cart_item_id: str,
    payload: CartItemInput,
    credentials: HTTPAuthorizationCredentials | None = Depends(customer_bearer),
):
    return await update_cart_item(cart_item_id, payload, credentials)


@router.delete("/cart/items/{cart_item_id}")
async def remove_customer_cart_item(
    cart_item_id: str,
    credentials: HTTPAuthorizationCredentials | None = Depends(customer_bearer),
):
    return await delete_cart_item(cart_item_id, credentials)


@router.delete("/cart")
async def empty_customer_cart(
    credentials: HTTPAuthorizationCredentials | None = Depends(customer_bearer),
):
    return await clear_cart(credentials)


@router.get("/addresses")
async def read_customer_addresses(
    credentials: HTTPAuthorizationCredentials | None = Depends(customer_bearer),
):
    return await list_addresses(credentials)


@router.post("/addresses", status_code=201)
async def add_customer_address(
    payload: AddressInput,
    credentials: HTTPAuthorizationCredentials | None = Depends(customer_bearer),
):
    return await create_address(payload, credentials)


@router.patch("/addresses/{address_id}")
async def edit_customer_address(
    address_id: str,
    payload: AddressUpdate,
    credentials: HTTPAuthorizationCredentials | None = Depends(customer_bearer),
):
    return await update_address(address_id, payload, credentials)


@router.delete("/addresses/{address_id}")
async def remove_customer_address(
    address_id: str,
    credentials: HTTPAuthorizationCredentials | None = Depends(customer_bearer),
):
    return await delete_address(address_id, credentials)


@router.get("/orders")
async def read_customer_orders(
    credentials: HTTPAuthorizationCredentials | None = Depends(customer_bearer),
):
    return await list_customer_orders(credentials)


@router.post("/orders", status_code=201)
async def create_store_order(
    payload: MarketplaceCheckoutInput,
    credentials: HTTPAuthorizationCredentials | None = Depends(customer_bearer),
):
    return await create_marketplace_transaction(payload, credentials)


@router.get("/orders/{transaction_id}")
async def read_customer_order(
    transaction_id: str,
    credentials: HTTPAuthorizationCredentials | None = Depends(customer_bearer),
):
    return await get_customer_order(transaction_id, credentials)


@router.post("/orders/{transaction_id}/confirm-payment")
async def confirm_customer_payment(
    transaction_id: str,
    credentials: HTTPAuthorizationCredentials | None = Depends(customer_bearer),
):
    return await confirm_marketplace_payment(transaction_id, credentials)


@router.get("/advisor")
async def read_store_watch_advisor():
    try:
        async with httpx.AsyncClient(timeout=45) as client:
            return await get_customer_advisor_schema(client)
    except HTTPException:
        raise
    except RuntimeError as error:
        raise HTTPException(status_code=502, detail=f"Gagal mengakses Watch Advisor: {error}") from error


@router.post("/advisor")
async def consult_store_watch_advisor(
    payload: ConsultBody,
    credentials: HTTPAuthorizationCredentials | None = Depends(customer_bearer),
):
    customer_profile = None
    if credentials and credentials.credentials:
        try:
            customer_profile = await get_customer_profile(credentials)
        except HTTPException:
            customer_profile = None
    try:
        async with httpx.AsyncClient(timeout=45) as client:
            return await run_consultation(
                client,
                "CUST_WATCH_ADVISOR",
                payload,
                internal_user=None,
                customer_profile=customer_profile,
            )
    except HTTPException:
        raise
    except RuntimeError as error:
        raise HTTPException(status_code=502, detail=f"Gagal menjalankan Watch Advisor: {error}") from error
