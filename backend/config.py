"""Compatibility shim re-exporting settings from core.config."""

from core.config import (
    FRONTEND_ORIGIN,
    SCHEMA_CORE,
    SCHEMA_EIS,
    SCHEMA_ISS,
    SCHEMA_KMS,
    SCHEMA_MIS,
    SCHEMA_OAS,
    SCHEMA_TPS,
    SUPABASE_DB_SCHEMA,
    SUPABASE_PUBLISHABLE_KEY,
    SUPABASE_SECRET_KEY,
    SUPABASE_URL,
)

__all__ = [
    "FRONTEND_ORIGIN",
    "SCHEMA_CORE",
    "SCHEMA_EIS",
    "SCHEMA_ISS",
    "SCHEMA_KMS",
    "SCHEMA_MIS",
    "SCHEMA_OAS",
    "SCHEMA_TPS",
    "SUPABASE_DB_SCHEMA",
    "SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_SECRET_KEY",
    "SUPABASE_URL",
]
