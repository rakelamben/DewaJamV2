from datetime import datetime, timezone
from typing import Any, Literal
from uuid import uuid4

import httpx
from fastapi import HTTPException
from pydantic import BaseModel, Field

from core.auth import InternalUser
from core.config import (
    SCHEMA_CORE,
    SCHEMA_EIS,
    SCHEMA_ISS,
    SCHEMA_KMS,
    SCHEMA_MIS,
    SCHEMA_OAS,
    SCHEMA_TPS,
    SUPABASE_SECRET_KEY,
    SUPABASE_URL,
)
from core.db import db_request, db_upsert
from core.permissions import ALLOWED_INTERNAL_ROLES, CAPABILITY_CATALOG, ROLE_CAPABILITIES
from oas import record_activity

RoleType = Literal["admin", "executive", "manager", "staf_operasional", "staf_gudang"]

SUBTYPE_TABLES: dict[str, tuple[str, str, str | None]] = {
    "admin": ("admins", "admin", None),
    "executive": ("executives", "executive", None),
    "manager": ("managers", "manager", None),
    "staf_operasional": ("staff", "staff", "staf_operasional"),
    "staf_gudang": ("staff", "staff", "staf_gudang"),
}


class AdminUserCreateInput(BaseModel):
    nama: str = Field(min_length=2, max_length=120)
    username: str = Field(min_length=3, max_length=60)
    email: str = Field(min_length=5, max_length=160)
    password: str = Field(min_length=8, max_length=128)
    role: RoleType


class AdminUserUpdateInput(BaseModel):
    nama: str | None = Field(default=None, min_length=2, max_length=120)
    username: str | None = Field(default=None, min_length=3, max_length=60)
    role: RoleType | None = None
    is_active: bool | None = None
    password: str | None = Field(default=None, min_length=8, max_length=128)


def role_target_config(role: str) -> tuple[str, str, str | None]:
    cfg = SUBTYPE_TABLES.get(role)
    if not cfg:
        raise HTTPException(status_code=422, detail=f"Role '{role}' tidak valid.")
    return cfg


def validate_account_update_guard(
    *,
    actor_entity_id: str,
    target_personnel_id: str,
    new_role: str | None,
    is_active: bool | None,
) -> None:
    if actor_entity_id == target_personnel_id:
        if is_active is False:
            raise HTTPException(
                status_code=400,
                detail="Administrator tidak dapat menonaktifkan akunnya sendiri.",
            )
        if new_role is not None and new_role != "admin":
            raise HTTPException(
                status_code=400,
                detail="Administrator tidak dapat menurunkan role akunnya sendiri.",
            )


def _auth_admin_headers() -> dict[str, str]:
    if not SUPABASE_URL or not SUPABASE_SECRET_KEY:
        raise HTTPException(status_code=503, detail="Konfigurasi Supabase belum lengkap.")
    return {
        "apikey": SUPABASE_SECRET_KEY,
        "Authorization": f"Bearer {SUPABASE_SECRET_KEY}",
        "Content-Type": "application/json",
    }


def _is_banned(banned_until: Any) -> bool:
    if not banned_until:
        return False
    try:
        dt = datetime.fromisoformat(str(banned_until).replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt > datetime.now(timezone.utc)
    except ValueError:
        return False


async def _list_auth_users(client: httpx.AsyncClient) -> dict[str, dict[str, Any]]:
    resp = await client.get(
        f"{SUPABASE_URL}/auth/v1/admin/users",
        headers=_auth_admin_headers(),
        params={"page": "1", "per_page": "500"},
    )
    if resp.status_code >= 400:
        return {}
    payload = resp.json()
    users = payload.get("users", []) if isinstance(payload, dict) else []
    return {str(u["id"]): u for u in users if u.get("id")}


async def _find_existing_subtype(
    client: httpx.AsyncClient, personnel_id: str
) -> tuple[str, dict[str, Any]] | None:
    for table in ("admins", "executives", "managers", "staff"):
        rows = await db_request(
            client,
            "GET",
            table,
            schema=SCHEMA_CORE,
            params={"personnel_id": f"eq.{personnel_id}", "select": "*"},
        )
        if rows:
            return table, rows[0]
    return None


async def list_internal_accounts() -> list[dict[str, Any]]:
    async with httpx.AsyncClient(timeout=15) as client:
        personnel_rows = await db_request(
            client,
            "GET",
            "personnel",
            schema=SCHEMA_CORE,
            params={"select": "personnel_id,personnel_type,created_at", "order": "created_at.desc"},
        )
        admins = await db_request(client, "GET", "admins", schema=SCHEMA_CORE, params={"select": "personnel_id,nama,username"})
        executives = await db_request(client, "GET", "executives", schema=SCHEMA_CORE, params={"select": "personnel_id,nama,username"})
        managers = await db_request(client, "GET", "managers", schema=SCHEMA_CORE, params={"select": "personnel_id,nama,username"})
        staff = await db_request(client, "GET", "staff", schema=SCHEMA_CORE, params={"select": "personnel_id,nama,username,role"})
        profiles = await db_request(
            client,
            "GET",
            "user_profiles",
            schema=SCHEMA_CORE,
            params={"entity_type": "eq.personnel", "select": "auth_user_id,entity_id"},
        )
        auth_users = await _list_auth_users(client)

    detail_by_pid: dict[str, dict[str, Any]] = {}
    for row in admins:
        detail_by_pid[str(row["personnel_id"])] = {**row, "effective_role": "admin"}
    for row in executives:
        detail_by_pid[str(row["personnel_id"])] = {**row, "effective_role": "executive"}
    for row in managers:
        detail_by_pid[str(row["personnel_id"])] = {**row, "effective_role": "manager"}
    for row in staff:
        detail_by_pid[str(row["personnel_id"])] = {**row, "effective_role": str(row.get("role") or "staf_operasional")}

    auth_id_by_pid = {str(p["entity_id"]): str(p["auth_user_id"]) for p in profiles}

    accounts: list[dict[str, Any]] = []
    for person in personnel_rows:
        pid = str(person["personnel_id"])
        detail = detail_by_pid.get(pid)
        if not detail or not detail.get("nama"):
            continue
        auth_id = auth_id_by_pid.get(pid)
        auth_info = auth_users.get(auth_id) if auth_id else None
        banned = _is_banned(auth_info.get("banned_until")) if auth_info else False
        accounts.append(
            {
                "personnel_id": pid,
                "personnel_type": person.get("personnel_type"),
                "role": detail.get("effective_role"),
                "nama": detail.get("nama"),
                "username": detail.get("username"),
                "auth_user_id": auth_id,
                "email": auth_info.get("email") if auth_info else None,
                "has_auth": bool(auth_id and auth_info),
                "is_active": bool(auth_id and auth_info and not banned),
                "last_sign_in_at": auth_info.get("last_sign_in_at") if auth_info else None,
                "created_at": person.get("created_at"),
            }
        )
    return accounts


async def create_internal_account(
    payload: AdminUserCreateInput, actor: InternalUser
) -> dict[str, Any]:
    email = payload.email.strip().lower()
    username = payload.username.strip()
    nama = payload.nama.strip()
    subtype_table, personnel_type, staff_role = role_target_config(payload.role)

    async with httpx.AsyncClient(timeout=20) as client:
        for tbl in ("admins", "executives", "managers", "staff"):
            dup = await db_request(
                client,
                "GET",
                tbl,
                schema=SCHEMA_CORE,
                params={"username": f"eq.{username}", "select": "personnel_id"},
            )
            if dup:
                raise HTTPException(status_code=409, detail=f"Username '{username}' sudah digunakan.")

        auth_resp = await client.post(
            f"{SUPABASE_URL}/auth/v1/admin/users",
            headers=_auth_admin_headers(),
            json={
                "email": email,
                "password": payload.password,
                "email_confirm": True,
                "app_metadata": {"role": payload.role},
                "user_metadata": {"nama": nama, "username": username},
            },
        )
        if auth_resp.status_code >= 400:
            detail = auth_resp.json().get("msg") or auth_resp.json().get("message") or auth_resp.text
            raise HTTPException(status_code=400, detail=f"Gagal membuat user Auth: {detail}")

        auth_user = auth_resp.json()
        auth_user_id = str(auth_user["id"])
        personnel_id = str(uuid4())

        try:
            await db_request(
                client,
                "POST",
                "personnel",
                schema=SCHEMA_CORE,
                body={"personnel_id": personnel_id, "personnel_type": personnel_type},
                prefer="return=minimal",
            )
            subtype_body: dict[str, Any] = {
                "personnel_id": personnel_id,
                "nama": nama,
                "username": username,
                "password_hash": "supabase_auth_managed",
            }
            if staff_role:
                subtype_body["role"] = staff_role
            await db_request(
                client,
                "POST",
                subtype_table,
                schema=SCHEMA_CORE,
                body=subtype_body,
                prefer="return=minimal",
            )
            await db_request(
                client,
                "POST",
                "user_profiles",
                schema=SCHEMA_CORE,
                body={
                    "auth_user_id": auth_user_id,
                    "entity_type": "personnel",
                    "entity_id": personnel_id,
                },
                prefer="return=minimal",
            )
        except Exception as exc:
            await client.delete(
                f"{SUPABASE_URL}/auth/v1/admin/users/{auth_user_id}",
                headers=_auth_admin_headers(),
            )
            raise HTTPException(status_code=500, detail=f"Gagal menyimpan profil personel: {exc}") from exc

    await record_activity(
        actor,
        action="create",
        resource_type="internal_user",
        resource_id=personnel_id,
        module="core",
        status="success",
        description=f"Membuat akun internal {nama} ({email}) dengan role {payload.role}.",
        metadata={"role": payload.role, "username": username},
    )
    return {
        "personnel_id": personnel_id,
        "auth_user_id": auth_user_id,
        "email": email,
        "nama": nama,
        "username": username,
        "role": payload.role,
        "is_active": True,
    }


async def update_internal_account(
    personnel_id: str, payload: AdminUserUpdateInput, actor: InternalUser
) -> dict[str, Any]:
    validate_account_update_guard(
        actor_entity_id=actor.entity_id,
        target_personnel_id=personnel_id,
        new_role=payload.role,
        is_active=payload.is_active,
    )

    async with httpx.AsyncClient(timeout=20) as client:
        existing = await _find_existing_subtype(client, personnel_id)
        if not existing:
            raise HTTPException(status_code=404, detail="Akun personel tidak ditemukan.")
        old_table, old_row = existing

        profiles = await db_request(
            client,
            "GET",
            "user_profiles",
            schema=SCHEMA_CORE,
            params={"entity_type": "eq.personnel", "entity_id": f"eq.{personnel_id}", "select": "auth_user_id"},
        )
        auth_user_id = str(profiles[0]["auth_user_id"]) if profiles else None

        next_nama = payload.nama.strip() if payload.nama else str(old_row["nama"])
        next_username = payload.username.strip() if payload.username else str(old_row["username"])
        old_role = (
            str(old_row.get("role"))
            if old_table == "staff"
            else {"admins": "admin", "executives": "executive", "managers": "manager"}[old_table]
        )
        next_role = payload.role or old_role
        next_table, next_personnel_type, next_staff_role = role_target_config(next_role)

        if next_table == old_table:
            patch_body: dict[str, Any] = {"nama": next_nama, "username": next_username}
            if next_staff_role:
                patch_body["role"] = next_staff_role
            await db_request(
                client,
                "PATCH",
                old_table,
                schema=SCHEMA_CORE,
                params={"personnel_id": f"eq.{personnel_id}"},
                body=patch_body,
                prefer="return=minimal",
            )
        else:
            await db_request(
                client,
                "DELETE",
                old_table,
                schema=SCHEMA_CORE,
                params={"personnel_id": f"eq.{personnel_id}"},
                prefer="return=minimal",
            )
            await db_request(
                client,
                "PATCH",
                "personnel",
                schema=SCHEMA_CORE,
                params={"personnel_id": f"eq.{personnel_id}"},
                body={"personnel_type": next_personnel_type},
                prefer="return=minimal",
            )
            new_row: dict[str, Any] = {
                "personnel_id": personnel_id,
                "nama": next_nama,
                "username": next_username,
                "password_hash": old_row.get("password_hash") or "supabase_auth_managed",
            }
            if next_staff_role:
                new_row["role"] = next_staff_role
            await db_request(
                client,
                "POST",
                next_table,
                schema=SCHEMA_CORE,
                body=new_row,
                prefer="return=minimal",
            )

        if auth_user_id:
            auth_patch: dict[str, Any] = {"app_metadata": {"role": next_role}}
            if payload.password:
                auth_patch["password"] = payload.password
            if payload.is_active is not None:
                auth_patch["ban_duration"] = "none" if payload.is_active else "876000h"
            resp = await client.put(
                f"{SUPABASE_URL}/auth/v1/admin/users/{auth_user_id}",
                headers=_auth_admin_headers(),
                json=auth_patch,
            )
            if resp.status_code >= 400:
                raise HTTPException(status_code=502, detail="Gagal memperbarui akun di Supabase Auth.")

    await record_activity(
        actor,
        action="update",
        resource_type="internal_user",
        resource_id=personnel_id,
        module="core",
        status="success",
        description=f"Memperbarui akun internal {next_nama} (role: {next_role}).",
        metadata={
            "old_role": old_role,
            "new_role": next_role,
            "is_active": payload.is_active,
            "password_reset": bool(payload.password),
        },
    )
    return {"personnel_id": personnel_id, "nama": next_nama, "username": next_username, "role": next_role}


async def get_rbac_matrix() -> dict[str, Any]:
    modules: dict[str, list[dict[str, str]]] = {}
    for code, name, description, module in CAPABILITY_CATALOG:
        modules.setdefault(module, []).append(
            {"code": code, "name": name, "description": description, "module": module}
        )
    roles = {role: sorted(ROLE_CAPABILITIES.get(role, set())) for role in sorted(ALLOWED_INTERNAL_ROLES)}
    return {
        "roles": roles,
        "modules": modules,
        "total_capabilities": len(CAPABILITY_CATALOG),
    }


async def sync_rbac_catalog_to_db(actor: InternalUser) -> dict[str, Any]:
    cap_rows = [
        {"code": code, "name": name, "description": description, "module": module}
        for code, name, description, module in CAPABILITY_CATALOG
    ]
    async with httpx.AsyncClient(timeout=20) as client:
        await db_upsert(
            client,
            "internal_capabilities",
            cap_rows,
            on_conflict="code",
            schema=SCHEMA_CORE,
        )
        db_caps = await db_request(
            client,
            "GET",
            "internal_capabilities",
            schema=SCHEMA_CORE,
            params={"select": "capability_id,code", "limit": "500"},
        )
        id_by_code = {str(r["code"]): str(r["capability_id"]) for r in db_caps}

        role_cap_rows: list[dict[str, str]] = []
        for role in sorted(ALLOWED_INTERNAL_ROLES):
            for code in sorted(ROLE_CAPABILITIES.get(role, set())):
                cid = id_by_code.get(code)
                if cid:
                    role_cap_rows.append({"role": role, "capability_id": cid})

        if role_cap_rows:
            await db_upsert(
                client,
                "role_capabilities",
                role_cap_rows,
                on_conflict="role,capability_id",
                schema=SCHEMA_CORE,
            )

    await record_activity(
        actor,
        action="update",
        resource_type="rbac_catalog",
        resource_id=None,
        module="core",
        status="success",
        description=f"Menyinkronkan {len(cap_rows)} capability dan {len(role_cap_rows)} pemetaan role ke database.",
    )
    return {
        "capabilities_synced": len(cap_rows),
        "role_mappings_synced": len(role_cap_rows),
    }


async def get_system_overview() -> dict[str, Any]:
    accounts = await list_internal_accounts()
    role_counts: dict[str, int] = {}
    active_count = 0
    disabled_count = 0
    for acc in accounts:
        r = str(acc.get("role") or "unknown")
        role_counts[r] = role_counts.get(r, 0) + 1
        if acc.get("is_active"):
            active_count += 1
        else:
            disabled_count += 1

    async with httpx.AsyncClient(timeout=15) as client:
        mis_latest = await db_request(
            client,
            "GET",
            "mis_daily_sales_summary",
            schema=SCHEMA_MIS,
            params={"select": "summary_date,generated_at", "order": "summary_date.desc", "limit": "1"},
        )
        etl_latest = await db_request(
            client,
            "GET",
            "etl_runs",
            schema=SCHEMA_EIS,
            params={"select": "run_id,status,date_from,date_to,finished_at", "order": "started_at.desc", "limit": "1"},
        )
        pending_wf = await db_request(
            client,
            "GET",
            "workflow_requests",
            schema=SCHEMA_OAS,
            params={
                "current_status": "eq.pending",
                "tipe_request": "neq.branch_replenishment",
                "select": "request_id",
            },
        )
        failed_wf = await db_request(
            client,
            "GET",
            "workflow_requests",
            schema=SCHEMA_OAS,
            params={"current_status": "eq.failed", "select": "request_id"},
        )
        recent_logs = await db_request(
            client,
            "GET",
            "activity_logs",
            schema=SCHEMA_OAS,
            params={"select": "*", "order": "created_at.desc", "limit": "10"},
        )
        # Schema probes
        probes = [
            ("core_toko_jam", "Core & IAM", "personnel", SCHEMA_CORE),
            ("tps_toko_jam", "TPS Transaksi", "products", SCHEMA_TPS),
            ("oas_toko_jam", "OAS Kolaborasi", "activity_logs", SCHEMA_OAS),
            ("kms_toko_jam", "KMS Pengetahuan", "knowledge_articles", SCHEMA_KMS),
            ("mis_toko_jam", "MIS Pelaporan", "mis_daily_sales_summary", SCHEMA_MIS),
            ("iss_toko_jam", "ISS DSS & Pakar", "iss_dss_scenarios", SCHEMA_ISS),
            ("eis_toko_jam", "EIS Data Mart", "kpi_definitions", SCHEMA_EIS),
        ]
        schemas: list[dict[str, Any]] = []
        for schema_name, label, table_name, schema_const in probes:
            try:
                await db_request(
                    client,
                    "GET",
                    table_name,
                    schema=schema_const,
                    params={"select": "*", "limit": "1"},
                )
                schemas.append({"schema": schema_name, "label": label, "healthy": True})
            except Exception:
                schemas.append({"schema": schema_name, "label": label, "healthy": False})

    return {
        "accounts": {
            "total": len(accounts),
            "active": active_count,
            "disabled": disabled_count,
            "by_role": role_counts,
        },
        "pipelines": {
            "mis_latest": mis_latest[0] if mis_latest else None,
            "eis_latest_etl": etl_latest[0] if etl_latest else None,
        },
        "workflows": {
            "pending_count": len(pending_wf),
            "failed_count": len(failed_wf),
        },
        "schemas": schemas,
        "recent_logs": recent_logs,
    }
