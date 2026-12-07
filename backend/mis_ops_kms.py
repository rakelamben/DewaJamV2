import csv
import io
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Any

import httpx
from fastapi import HTTPException

from collaboration import list_personnel
from core.config import SCHEMA_KMS, SCHEMA_OAS
from core.db import db_request

WIB = timezone(timedelta(hours=7))


def _validate_period(date_from: date, date_to: date) -> None:
    if date_from > date_to:
        raise HTTPException(
            status_code=422,
            detail="Tanggal mulai tidak boleh melebihi tanggal akhir.",
        )
    if (date_to - date_from).days > 366:
        raise HTTPException(
            status_code=422, detail="Rentang laporan maksimal 366 hari."
        )


def _parse_iso_dt(value: Any) -> datetime | None:
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except ValueError:
        return None


def _shift_hours(start_str: Any, end_str: Any) -> float:
    try:
        sh, sm = [int(x) for x in str(start_str)[:5].split(":")]
        eh, em = [int(x) for x in str(end_str)[:5].split(":")]
        diff = (eh * 60 + em) - (sh * 60 + sm)
        return round(max(0, diff) / 60.0, 2)
    except Exception:
        return 0.0


async def get_operations_kms_report(
    client: httpx.AsyncClient,
    date_from: date,
    date_to: date,
) -> dict[str, Any]:
    _validate_period(date_from, date_to)
    start_str = date_from.isoformat()
    end_str = date_to.isoformat()
    today_wib = datetime.now(WIB).date()
    stale_cutoff = datetime.now(timezone.utc) - timedelta(days=90)

    shifts_rows = await db_request(
        client,
        "GET",
        "shifts",
        schema=SCHEMA_OAS,
        params={
            "select": "*",
            "and": f"(tanggal.gte.{start_str},tanggal.lte.{end_str})",
            "order": "tanggal.desc",
            "limit": "1000",
        },
    )
    workflow_rows = await db_request(
        client,
        "GET",
        "workflow_requests",
        schema=SCHEMA_OAS,
        params={
            "select": "request_id,tipe_request,current_status,created_at,approved_at,rejected_at",
            "tipe_request": "neq.branch_replenishment",
            "and": f"(created_at.gte.{start_str}T00:00:00Z,created_at.lte.{end_str}T23:59:59Z)",
            "limit": "1000",
        },
    )
    corr_rows = await db_request(
        client,
        "GET",
        "correspondence",
        schema=SCHEMA_OAS,
        params={
            "select": "correspondence_id,tipe,status,created_at",
            "and": f"(created_at.gte.{start_str}T00:00:00Z,created_at.lte.{end_str}T23:59:59Z)",
            "limit": "1000",
        },
    )
    disp_rows = await db_request(
        client,
        "GET",
        "correspondence_dispositions",
        schema=SCHEMA_OAS,
        params={
            "select": "disposition_id,status,due_date,created_at",
            "limit": "1000",
        },
    )
    kms_rows = await db_request(
        client,
        "GET",
        "knowledge_search_view",
        schema=SCHEMA_KMS,
        params={
            "select": "item_id,tipe,judul,is_published,view_count,updated_at",
            "order": "view_count.desc",
            "limit": "1000",
        },
    )
    bm_rows = await db_request(
        client,
        "GET",
        "knowledge_bookmarks",
        schema=SCHEMA_KMS,
        params={"select": "bookmark_id,source_table,source_id", "limit": "5000"},
    )

    directory = await list_personnel()
    by_pid = {str(p["personnel_id"]): p for p in directory}

    # --- 1. OAS: Shifts & Attendance ---
    shift_counts = {"terjadwal": 0, "hadir": 0, "izin": 0, "alpha": 0}
    by_staff: dict[str, dict[str, Any]] = {}
    for row in shifts_rows:
        st = str(row.get("status_kehadiran") or "terjadwal").lower()
        if st in shift_counts:
            shift_counts[st] += 1
        pid = str(row.get("personnel_id") or "")
        person = by_pid.get(pid)
        entry = by_staff.setdefault(
            pid,
            {
                "personnel_id": pid,
                "nama": person.get("nama") if person else "Staf",
                "role": (person.get("role") or person.get("personnel_type"))
                if person
                else "staff",
                "total_shifts": 0,
                "hadir": 0,
                "terjadwal": 0,
                "izin": 0,
                "alpha": 0,
                "total_hours": 0.0,
            },
        )
        entry["total_shifts"] += 1
        if st in {"hadir", "terjadwal", "izin", "alpha"}:
            entry[st] += 1
        entry["total_hours"] = round(
            entry["total_hours"] + _shift_hours(row.get("jam_mulai"), row.get("jam_selesai")),
            1,
        )

    staff_attendance = []
    for entry in by_staff.values():
        realized = entry["hadir"] + entry["izin"] + entry["alpha"]
        rate = round((entry["hadir"] / realized) * 100.0, 1) if realized > 0 else None
        staff_attendance.append({**entry, "attendance_rate_pct": rate})
    staff_attendance.sort(key=lambda r: (r["total_shifts"], r["hadir"]), reverse=True)

    realized_total = shift_counts["hadir"] + shift_counts["izin"] + shift_counts["alpha"]
    attendance_rate_pct = (
        round((shift_counts["hadir"] / realized_total) * 100.0, 1)
        if realized_total > 0
        else None
    )

    # --- 2. OAS: Workflow Approval ---
    wf_pending = 0
    wf_done = 0
    wf_rejected = 0
    sla_hours: list[float] = []
    for wf in workflow_rows:
        st = str(wf.get("current_status") or "").lower()
        if st == "pending":
            wf_pending += 1
        elif st in {"approved", "executed", "fulfilled"}:
            wf_done += 1
        elif st in {"rejected", "failed"}:
            wf_rejected += 1
        created = _parse_iso_dt(wf.get("created_at"))
        decided = _parse_iso_dt(wf.get("approved_at") or wf.get("rejected_at"))
        if created and decided and decided >= created:
            sla_hours.append((decided - created).total_seconds() / 3600.0)

    avg_sla_hours = round(sum(sla_hours) / len(sla_hours), 1) if sla_hours else None

    # --- 3. OAS: Correspondence & Dispositions ---
    corr_masuk = sum(1 for c in corr_rows if c.get("tipe") == "masuk")
    corr_keluar = sum(1 for c in corr_rows if c.get("tipe") == "keluar")
    disp_done = 0
    disp_open = 0
    disp_overdue = 0
    for d in disp_rows:
        st = str(d.get("status") or "").lower()
        if st in {"selesai", "completed"}:
            disp_done += 1
        elif st not in {"dibatalkan", "cancelled", "canceled"}:
            disp_open += 1
            due = d.get("due_date")
            if due:
                try:
                    if date.fromisoformat(str(due)[:10]) < today_wib:
                        disp_overdue += 1
                except ValueError:
                    pass

    # --- 4. KMS: Health & Adoption ---
    bm_count_by_item: dict[str, int] = defaultdict(int)
    for bm in bm_rows:
        bm_count_by_item[str(bm.get("source_id"))] += 1

    published_count = 0
    draft_count = 0
    total_views = 0
    total_bookmarks = len(bm_rows)
    stale_count = 0

    by_type_map: dict[str, dict[str, Any]] = {}
    enriched_items: list[dict[str, Any]] = []
    attention_items: list[dict[str, Any]] = []

    for item in kms_rows:
        item_id = str(item.get("item_id"))
        tipe = str(item.get("tipe") or "article")
        is_pub = bool(item.get("is_published"))
        views = int(item.get("view_count") or 0)
        bms = bm_count_by_item.get(item_id, 0)
        upd_dt = _parse_iso_dt(item.get("updated_at"))
        is_stale = bool(is_pub and upd_dt and upd_dt < stale_cutoff)

        if is_pub:
            published_count += 1
        else:
            draft_count += 1
        if is_stale:
            stale_count += 1
        total_views += views

        t_entry = by_type_map.setdefault(
            tipe,
            {
                "tipe": tipe,
                "published": 0,
                "draft": 0,
                "views": 0,
                "bookmarks": 0,
            },
        )
        if is_pub:
            t_entry["published"] += 1
        else:
            t_entry["draft"] += 1
        t_entry["views"] += views
        t_entry["bookmarks"] += bms

        row_obj = {
            "item_id": item_id,
            "tipe": tipe,
            "judul": item.get("judul"),
            "is_published": is_pub,
            "view_count": views,
            "bookmark_count": bms,
            "updated_at": item.get("updated_at"),
            "is_stale": is_stale,
        }
        enriched_items.append(row_obj)
        if not is_pub or is_stale:
            attention_items.append(row_obj)

    top_items = sorted(
        enriched_items,
        key=lambda x: (x["bookmark_count"] * 5 + x["view_count"]),
        reverse=True,
    )[:10]

    return {
        "period": {"date_from": start_str, "date_to": end_str},
        "oas": {
            "shifts": {
                "total": len(shifts_rows),
                **shift_counts,
                "attendance_rate_pct": attendance_rate_pct,
                "staff_attendance": staff_attendance,
            },
            "workflows": {
                "total": len(workflow_rows),
                "pending": wf_pending,
                "approved_or_done": wf_done,
                "rejected": wf_rejected,
                "avg_sla_hours": avg_sla_hours,
            },
            "correspondence": {
                "total": len(corr_rows),
                "masuk": corr_masuk,
                "keluar": corr_keluar,
                "dispositions_total": len(disp_rows),
                "dispositions_done": disp_done,
                "dispositions_open": disp_open,
                "dispositions_overdue": disp_overdue,
            },
        },
        "kms": {
            "summary": {
                "total_items": len(kms_rows),
                "published_count": published_count,
                "draft_count": draft_count,
                "total_views": total_views,
                "total_bookmarks": total_bookmarks,
                "stale_count": stale_count,
            },
            "by_type": sorted(
                by_type_map.values(), key=lambda x: x["views"], reverse=True
            ),
            "top_items": top_items,
            "attention_items": attention_items[:15],
        },
    }


def operations_kms_to_csv(data: dict[str, Any], section: str = "oas") -> io.StringIO:
    output = io.StringIO()
    writer = csv.writer(output)
    if section == "kms":
        writer.writerow(
            ["Judul", "Tipe", "Status", "Views", "Bookmark", "Terakhir Diperbarui", "Perlu Tinjau (>90h)"]
        )
        for item in data.get("kms", {}).get("top_items", []):
            writer.writerow(
                [
                    item.get("judul", ""),
                    item.get("tipe", ""),
                    "Terbit" if item.get("is_published") else "Draf",
                    item.get("view_count", 0),
                    item.get("bookmark_count", 0),
                    item.get("updated_at", ""),
                    "Ya" if item.get("is_stale") else "Tidak",
                ]
            )
    else:
        writer.writerow(
            ["Nama Staf", "Role", "Total Shift", "Hadir", "Terjadwal", "Izin", "Alpha", "Total Jam", "Kehadiran (%)"]
        )
        for row in data.get("oas", {}).get("shifts", {}).get("staff_attendance", []):
            writer.writerow(
                [
                    row.get("nama", ""),
                    row.get("role", ""),
                    row.get("total_shifts", 0),
                    row.get("hadir", 0),
                    row.get("terjadwal", 0),
                    row.get("izin", 0),
                    row.get("alpha", 0),
                    row.get("total_hours", 0),
                    row.get("attendance_rate_pct")
                    if row.get("attendance_rate_pct") is not None
                    else "-",
                ]
            )
    output.seek(0)
    return output
