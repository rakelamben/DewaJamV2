from fastapi import APIRouter, Depends

from collaboration import list_personnel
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
