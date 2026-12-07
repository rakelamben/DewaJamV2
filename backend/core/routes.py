from fastapi import APIRouter, Depends

from collaboration import list_personnel
from core.admin_console import (
    AdminUserCreateInput,
    AdminUserUpdateInput,
    create_internal_account,
    get_rbac_matrix,
    get_system_overview,
    list_internal_accounts,
    sync_rbac_catalog_to_db,
    update_internal_account,
)
from core.auth import InternalUser, get_current_internal_user, require_capability

router = APIRouter(prefix="/api/core", tags=["Core"])


@router.get("/auth/me", response_model=InternalUser)
async def read_current_user(
    current_user: InternalUser = Depends(get_current_internal_user),
):
    return current_user


@router.get("/personnel")
async def read_internal_personnel(
    search: str | None = None,
    role: str | None = None,
    _: InternalUser = Depends(require_capability("core.personnel.view")),
):
    return await list_personnel(search=search, role=role)


@router.get("/admin/overview")
async def read_admin_system_overview(
    _: InternalUser = Depends(require_capability("core.system.manage")),
):
    return await get_system_overview()


@router.get("/admin/rbac")
async def read_admin_rbac_matrix(
    _: InternalUser = Depends(require_capability("core.system.manage")),
):
    return await get_rbac_matrix()


@router.post("/admin/rbac/sync")
async def sync_admin_rbac_catalog(
    current_user: InternalUser = Depends(require_capability("core.system.manage")),
):
    return await sync_rbac_catalog_to_db(current_user)


@router.get("/admin/users")
async def read_admin_users(
    _: InternalUser = Depends(require_capability("core.users.manage")),
):
    return await list_internal_accounts()


@router.post("/admin/users", status_code=201)
async def add_admin_user(
    payload: AdminUserCreateInput,
    current_user: InternalUser = Depends(require_capability("core.users.manage")),
):
    return await create_internal_account(payload, current_user)


@router.patch("/admin/users/{personnel_id}")
async def patch_admin_user(
    personnel_id: str,
    payload: AdminUserUpdateInput,
    current_user: InternalUser = Depends(require_capability("core.users.manage")),
):
    return await update_internal_account(personnel_id, payload, current_user)
