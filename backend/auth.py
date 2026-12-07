"""Compatibility shim re-exporting authentication & RBAC from core.auth / core.permissions."""

from core.auth import (
    InternalUser,
    bearer_scheme,
    get_current_internal_user,
    has_capability,
    require_capability,
)
from core.permissions import (
    ALLOWED_INTERNAL_ROLES,
    CAPABILITY_CATALOG,
    ROLE_CAPABILITIES,
    get_role_capabilities,
)

__all__ = [
    "ALLOWED_INTERNAL_ROLES",
    "CAPABILITY_CATALOG",
    "InternalUser",
    "ROLE_CAPABILITIES",
    "bearer_scheme",
    "get_current_internal_user",
    "get_role_capabilities",
    "has_capability",
    "require_capability",
]
