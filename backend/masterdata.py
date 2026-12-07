from datetime import date, datetime, timezone
from uuid import uuid4

import httpx
from fastapi import HTTPException
from pydantic import BaseModel, Field, HttpUrl

from auth import InternalUser
from oas import record_activity
from pos import _request


class ProductInput(BaseModel):
    nama_barang: str = Field(min_length=1, max_length=255)
    kategori: str = Field(min_length=1, max_length=100)
    harga: float = Field(ge=0)
    stok: int = Field(ge=0)
    minimum_stok: int = Field(default=5, ge=0)
    reorder_point: int = Field(default=10, ge=0)
    deskripsi: str | None = None
    gambar_url: HttpUrl | None = None
    brand: str | None = Field(default=None, max_length=100)
    tags: list[str] = Field(default_factory=list)


class ProductCostInput(BaseModel):
    harga_beli: float = Field(ge=0)
    catatan: str | None = Field(default=None, max_length=500)


class StoreInput(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    address: str = Field(min_length=1)
    google_maps_url: HttpUrl | None = None
    opening_hours: str | None = Field(default=None, max_length=255)
    is_active: bool = True


class SupplierUpdateInput(BaseModel):
    nama: str | None = Field(default=None, min_length=1, max_length=255)
    kontak: str | None = Field(default=None, max_length=255)
    alamat: str | None = None
    is_active: bool | None = None


async def list_master_products():
    async with httpx.AsyncClient(timeout=15) as client:
        products = await _request(
            client,
            "GET",
            "products",
            params={"select": "*", "order": "nama_barang.asc"},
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
    for row in costs:
        pid = str(row.get("product_id"))
        if pid not in active_cost:
            active_cost[pid] = float(row.get("harga_beli") or 0)
    return [
        {**prod, "hpp_aktif": active_cost.get(str(prod.get("product_id")))}
        for prod in products
    ]


async def create_master_product(payload: ProductInput):
    async with httpx.AsyncClient(timeout=10) as client:
        rows = await _request(
            client,
            "POST",
            "products",
            body={"product_id": str(uuid4()), **payload.model_dump(mode="json")},
            prefer="return=representation",
        )
        prod = rows[0] if rows else payload.model_dump(mode="json")
        return {**prod, "hpp_aktif": None}


async def update_master_product(product_id: str, payload: ProductInput):
    async with httpx.AsyncClient(timeout=10) as client:
        rows = await _request(
            client,
            "PATCH",
            "products",
            params={"product_id": f"eq.{product_id}"},
            body=payload.model_dump(mode="json"),
            prefer="return=representation",
        )
        if not rows:
            raise HTTPException(status_code=404, detail="Produk tidak ditemukan.")
        costs = await _request(
            client,
            "GET",
            "mis_product_costs",
            params={
                "product_id": f"eq.{product_id}",
                "select": "harga_beli",
                "order": "berlaku_dari.desc",
                "limit": "1",
            },
        )
        hpp_aktif = float(costs[0]["harga_beli"]) if costs else None
        return {**rows[0], "hpp_aktif": hpp_aktif}


async def delete_master_product(product_id: str):
    async with httpx.AsyncClient(timeout=10) as client:
        rows = await _request(
            client,
            "DELETE",
            "products",
            params={"product_id": f"eq.{product_id}"},
            prefer="return=representation",
        )
        if not rows:
            raise HTTPException(status_code=404, detail="Produk tidak ditemukan.")
        return {"deleted": True}


async def set_product_cost(
    product_id: str, payload: ProductCostInput, user: InternalUser
):
    async with httpx.AsyncClient(timeout=15) as client:
        prods = await _request(
            client,
            "GET",
            "products",
            params={"product_id": f"eq.{product_id}", "select": "product_id,nama_barang"},
        )
        if not prods:
            raise HTTPException(status_code=404, detail="Produk tidak ditemukan.")
        prod_name = str(prods[0].get("nama_barang") or "Produk")
        cost_id = str(uuid4())
        body = {
            "cost_id": cost_id,
            "product_id": product_id,
            "harga_beli": payload.harga_beli,
            "berlaku_dari": date.today().isoformat(),
            "berlaku_sampai": None,
            "catatan": payload.catatan.strip()
            if payload.catatan and payload.catatan.strip()
            else "Penetapan HPP manual dari Master Produk",
            "created_by": user.entity_id if user.entity_type == "personnel" else None,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        rows = await _request(
            client,
            "POST",
            "mis_product_costs",
            body=body,
            prefer="return=representation",
        )
    await record_activity(
        user,
        action="update",
        resource_type="mis_product_costs",
        resource_id=cost_id,
        module="tps",
        status="success",
        description=f"Menetapkan HPP {prod_name} sebesar Rp {int(payload.harga_beli):,}.",
        metadata={"product_id": product_id, "harga_beli": payload.harga_beli},
    )
    return rows[0] if rows else body


async def list_master_stores():
    async with httpx.AsyncClient(timeout=10) as client:
        return await _request(
            client, "GET", "stores", params={"select": "*", "order": "name.asc"}
        )


async def create_master_store(payload: StoreInput):
    async with httpx.AsyncClient(timeout=10) as client:
        rows = await _request(
            client,
            "POST",
            "stores",
            body={"store_id": str(uuid4()), **payload.model_dump(mode="json")},
            prefer="return=representation",
        )
        return rows[0] if rows else payload.model_dump(mode="json")


async def update_master_store(store_id: str, payload: StoreInput):
    async with httpx.AsyncClient(timeout=10) as client:
        rows = await _request(
            client,
            "PATCH",
            "stores",
            params={"store_id": f"eq.{store_id}"},
            body=payload.model_dump(mode="json"),
            prefer="return=representation",
        )
        if not rows:
            raise HTTPException(status_code=404, detail="Store tidak ditemukan.")
        return rows[0]


async def delete_master_store(store_id: str):
    async with httpx.AsyncClient(timeout=10) as client:
        rows = await _request(
            client,
            "DELETE",
            "stores",
            params={"store_id": f"eq.{store_id}"},
            prefer="return=representation",
        )
        if not rows:
            raise HTTPException(status_code=404, detail="Store tidak ditemukan.")
        return {"deleted": True}


async def update_master_supplier(
    supplier_id: str, payload: SupplierUpdateInput, user: InternalUser
):
    patch = payload.model_dump(exclude_none=True)
    if not patch:
        raise HTTPException(status_code=422, detail="Tidak ada perubahan yang dikirim.")
    patch["updated_at"] = datetime.now(timezone.utc).isoformat()
    async with httpx.AsyncClient(timeout=15) as client:
        rows = await _request(
            client,
            "PATCH",
            "suppliers",
            params={"supplier_id": f"eq.{supplier_id}"},
            body=patch,
            prefer="return=representation",
        )
        if not rows:
            raise HTTPException(status_code=404, detail="Supplier tidak ditemukan.")
        result = rows[0]
    await record_activity(
        user,
        action="update",
        resource_type="suppliers",
        resource_id=supplier_id,
        module="tps",
        status="success",
        description=f"Memperbarui supplier {result.get('nama', supplier_id)}.",
        metadata=patch,
    )
    return result
