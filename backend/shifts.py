from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import uuid4

import httpx
from fastapi import HTTPException
from pydantic import BaseModel

from auth import InternalUser, has_capability
from collaboration import list_personnel
from oas import _request, create_internal_notification, record_activity

VALID_ATTENDANCE_STATUSES = {"terjadwal", "hadir", "izin", "alpha"}
WIB = timezone(timedelta(hours=7))


class ShiftCreateInput(BaseModel):
    personnel_id: str
    tanggal: str
    jam_mulai: str
    jam_selesai: str
    status_kehadiran: str = "terjadwal"


class ShiftUpdateInput(BaseModel):
    tanggal: str | None = None
    jam_mulai: str | None = None
    jam_selesai: str | None = None
    status_kehadiran: str | None = None


def _normalize_time(value: str) -> str:
    raw = value.strip()
    if len(raw) == 5:
        return f"{raw}:00"
    return raw


async def _check_overlap(
    client: httpx.AsyncClient,
    personnel_id: str,
    tanggal: str,
    start_t: str,
    end_t: str,
    exclude_shift_id: str | None = None,
) -> None:
    existing = await _request(
        client,
        "GET",
        "shifts",
        params={
            "personnel_id": f"eq.{personnel_id}",
            "tanggal": f"eq.{tanggal}",
            "select": "shift_id,jam_mulai,jam_selesai",
        },
    )
    for row in existing:
        if exclude_shift_id and str(row.get("shift_id")) == exclude_shift_id:
            continue
        ex_start = str(row.get("jam_mulai") or "")
        ex_end = str(row.get("jam_selesai") or "")
        if start_t < ex_end and end_t > ex_start:
            raise HTTPException(
                status_code=409,
                detail=f"Jadwal bentrok dengan shift lain pada {tanggal} ({ex_start[:5]}–{ex_end[:5]}).",
            )


async def list_shifts(
    user: InternalUser,
    date_from: str | None = None,
    date_to: str | None = None,
    personnel_id: str | None = None,
    status: str | None = None,
) -> list[dict[str, Any]]:
    params: dict[str, str] = {
        "select": "*",
        "order": "tanggal.desc,jam_mulai.asc",
        "limit": "250",
    }
    if not has_capability(user, "oas.shifts.manage"):
        params["personnel_id"] = f"eq.{user.entity_id}"
    elif personnel_id:
        params["personnel_id"] = f"eq.{personnel_id}"

    if date_from and date_to:
        params["and"] = f"(tanggal.gte.{date_from},tanggal.lte.{date_to})"
    elif date_from:
        params["tanggal"] = f"gte.{date_from}"
    elif date_to:
        params["tanggal"] = f"lte.{date_to}"

    if status:
        params["status_kehadiran"] = f"eq.{status}"

    async with httpx.AsyncClient(timeout=15) as client:
        rows = await _request(client, "GET", "shifts", params=params)
    directory = await list_personnel()
    by_id = {str(p["personnel_id"]): p for p in directory}
    result: list[dict[str, Any]] = []
    for row in rows:
        person = by_id.get(str(row.get("personnel_id")))
        result.append(
            {
                **row,
                "personnel_name": person.get("nama") if person else "Staf",
                "personnel_role": (person.get("role") or person.get("personnel_type"))
                if person
                else None,
            }
        )
    return result


async def create_shift(payload: ShiftCreateInput, user: InternalUser) -> dict[str, Any]:
    status_val = payload.status_kehadiran.strip().lower()
    if status_val not in VALID_ATTENDANCE_STATUSES:
        raise HTTPException(status_code=422, detail="Status kehadiran tidak valid.")
    start_t = _normalize_time(payload.jam_mulai)
    end_t = _normalize_time(payload.jam_selesai)
    if end_t <= start_t:
        raise HTTPException(
            status_code=422, detail="Jam selesai harus lebih besar dari jam mulai."
        )

    tanggal = payload.tanggal[:10]
    shift_id = str(uuid4())
    body = {
        "shift_id": shift_id,
        "personnel_id": payload.personnel_id,
        "tanggal": tanggal,
        "jam_mulai": start_t,
        "jam_selesai": end_t,
        "status_kehadiran": status_val,
        "created_by": user.entity_id if user.entity_type == "personnel" else None,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    target_auth_id: str | None = None
    async with httpx.AsyncClient(timeout=15) as client:
        await _check_overlap(client, payload.personnel_id, tanggal, start_t, end_t)
        rows = await _request(
            client, "POST", "shifts", body=body, prefer="return=representation"
        )
        profiles = await _request(
            client,
            "GET",
            "user_profiles",
            params={"entity_id": f"eq.{payload.personnel_id}", "select": "auth_user_id", "limit": "1"},
        )
        if profiles:
            target_auth_id = str(profiles[0].get("auth_user_id") or "") or None

    await record_activity(
        user,
        action="create",
        resource_type="shift",
        resource_id=shift_id,
        module="oas",
        status="success",
        description=f"Menambahkan jadwal shift tanggal {tanggal} ({start_t[:5]}–{end_t[:5]}).",
        metadata={"personnel_id": payload.personnel_id, "tanggal": tanggal},
    )
    if target_auth_id:
        await create_internal_notification(
            "shift_assigned",
            title="Jadwal Shift Baru",
            message=f"Anda dijadwalkan shift pada {tanggal} pukul {start_t[:5]}–{end_t[:5]}.",
            severity="info",
            reference_table="shifts",
            reference_id=shift_id,
            target_user_id=target_auth_id,
        )
    return rows[0] if rows else body


async def update_shift(
    shift_id: str, payload: ShiftUpdateInput, user: InternalUser
) -> dict[str, Any]:
    async with httpx.AsyncClient(timeout=15) as client:
        existing = await _request(
            client, "GET", "shifts", params={"shift_id": f"eq.{shift_id}", "select": "*"}
        )
        if not existing:
            raise HTTPException(status_code=404, detail="Jadwal shift tidak ditemukan.")
        cur = existing[0]
        patch: dict[str, Any] = {}
        if payload.status_kehadiran is not None:
            st = payload.status_kehadiran.strip().lower()
            if st not in VALID_ATTENDANCE_STATUSES:
                raise HTTPException(status_code=422, detail="Status kehadiran tidak valid.")
            patch["status_kehadiran"] = st
        next_tanggal = payload.tanggal[:10] if payload.tanggal is not None else str(cur["tanggal"])
        if payload.tanggal is not None:
            patch["tanggal"] = next_tanggal
        start_t = (
            _normalize_time(payload.jam_mulai)
            if payload.jam_mulai is not None
            else str(cur["jam_mulai"])
        )
        end_t = (
            _normalize_time(payload.jam_selesai)
            if payload.jam_selesai is not None
            else str(cur["jam_selesai"])
        )
        if end_t <= start_t:
            raise HTTPException(
                status_code=422, detail="Jam selesai harus lebih besar dari jam mulai."
            )
        if payload.jam_mulai is not None:
            patch["jam_mulai"] = start_t
        if payload.jam_selesai is not None:
            patch["jam_selesai"] = end_t
        if not patch:
            return cur
        if payload.tanggal is not None or payload.jam_mulai is not None or payload.jam_selesai is not None:
            await _check_overlap(
                client,
                str(cur["personnel_id"]),
                next_tanggal,
                start_t,
                end_t,
                exclude_shift_id=shift_id,
            )
        rows = await _request(
            client,
            "PATCH",
            "shifts",
            params={"shift_id": f"eq.{shift_id}"},
            body=patch,
            prefer="return=representation",
        )
    await record_activity(
        user,
        action="update",
        resource_type="shift",
        resource_id=shift_id,
        module="oas",
        status="success",
        description="Memperbarui jadwal/kehadiran shift staf.",
        metadata=patch,
    )
    return rows[0] if rows else {**cur, **patch}


async def check_in_shift(shift_id: str, user: InternalUser) -> dict[str, Any]:
    today_wib = datetime.now(WIB).date().isoformat()
    async with httpx.AsyncClient(timeout=15) as client:
        existing = await _request(
            client, "GET", "shifts", params={"shift_id": f"eq.{shift_id}", "select": "*"}
        )
        if not existing:
            raise HTTPException(status_code=404, detail="Jadwal shift tidak ditemukan.")
        cur = existing[0]
        if str(cur.get("personnel_id")) != user.entity_id:
            raise HTTPException(
                status_code=403, detail="Anda hanya dapat check-in pada jadwal shift milik sendiri."
            )
        if str(cur.get("tanggal")) != today_wib:
            raise HTTPException(
                status_code=409,
                detail="Check-in mandiri hanya dapat dilakukan pada tanggal shift hari ini.",
            )
        if cur.get("status_kehadiran") != "terjadwal":
            raise HTTPException(
                status_code=409, detail="Status shift ini sudah diperbarui sebelumnya."
            )
        rows = await _request(
            client,
            "PATCH",
            "shifts",
            params={"shift_id": f"eq.{shift_id}"},
            body={"status_kehadiran": "hadir"},
            prefer="return=representation",
        )
    await record_activity(
        user,
        action="status_change",
        resource_type="shift",
        resource_id=shift_id,
        module="oas",
        status="success",
        description=f"{user.name} melakukan check-in shift tanggal {today_wib}.",
        metadata={"tanggal": today_wib},
    )
    return rows[0] if rows else {**cur, "status_kehadiran": "hadir"}


async def delete_shift(shift_id: str, user: InternalUser) -> dict[str, Any]:
    async with httpx.AsyncClient(timeout=15) as client:
        rows = await _request(
            client,
            "DELETE",
            "shifts",
            params={"shift_id": f"eq.{shift_id}"},
            prefer="return=representation",
        )
        if not rows:
            raise HTTPException(status_code=404, detail="Jadwal shift tidak ditemukan.")
    await record_activity(
        user,
        action="delete",
        resource_type="shift",
        resource_id=shift_id,
        module="oas",
        status="success",
        description="Menghapus jadwal shift staf.",
    )
    return {"deleted": True}
