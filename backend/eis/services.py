from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Any
from uuid import uuid4

import httpx
from fastapi import HTTPException

from auth import InternalUser
from mis_sync import sync_mis_summaries
from oas import record_activity

from .analytics import (
    build_exception_candidates,
    compute_forecast,
    compute_rfm_segments,
    evaluate_kpi_status,
    simulate_what_if,
    to_float,
    to_int,
)
from .database import EIS_SCHEMA, OLTP_SCHEMA, request, upsert_rows
from .etl import run_eis_etl
from .schemas import (
    BriefingCreateBody,
    BriefingStatusBody,
    DecisionLogCreateBody,
    DecisionLogUpdateBody,
    EtlSyncBody,
    ExceptionStatusBody,
    ForecastGenerateBody,
    KpiTargetUpsertBody,
    WhatIfScenarioCreateBody,
    WhatIfStatusBody,
)

MIS_TO_EIS_KPI = {
    "KPI_TOTAL_SALES": "EIS_TOTAL_REVENUE",
    "KPI_GROSS_PROFIT": "EIS_GROSS_PROFIT",
    "KPI_GROSS_MARGIN": "EIS_GROSS_MARGIN",
    "KPI_TRANSACTION_COUNT": "EIS_TRANSACTION_COUNT",
    "KPI_STOCKOUT_RATE": "EIS_STOCKOUT_RATE",
}

METRIC_LABELS = {
    "EIS_TOTAL_REVENUE": "Total Pendapatan",
    "EIS_GROSS_PROFIT": "Gross Profit",
    "EIS_TRANSACTION_COUNT": "Jumlah Transaksi",
}


WIB = timezone(timedelta(hours=7))


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _today_wib() -> date:
    return datetime.now(WIB).date()


def _personnel_id(user: InternalUser) -> str | None:
    return user.entity_id if user.entity_type == "personnel" else None


def _resolve_dates(date_from: date | None, date_to: date | None) -> tuple[date, date]:
    end = date_to or _today_wib()
    start = date_from or (end - timedelta(days=29))
    if start > end:
        raise HTTPException(status_code=422, detail="Tanggal mulai tidak boleh melebihi tanggal akhir.")
    if (end - start).days > 366:
        raise HTTPException(status_code=422, detail="Rentang periode EIS maksimal 366 hari.")
    return start, end


async def _latest_snapshot_rows(
    client: httpx.AsyncClient, table: str, limit: int = 5000
) -> tuple[str | None, list[dict[str, Any]]]:
    latest_row = await request(
        client,
        "GET",
        table,
        schema=EIS_SCHEMA,
        params={"select": "snapshot_date", "order": "snapshot_date.desc", "limit": "1"},
    )
    if not latest_row:
        return None, []
    snap_date = str(latest_row[0]["snapshot_date"])
    rows = await request(
        client,
        "GET",
        table,
        schema=EIS_SCHEMA,
        params={"snapshot_date": f"eq.{snap_date}", "select": "*", "limit": str(limit)},
    )
    return snap_date, rows


async def list_etl_runs(client: httpx.AsyncClient) -> list[dict[str, Any]]:
    try:
        return await request(
            client,
            "GET",
            "etl_runs",
            schema=EIS_SCHEMA,
            params={"select": "*", "order": "started_at.desc", "limit": "20"},
        )
    except RuntimeError:
        return []


async def trigger_etl_sync(
    client: httpx.AsyncClient, user: InternalUser, payload: EtlSyncBody
) -> dict[str, Any]:
    start, end = _resolve_dates(payload.date_from, payload.date_to)
    snap_date = payload.snapshot_date or _today_wib()

    await sync_mis_summaries(date_from=start, date_to=end)

    etl_result = await run_eis_etl(
        client,
        user,
        date_from=start,
        date_to=end,
        snapshot_date=snap_date,
        run_rfm_snapshot=payload.run_rfm_snapshot,
    )

    kpi_refreshed = 0
    if payload.run_kpi_refresh:
        sc = await compute_and_save_scorecard(client, start, end, persist=True)
        kpi_refreshed = len(sc["items"])

    exceptions_detected = 0
    if payload.run_exception_scan:
        exc_res = await scan_exceptions(client, user, date_from=start, date_to=end)
        exceptions_detected = exc_res["new_or_updated"]

    await record_activity(
        user,
        action="create",
        resource_type="eis_etl_runs",
        resource_id=etl_result["run_id"],
        module="eis",
        status="success",
        description=f"Menjalankan sinkronisasi ETL EIS ({start.isoformat()} s.d. {end.isoformat()}).",
        metadata={**etl_result["summary"], "kpi_refreshed": kpi_refreshed, "exceptions_detected": exceptions_detected},
    )

    return {
        **etl_result,
        "kpi_refreshed": kpi_refreshed,
        "exceptions_detected": exceptions_detected,
    }


async def get_overview(
    client: httpx.AsyncClient,
    *,
    date_from: date | None = None,
    date_to: date | None = None,
    channel: str | None = None,
) -> dict[str, Any]:
    start, end = _resolve_dates(date_from, date_to)
    span_days = (end - start).days + 1
    prev_end = start - timedelta(days=1)
    prev_start = prev_end - timedelta(days=span_days - 1)

    sales_params: dict[str, str] = {
        "select": "*",
        "and": f"(fact_date.gte.{start.isoformat()},fact_date.lte.{end.isoformat()})",
        "order": "fact_date.asc",
        "limit": "10000",
    }
    prev_params: dict[str, str] = {
        "select": "total_revenue,gross_profit,transaction_count",
        "and": f"(fact_date.gte.{prev_start.isoformat()},fact_date.lte.{prev_end.isoformat()})",
        "limit": "10000",
    }
    if channel:
        sales_params["channel"] = f"eq.{channel}"
        prev_params["channel"] = f"eq.{channel}"

    sales_rows = await request(client, "GET", "sales_daily_facts", schema=EIS_SCHEMA, params=sales_params)
    prev_rows = await request(client, "GET", "sales_daily_facts", schema=EIS_SCHEMA, params=prev_params)
    inv_date, inv_rows = await _latest_snapshot_rows(client, "inventory_snapshots")
    open_exceptions = await request(
        client,
        "GET",
        "exceptions",
        schema=EIS_SCHEMA,
        params={"status": "in.(open,acknowledged)", "order": "detected_at.desc", "limit": "50"},
    )
    open_decisions = await request(
        client,
        "GET",
        "decision_logs",
        schema=EIS_SCHEMA,
        params={"status": "in.(open,in_progress)", "order": "due_date.asc.nullslast", "limit": "10"},
    )
    etl_runs = await list_etl_runs(client)

    # Cross-module OLTP operational context (Fulfillments, Stores, Pending Workflows)
    fulfillments = await request(
        client,
        "GET",
        "fulfillments",
        schema=OLTP_SCHEMA,
        params={
            "select": "fulfillment_id,method,status,store_id,shipping_fee,created_at",
            "and": f"(created_at.gte.{start.isoformat()}T00:00:00+07:00,created_at.lte.{end.isoformat()}T23:59:59+07:00)",
            "limit": "10000",
        },
    )
    stores = await request(
        client, "GET", "stores", schema=OLTP_SCHEMA, params={"select": "store_id,name,is_active"}
    )
    pending_wf = await request(
        client,
        "GET",
        "workflow_requests",
        schema=OLTP_SCHEMA,
        params={
            "current_status": "eq.pending",
            "tipe_request": "neq.branch_replenishment",
            "select": "request_id",
            "limit": "1000",
        },
    )

    store_names = {str(s["store_id"]): str(s.get("name") or "Cabang") for s in stores}

    total_rev = sum(to_float(r.get("total_revenue")) for r in sales_rows)
    total_cost = sum(to_float(r.get("total_cost")) for r in sales_rows)
    total_profit = sum(to_float(r.get("gross_profit")) for r in sales_rows)
    total_trx = sum(to_int(r.get("transaction_count")) for r in sales_rows)
    total_cancel = sum(to_int(r.get("cancelled_transaction_count")) for r in sales_rows)
    total_items = sum(to_int(r.get("item_count")) for r in sales_rows)
    new_customers = sum(to_int(r.get("new_customer_count")) for r in sales_rows)

    prev_rev = sum(to_float(r.get("total_revenue")) for r in prev_rows)
    prev_profit = sum(to_float(r.get("gross_profit")) for r in prev_rows)
    rev_growth_pct = round(((total_rev - prev_rev) / prev_rev * 100.0), 2) if prev_rev > 0 else None
    profit_growth_pct = round(((total_profit - prev_profit) / prev_profit * 100.0), 2) if prev_profit > 0 else None

    daily_map: dict[str, dict[str, Any]] = {}
    channel_map: dict[str, dict[str, Any]] = {}
    for row in sales_rows:
        day = str(row.get("fact_date"))
        ch = str(row.get("channel") or "pos")
        d = daily_map.setdefault(day, {"date": day, "revenue": 0.0, "profit": 0.0, "transactions": 0})
        d["revenue"] += to_float(row.get("total_revenue"))
        d["profit"] += to_float(row.get("gross_profit"))
        d["transactions"] += to_int(row.get("transaction_count"))

        c = channel_map.setdefault(ch, {"channel": ch, "revenue": 0.0, "profit": 0.0, "transactions": 0})
        c["revenue"] += to_float(row.get("total_revenue"))
        c["profit"] += to_float(row.get("gross_profit"))
        c["transactions"] += to_int(row.get("transaction_count"))

    if (end - start).days <= 90 and daily_map:
        cursor = start
        while cursor <= end:
            daily_map.setdefault(
                cursor.isoformat(),
                {"date": cursor.isoformat(), "revenue": 0.0, "profit": 0.0, "transactions": 0},
            )
            cursor += timedelta(days=1)

    sorted_daily = [daily_map[k] for k in sorted(daily_map.keys())]

    inventory_value = sum(to_float(r.get("inventory_value")) for r in inv_rows)
    low_stock_count = sum(1 for r in inv_rows if r.get("stock_status") == "low")
    out_of_stock_count = sum(1 for r in inv_rows if r.get("stock_status") == "out")

    # Fulfillment breakdown
    ful_total = len(fulfillments)
    ful_completed = sum(1 for f in fulfillments if str(f.get("status")) in {"delivered", "picked_up"})
    ful_by_method: dict[str, int] = defaultdict(int)
    ful_by_store: dict[str, int] = defaultdict(int)
    for f in fulfillments:
        ful_by_method[str(f.get("method") or "delivery")] += 1
        sid = str(f.get("store_id") or "")
        if sid:
            ful_by_store[store_names.get(sid, f"Store {sid[:6]}")] += 1

    critical_exceptions = [e for e in open_exceptions if e.get("severity") == "critical"]

    return {
        "period": {"date_from": start.isoformat(), "date_to": end.isoformat(), "channel": channel},
        "last_etl": etl_runs[0] if etl_runs else None,
        "inventory_snapshot_date": inv_date,
        "summary": {
            "total_revenue": round(total_rev, 2),
            "total_cost": round(total_cost, 2),
            "gross_profit": round(total_profit, 2),
            "gross_margin_pct": round((total_profit / total_rev * 100.0) if total_rev > 0 else 0.0, 2),
            "revenue_growth_pct": rev_growth_pct,
            "profit_growth_pct": profit_growth_pct,
            "transactions": total_trx,
            "cancelled_transactions": total_cancel,
            "items_sold": total_items,
            "average_order_value": round((total_rev / total_trx) if total_trx > 0 else 0.0, 2),
            "new_customers": new_customers,
            "inventory_value": round(inventory_value, 2),
            "low_stock_count": low_stock_count,
            "out_of_stock_count": out_of_stock_count,
            "open_exceptions_count": len(open_exceptions),
            "critical_exceptions_count": len(critical_exceptions),
            "pending_workflows_count": len(pending_wf),
            "fulfillment_total": ful_total,
            "fulfillment_completion_rate": round((ful_completed / ful_total * 100.0) if ful_total > 0 else 0.0, 2),
        },
        "daily_trend": sorted_daily,
        "channels": list(channel_map.values()),
        "fulfillment_mix": [{"method": k, "count": v} for k, v in ful_by_method.items()],
        "store_performance": [{"store": k, "orders": v} for k, v in sorted(ful_by_store.items(), key=lambda x: -x[1])],
        "top_exceptions": open_exceptions[:5],
        "active_decisions": open_decisions[:5],
    }


async def compute_and_save_scorecard(
    client: httpx.AsyncClient,
    start: date,
    end: date,
    *,
    scope_type: str = "company",
    scope_value: str = "all",
    persist: bool = False,
) -> dict[str, Any]:
    kpi_defs = await request(
        client,
        "GET",
        "kpi_definitions",
        schema=EIS_SCHEMA,
        params={"is_active": "eq.true", "order": "perspektif.asc,kode_kpi.asc"},
    )
    eis_targets = await request(
        client,
        "GET",
        "kpi_targets",
        schema=EIS_SCHEMA,
        params={
            "periode_mulai": f"lte.{end.isoformat()}",
            "periode_selesai": f"gte.{start.isoformat()}",
            "select": "*",
        },
    )
    # Fallback targets from toko_jam.mis_kpi_targets
    mis_defs = await request(client, "GET", "mis_kpi_definitions", schema=OLTP_SCHEMA, params={"select": "kpi_id,kode_kpi"})
    mis_def_code = {str(r["kpi_id"]): str(r["kode_kpi"]) for r in mis_defs}
    mis_targets = await request(
        client,
        "GET",
        "mis_kpi_targets",
        schema=OLTP_SCHEMA,
        params={
            "periode_mulai": f"lte.{end.isoformat()}",
            "periode_selesai": f"gte.{start.isoformat()}",
            "select": "*",
        },
    )
    mis_fallback_by_eis_code: dict[str, dict[str, Any]] = {}
    for mt in mis_targets:
        mcode = mis_def_code.get(str(mt.get("kpi_id")))
        eis_code = MIS_TO_EIS_KPI.get(mcode or "")
        if eis_code and eis_code not in mis_fallback_by_eis_code:
            mis_fallback_by_eis_code[eis_code] = mt

    # Actual metrics from EIS facts + OLTP operational tables
    sales_params: dict[str, str] = {
        "select": "*",
        "and": f"(fact_date.gte.{start.isoformat()},fact_date.lte.{end.isoformat()})",
        "limit": "10000",
    }
    if scope_type == "channel" and scope_value != "all":
        sales_params["channel"] = f"eq.{scope_value}"
    sales_rows = await request(client, "GET", "sales_daily_facts", schema=EIS_SCHEMA, params=sales_params)
    _, inv_rows = await _latest_snapshot_rows(client, "inventory_snapshots")
    _, sup_rows = await _latest_snapshot_rows(client, "supplier_performance_snapshots")

    shifts = await request(
        client,
        "GET",
        "shifts",
        schema=OLTP_SCHEMA,
        params={
            "select": "status_kehadiran",
            "and": f"(tanggal.gte.{start.isoformat()},tanggal.lte.{end.isoformat()})",
            "limit": "10000",
        },
    )
    fulfillments = await request(
        client,
        "GET",
        "fulfillments",
        schema=OLTP_SCHEMA,
        params={
            "select": "status",
            "and": f"(created_at.gte.{start.isoformat()}T00:00:00+07:00,created_at.lte.{end.isoformat()}T23:59:59+07:00)",
            "limit": "10000",
        },
    )
    trx_rows = await request(
        client,
        "GET",
        "transactions",
        schema=OLTP_SCHEMA,
        params={
            "select": "customer_id,status",
            "and": f"(tanggal_transaksi.gte.{start.isoformat()}T00:00:00+07:00,tanggal_transaksi.lte.{end.isoformat()}T23:59:59+07:00)",
            "limit": "10000",
        },
    )
    decisions = await request(
        client, "GET", "decision_logs", schema=EIS_SCHEMA, params={"select": "status", "limit": "5000"}
    )

    rev = sum(to_float(r.get("total_revenue")) for r in sales_rows)
    profit = sum(to_float(r.get("gross_profit")) for r in sales_rows)
    trx_count = sum(to_int(r.get("transaction_count")) for r in sales_rows)
    new_cust = sum(to_int(r.get("new_customer_count")) for r in sales_rows)
    margin_pct = (profit / rev * 100.0) if rev > 0 else 0.0
    aov = (rev / trx_count) if trx_count > 0 else 0.0

    total_sku = len(inv_rows)
    out_sku = sum(1 for r in inv_rows if r.get("stock_status") == "out")
    low_sku = sum(1 for r in inv_rows if r.get("stock_status") in {"low", "out"})
    stockout_rate = (out_sku / total_sku * 100.0) if total_sku > 0 else 0.0

    sup_ordered = sum(to_float(r.get("quantity_ordered")) for r in sup_rows)
    sup_received = sum(to_float(r.get("quantity_received")) for r in sup_rows)
    supplier_fill_rate = (sup_received / sup_ordered * 100.0) if sup_ordered > 0 else 0.0

    shift_total = len(shifts)
    shift_present = sum(1 for s in shifts if str(s.get("status_kehadiran") or "").lower() in {"hadir", "present"})
    shift_rate = (shift_present / shift_total * 100.0) if shift_total > 0 else 0.0

    cust_counts: dict[str, int] = defaultdict(int)
    for t in trx_rows:
        if str(t.get("status") or "").lower() in {"canceled", "cancelled", "batal", "failed"}:
            continue
        cid = str(t.get("customer_id") or "")
        if cid:
            cust_counts[cid] += 1
    repeat_rate = (
        (sum(1 for c in cust_counts.values() if c >= 2) / len(cust_counts) * 100.0) if cust_counts else 0.0
    )

    ful_total = len(fulfillments)
    ful_done = sum(1 for f in fulfillments if str(f.get("status")) in {"delivered", "picked_up"})
    ful_rate = (ful_done / ful_total * 100.0) if ful_total > 0 else 0.0

    active_dec = [d for d in decisions if d.get("status") != "cancelled"]
    done_dec = sum(1 for d in active_dec if d.get("status") == "completed")
    dec_rate = (done_dec / len(active_dec) * 100.0) if active_dec else 0.0

    actual_map = {
        "EIS_TOTAL_REVENUE": round(rev, 2),
        "EIS_GROSS_PROFIT": round(profit, 2),
        "EIS_GROSS_MARGIN": round(margin_pct, 2),
        "EIS_TRANSACTION_COUNT": float(trx_count),
        "EIS_AVERAGE_ORDER_VALUE": round(aov, 2),
        "EIS_NEW_CUSTOMER": float(new_cust),
        "EIS_STOCKOUT_RATE": round(stockout_rate, 2),
        "EIS_LOW_STOCK_COUNT": float(low_sku),
        "EIS_SUPPLIER_FILL_RATE": round(supplier_fill_rate, 2),
        "EIS_SHIFT_ATTENDANCE_RATE": round(shift_rate, 2),
        "EIS_REPEAT_CUSTOMER_RATE": round(repeat_rate, 2),
        "EIS_FULFILLMENT_COMPLETION_RATE": round(ful_rate, 2),
        "EIS_DECISION_COMPLETION_RATE": round(dec_rate, 2),
    }

    target_by_kpi: dict[str, dict[str, Any]] = {}
    for t in eis_targets:
        t_scope = str(t.get("scope_type") or "company")
        t_val = str(t.get("scope_value") or "all")
        if t_scope == scope_type and t_val == scope_value:
            target_by_kpi[str(t["kpi_id"])] = t

    items: list[dict[str, Any]] = []
    snapshot_rows: list[dict[str, Any]] = []
    now_ts = _now_iso()

    for kpi in kpi_defs:
        kid = str(kpi["kpi_id"])
        code = str(kpi["kode_kpi"])
        actual = actual_map.get(code, 0.0)
        direction = str(kpi.get("arah_baik") or "higher")

        target_row = target_by_kpi.get(kid)
        target_source = "eis"
        if not target_row and scope_type == "company" and code in mis_fallback_by_eis_code:
            target_row = mis_fallback_by_eis_code[code]
            target_source = "mis_fallback"

        t_val = to_float(target_row.get("nilai_target")) if target_row else None
        w_val = to_float(target_row.get("nilai_peringatan")) if target_row and target_row.get("nilai_peringatan") is not None else None
        c_val = to_float(target_row.get("nilai_kritis")) if target_row and target_row.get("nilai_kritis") is not None else None

        status, achievement, variance = evaluate_kpi_status(actual, t_val, w_val, c_val, direction)
        items.append(
            {
                "kpi_id": kid,
                "kode_kpi": code,
                "nama_kpi": kpi.get("nama_kpi"),
                "perspektif": kpi.get("perspektif"),
                "deskripsi": kpi.get("deskripsi"),
                "satuan": kpi.get("satuan"),
                "arah_baik": direction,
                "rumus_deskripsi": kpi.get("rumus_deskripsi"),
                "actual_value": actual,
                "target_value": t_val,
                "warning_value": w_val,
                "critical_value": c_val,
                "achievement_pct": achievement,
                "variance": variance,
                "status": status,
                "target_source": target_source if target_row else None,
            }
        )
        snapshot_rows.append(
            {
                "kpi_id": kid,
                "periode_mulai": start.isoformat(),
                "periode_selesai": end.isoformat(),
                "scope_type": scope_type,
                "scope_value": scope_value,
                "actual_value": actual,
                "target_value": t_val,
                "warning_value": w_val,
                "critical_value": c_val,
                "status": status,
                "source_generated_at": now_ts,
                "generated_at": now_ts,
            }
        )

    if persist and snapshot_rows:
        await upsert_rows(
            client,
            "kpi_snapshots",
            snapshot_rows,
            on_conflict="kpi_id,periode_mulai,periode_selesai,scope_type,scope_value",
        )

    return {
        "period": {"date_from": start.isoformat(), "date_to": end.isoformat()},
        "scope": {"scope_type": scope_type, "scope_value": scope_value},
        "items": items,
        "targets": eis_targets,
    }


async def upsert_kpi_target(
    client: httpx.AsyncClient, user: InternalUser, payload: KpiTargetUpsertBody
) -> dict[str, Any]:
    if payload.periode_selesai < payload.periode_mulai:
        raise HTTPException(status_code=422, detail="Periode selesai tidak boleh sebelum periode mulai.")

    defs = await request(
        client,
        "GET",
        "kpi_definitions",
        schema=EIS_SCHEMA,
        params={"kpi_id": f"eq.{payload.kpi_id}", "select": "kpi_id,arah_baik"},
    )
    direction = str(defs[0].get("arah_baik") or "higher") if defs else "higher"
    if direction == "lower":
        if payload.nilai_peringatan is not None and payload.nilai_peringatan < payload.nilai_target:
            raise HTTPException(
                status_code=422,
                detail="Untuk KPI arah makin rendah lebih baik, batas peringatan harus >= nilai target.",
            )
        if payload.nilai_kritis is not None and payload.nilai_kritis < (
            payload.nilai_peringatan if payload.nilai_peringatan is not None else payload.nilai_target
        ):
            raise HTTPException(
                status_code=422,
                detail="Untuk KPI arah makin rendah lebih baik, batas kritis harus >= batas peringatan/target.",
            )
    else:
        if payload.nilai_peringatan is not None and payload.nilai_peringatan > payload.nilai_target:
            raise HTTPException(
                status_code=422,
                detail="Untuk KPI arah makin tinggi lebih baik, batas peringatan harus <= nilai target.",
            )
        if payload.nilai_kritis is not None and payload.nilai_kritis > (
            payload.nilai_peringatan if payload.nilai_peringatan is not None else payload.nilai_target
        ):
            raise HTTPException(
                status_code=422,
                detail="Untuk KPI arah makin tinggi lebih baik, batas kritis harus <= batas peringatan/target.",
            )

    body = {
        "kpi_id": payload.kpi_id,
        "periode_tipe": payload.periode_tipe,
        "periode_mulai": payload.periode_mulai.isoformat(),
        "periode_selesai": payload.periode_selesai.isoformat(),
        "scope_type": payload.scope_type,
        "scope_value": payload.scope_value,
        "nilai_target": payload.nilai_target,
        "nilai_peringatan": payload.nilai_peringatan,
        "nilai_kritis": payload.nilai_kritis,
        "created_by": _personnel_id(user),
        "updated_at": _now_iso(),
    }
    rows = await request(
        client,
        "POST",
        "kpi_targets",
        schema=EIS_SCHEMA,
        params={"on_conflict": "kpi_id,periode_tipe,periode_mulai,periode_selesai,scope_type,scope_value"},
        body=body,
        prefer="resolution=merge-duplicates,return=representation",
    )
    await record_activity(
        user,
        action="update",
        resource_type="eis_kpi_targets",
        resource_id=str(rows[0]["target_id"]) if rows else payload.kpi_id,
        module="eis",
        status="success",
        description="Menyimpan target KPI strategis EIS.",
    )
    return rows[0] if rows else body


async def get_drilldown_analytics(
    client: httpx.AsyncClient,
    *,
    date_from: date | None = None,
    date_to: date | None = None,
    category: str | None = None,
    brand: str | None = None,
) -> dict[str, Any]:
    start, end = _resolve_dates(date_from, date_to)
    prod_params: dict[str, str] = {
        "select": "*",
        "and": f"(fact_date.gte.{start.isoformat()},fact_date.lte.{end.isoformat()})",
        "limit": "10000",
    }
    if category:
        prod_params["category"] = f"eq.{category}"
    if brand:
        prod_params["brand"] = f"eq.{brand}"

    prod_facts = await request(client, "GET", "product_daily_facts", schema=EIS_SCHEMA, params=prod_params)
    inv_date, inv_rows = await _latest_snapshot_rows(client, "inventory_snapshots")
    sup_date, sup_rows = await _latest_snapshot_rows(client, "supplier_performance_snapshots")

    by_category: dict[str, dict[str, Any]] = {}
    by_brand: dict[str, dict[str, Any]] = {}
    by_product: dict[str, dict[str, Any]] = {}

    for row in prod_facts:
        cat = str(row.get("category") or "Tanpa Kategori")
        br = str(row.get("brand") or "Tanpa Brand")
        pid = str(row.get("product_id"))
        qty = to_int(row.get("quantity_sold"))
        rev = to_float(row.get("revenue"))
        cost = to_float(row.get("total_cost"))
        profit = to_float(row.get("profit"))

        for bucket_map, key, extra in (
            (by_category, cat, {"category": cat}),
            (by_brand, br, {"brand": br}),
            (by_product, pid, {"product_id": pid, "product_name": row.get("product_name"), "category": cat, "brand": br}),
        ):
            entry = bucket_map.setdefault(key, {**extra, "quantity_sold": 0, "revenue": 0.0, "total_cost": 0.0, "profit": 0.0})
            entry["quantity_sold"] += qty
            entry["revenue"] += rev
            entry["total_cost"] += cost
            entry["profit"] += profit

    def _finalize(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
        out = []
        for r in rows:
            rev = r["revenue"]
            out.append(
                {
                    **r,
                    "revenue": round(rev, 2),
                    "total_cost": round(r["total_cost"], 2),
                    "profit": round(r["profit"], 2),
                    "margin_pct": round((r["profit"] / rev * 100.0) if rev > 0 else 0.0, 2),
                }
            )
        return sorted(out, key=lambda x: -x["revenue"])

    products_list = _finalize(list(by_product.values()))
    negative_margin = [p for p in products_list if p["profit"] < 0]

    # RFM (prefer persisted snapshot, fallback to live calculation)
    rfm_date: str | None = None
    rfm_rows: list[dict[str, Any]] = []
    try:
        rfm_date, rfm_rows = await _latest_snapshot_rows(client, "customer_rfm_snapshots", limit=5000)
    except RuntimeError:
        rfm_rows = []
    if not rfm_rows:
        lookback = (end - timedelta(days=365)).isoformat()
        trxs = await request(
            client,
            "GET",
            "transactions",
            schema=OLTP_SCHEMA,
            params={"select": "customer_id,tanggal_transaksi,total_harga,status", "tanggal_transaksi": f"gte.{lookback}T00:00:00Z", "limit": "10000"},
        )
        custs = await request(client, "GET", "customers", schema=OLTP_SCHEMA, params={"select": "customer_id,nama", "limit": "10000"})
        rfm_rows = compute_rfm_segments(trxs, custs, end)
        rfm_date = end.isoformat()

    rfm_summary: dict[str, dict[str, Any]] = {}
    for r in rfm_rows:
        seg = str(r.get("segment") or "Hibernating")
        s = rfm_summary.setdefault(seg, {"segment": seg, "customers": 0, "total_monetary": 0.0})
        s["customers"] += 1
        s["total_monetary"] += to_float(r.get("monetary_total"))

    return {
        "period": {"date_from": start.isoformat(), "date_to": end.isoformat()},
        "by_category": _finalize(list(by_category.values())),
        "by_brand": _finalize(list(by_brand.values())),
        "products": products_list[:100],
        "negative_margin_products": negative_margin,
        "inventory": {
            "snapshot_date": inv_date,
            "total_value": round(sum(to_float(i.get("inventory_value")) for i in inv_rows), 2),
            "total_units": sum(to_int(i.get("stock_quantity")) for i in inv_rows),
            "items": sorted(inv_rows, key=lambda x: (0 if x.get("stock_status") == "out" else (1 if x.get("stock_status") == "low" else 2), -to_float(x.get("inventory_value")))),
        },
        "suppliers": {
            "snapshot_date": sup_date,
            "items": sorted(sup_rows, key=lambda x: -to_float(x.get("fill_rate_percent"))),
        },
        "rfm": {
            "snapshot_date": rfm_date,
            "segments": sorted(
                [{**v, "total_monetary": round(v["total_monetary"], 2)} for v in rfm_summary.values()],
                key=lambda x: -x["total_monetary"],
            ),
            "top_customers": rfm_rows[:50],
        },
    }


async def list_exceptions(
    client: httpx.AsyncClient, *, status: str | None = None, severity: str | None = None
) -> dict[str, Any]:
    params: dict[str, str] = {"select": "*", "order": "detected_at.desc", "limit": "200"}
    if status:
        params["status"] = f"eq.{status}"
    if severity:
        params["severity"] = f"eq.{severity}"
    items = await request(client, "GET", "exceptions", schema=EIS_SCHEMA, params=params)
    rules = await request(client, "GET", "exception_rules", schema=EIS_SCHEMA, params={"select": "*", "order": "kode_rule.asc"})
    return {"items": items, "rules": rules}


async def scan_exceptions(
    client: httpx.AsyncClient,
    user: InternalUser,
    *,
    date_from: date | None = None,
    date_to: date | None = None,
) -> dict[str, Any]:
    start, end = _resolve_dates(date_from, date_to)
    rules = await request(client, "GET", "exception_rules", schema=EIS_SCHEMA, params={"is_active": "eq.true", "select": "*"})
    _, inv_rows = await _latest_snapshot_rows(client, "inventory_snapshots")
    prod_facts = await request(
        client,
        "GET",
        "product_daily_facts",
        schema=EIS_SCHEMA,
        params={"and": f"(fact_date.gte.{start.isoformat()},fact_date.lte.{end.isoformat()})", "limit": "10000"},
    )
    sales_facts = await request(
        client,
        "GET",
        "sales_daily_facts",
        schema=EIS_SCHEMA,
        params={"and": f"(fact_date.gte.{start.isoformat()},fact_date.lte.{end.isoformat()})", "limit": "10000"},
    )
    pending_wf = await request(
        client,
        "GET",
        "workflow_requests",
        schema=OLTP_SCHEMA,
        params={
            "current_status": "eq.pending",
            "tipe_request": "neq.branch_replenishment",
            "select": "*",
        },
    )
    purchases = await request(
        client,
        "GET",
        "supplier_purchases",
        schema=OLTP_SCHEMA,
        params={"status": "in.(dipesan,diterima_sebagian)", "select": "*"},
    )

    candidates = build_exception_candidates(
        rules=rules,
        inventory_snapshots=inv_rows,
        product_facts=prod_facts,
        sales_facts=sales_facts,
        pending_workflows=pending_wf,
        supplier_purchases=purchases,
        as_of_date=end,
    )

    now_ts = _now_iso()
    saved = 0
    for cand in candidates:
        row_body = {
            "rule_id": cand["rule_id"],
            "detected_at": now_ts,
            "severity": cand["severity"],
            "title": cand["title"],
            "description": cand["description"],
            "reference_table": cand["reference_table"],
            "reference_id": cand["reference_id"],
            "context": cand["context"],
            "dedupe_key": cand["dedupe_key"],
        }
        try:
            await request(
                client,
                "POST",
                "exceptions",
                schema=EIS_SCHEMA,
                params={"on_conflict": "dedupe_key"},
                body=row_body,
                prefer="resolution=merge-duplicates,return=minimal",
            )
            saved += 1
        except RuntimeError:
            # Fallback if dedupe_key column was not yet patched
            row_body.pop("dedupe_key", None)
            await request(client, "POST", "exceptions", schema=EIS_SCHEMA, body=row_body, prefer="return=minimal")
            saved += 1

    await record_activity(
        user,
        action="create",
        resource_type="eis_exceptions",
        resource_id=None,
        module="eis",
        status="success",
        description=f"Menjalankan pemindaian exception EIS ({saved} temuan).",
    )
    return {"scanned_rules": len(rules), "new_or_updated": saved}


async def update_exception_status(
    client: httpx.AsyncClient, user: InternalUser, exception_id: str, payload: ExceptionStatusBody
) -> dict[str, Any]:
    changes: dict[str, Any] = {"status": payload.status}
    now_ts = _now_iso()
    if payload.status == "acknowledged":
        changes["acknowledged_by"] = _personnel_id(user)
        changes["acknowledged_at"] = now_ts
    elif payload.status in {"resolved", "dismissed"}:
        changes["resolved_by"] = _personnel_id(user)
        changes["resolved_at"] = now_ts

    updated = await request(
        client,
        "PATCH",
        "exceptions",
        schema=EIS_SCHEMA,
        params={"exception_id": f"eq.{exception_id}"},
        body=changes,
        prefer="return=representation",
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Exception EIS tidak ditemukan.")
    await record_activity(
        user,
        action="update",
        resource_type="eis_exceptions",
        resource_id=exception_id,
        module="eis",
        status="success",
        description=f"Memperbarui status exception EIS menjadi {payload.status}.",
    )
    return updated[0]


async def list_forecasts(client: httpx.AsyncClient) -> list[dict[str, Any]]:
    return await request(
        client,
        "GET",
        "forecasts",
        schema=EIS_SCHEMA,
        params={"select": "*", "order": "periode_mulai.asc,generated_at.desc", "limit": "100"},
    )


async def generate_forecasts(
    client: httpx.AsyncClient, user: InternalUser, payload: ForecastGenerateBody
) -> dict[str, Any]:
    sales_params: dict[str, str] = {"select": "*", "order": "fact_date.asc", "limit": "10000"}
    if payload.scope_type == "channel" and payload.scope_value != "all":
        sales_params["channel"] = f"eq.{payload.scope_value}"
    sales_rows = await request(client, "GET", "sales_daily_facts", schema=EIS_SCHEMA, params=sales_params)

    buckets: dict[date, float] = defaultdict(float)
    for row in sales_rows:
        try:
            dt = date.fromisoformat(str(row.get("fact_date")))
        except ValueError:
            continue
        if payload.periode_tipe == "quarterly":
            q_month = ((dt.month - 1) // 3) * 3 + 1
            key = date(dt.year, q_month, 1)
        else:
            key = date(dt.year, dt.month, 1)

        if payload.metric_code == "EIS_GROSS_PROFIT":
            val = to_float(row.get("gross_profit"))
        elif payload.metric_code == "EIS_TRANSACTION_COUNT":
            val = float(to_int(row.get("transaction_count")))
        else:
            val = to_float(row.get("total_revenue"))
        buckets[key] += val

    history = sorted(buckets.items(), key=lambda x: x[0])
    if not history:
        raise HTTPException(
            status_code=422,
            detail="Belum ada data historis pada sales_daily_facts. Jalankan sinkronisasi ETL EIS terlebih dahulu.",
        )

    preds = compute_forecast(
        history,
        periode_tipe=payload.periode_tipe,
        method=payload.method,
        periods_ahead=payload.periods_ahead,
        window=payload.window,
        alpha=payload.alpha,
    )
    now_ts = _now_iso()
    rows_to_save = [
        {
            "metric_code": payload.metric_code,
            "metric_name": METRIC_LABELS.get(payload.metric_code, payload.metric_code),
            "periode_tipe": payload.periode_tipe,
            "periode_mulai": p["periode_mulai"],
            "periode_selesai": p["periode_selesai"],
            "method": payload.method,
            "scope_type": payload.scope_type,
            "scope_value": payload.scope_value,
            "parameters": {"window": payload.window, "alpha": payload.alpha},
            "forecast_value": p["forecast_value"],
            "lower_bound": p["lower_bound"],
            "upper_bound": p["upper_bound"],
            "generated_at": now_ts,
            "generated_by": _personnel_id(user),
        }
        for p in preds
    ]
    await upsert_rows(
        client,
        "forecasts",
        rows_to_save,
        on_conflict="metric_code,scope_type,scope_value,periode_tipe,periode_mulai,method",
    )
    await record_activity(
        user,
        action="create",
        resource_type="eis_forecasts",
        resource_id=None,
        module="eis",
        status="success",
        description=f"Menghasilkan forecast {payload.metric_code} ({payload.method}).",
    )
    return {
        "history": [{"periode_mulai": k.isoformat(), "value": round(v, 2)} for k, v in history],
        "forecasts": rows_to_save,
    }


async def list_what_if_scenarios(client: httpx.AsyncClient) -> list[dict[str, Any]]:
    scenarios = await request(
        client, "GET", "what_if_scenarios", schema=EIS_SCHEMA, params={"select": "*", "order": "created_at.desc", "limit": "50"}
    )
    if not scenarios:
        return []
    ids = ",".join(str(s["scenario_id"]) for s in scenarios)
    assumptions = await request(
        client, "GET", "what_if_assumptions", schema=EIS_SCHEMA, params={"scenario_id": f"in.({ids})", "select": "*"}
    )
    by_sc: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for a in assumptions:
        by_sc[str(a["scenario_id"])].append(a)
    return [{**s, "assumptions": by_sc.get(str(s["scenario_id"]), [])} for s in scenarios]


async def create_what_if_scenario(
    client: httpx.AsyncClient, user: InternalUser, payload: WhatIfScenarioCreateBody
) -> dict[str, Any]:
    if payload.periode_selesai < payload.periode_mulai:
        raise HTTPException(status_code=422, detail="Periode selesai tidak boleh sebelum periode mulai.")

    prod_facts = await request(
        client,
        "GET",
        "product_daily_facts",
        schema=EIS_SCHEMA,
        params={
            "select": "*",
            "and": f"(fact_date.gte.{payload.periode_mulai.isoformat()},fact_date.lte.{payload.periode_selesai.isoformat()})",
            "limit": "10000",
        },
    )
    sim = simulate_what_if(prod_facts, [a.model_dump() for a in payload.assumptions])
    scenario_id = str(uuid4())
    now_ts = _now_iso()
    sc_body = {
        "scenario_id": scenario_id,
        "kode": payload.kode.strip().upper(),
        "nama": payload.nama.strip(),
        "deskripsi": payload.deskripsi,
        "periode_mulai": payload.periode_mulai.isoformat(),
        "periode_selesai": payload.periode_selesai.isoformat(),
        "status": "calculated",
        "base_revenue": sim["base_revenue"],
        "base_cost": sim["base_cost"],
        "base_profit": sim["base_profit"],
        "projected_revenue": sim["projected_revenue"],
        "projected_cost": sim["projected_cost"],
        "projected_profit": sim["projected_profit"],
        "created_by": _personnel_id(user),
        "created_at": now_ts,
        "updated_at": now_ts,
    }
    created = await request(
        client, "POST", "what_if_scenarios", schema=EIS_SCHEMA, body=sc_body, prefer="return=representation"
    )
    asm_rows = [
        {
            "assumption_id": str(uuid4()),
            "scenario_id": scenario_id,
            "assumption_type": a.assumption_type,
            "product_id": a.product_id,
            "kategori": a.kategori,
            "nilai_persen": a.nilai_persen if a.nilai_persen is not None else 0.0,
            "nilai_nominal": a.nilai_nominal,
            "catatan": a.catatan,
        }
        for a in payload.assumptions
    ]
    await request(client, "POST", "what_if_assumptions", schema=EIS_SCHEMA, body=asm_rows, prefer="return=minimal")
    await record_activity(
        user,
        action="create",
        resource_type="eis_what_if_scenarios",
        resource_id=scenario_id,
        module="eis",
        status="success",
        description=f"Membuat simulasi What-If {sc_body['kode']}.",
    )
    return {**(created[0] if created else sc_body), "assumptions": asm_rows, "simulation": sim}


async def update_what_if_status(
    client: httpx.AsyncClient, user: InternalUser, scenario_id: str, payload: WhatIfStatusBody
) -> dict[str, Any]:
    updated = await request(
        client,
        "PATCH",
        "what_if_scenarios",
        schema=EIS_SCHEMA,
        params={"scenario_id": f"eq.{scenario_id}"},
        body={"status": payload.status, "updated_at": _now_iso()},
        prefer="return=representation",
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Skenario What-If tidak ditemukan.")
    return updated[0]


async def list_decisions(client: httpx.AsyncClient, *, status: str | None = None) -> list[dict[str, Any]]:
    params: dict[str, str] = {"select": "*", "order": "tanggal_keputusan.desc,created_at.desc", "limit": "100"}
    if status:
        params["status"] = f"eq.{status}"
    return await request(client, "GET", "decision_logs", schema=EIS_SCHEMA, params=params)


async def create_decision(
    client: httpx.AsyncClient, user: InternalUser, payload: DecisionLogCreateBody
) -> dict[str, Any]:
    decision_id = str(uuid4())
    now_ts = _now_iso()
    body = {
        "decision_id": decision_id,
        "judul": payload.judul.strip(),
        "tanggal_keputusan": (payload.tanggal_keputusan or _today_wib()).isoformat(),
        "keputusan": payload.keputusan.strip(),
        "alasan": payload.alasan,
        "sumber_temuan": payload.sumber_temuan,
        "reference_table": payload.reference_table,
        "reference_id": payload.reference_id,
        "prioritas": payload.prioritas,
        "status": "open",
        "tindak_lanjut": payload.tindak_lanjut,
        "due_date": payload.due_date.isoformat() if payload.due_date else None,
        "created_by": _personnel_id(user),
        "assigned_to": payload.assigned_to or _personnel_id(user),
        "created_at": now_ts,
        "updated_at": now_ts,
    }
    created = await request(
        client, "POST", "decision_logs", schema=EIS_SCHEMA, body=body, prefer="return=representation"
    )
    await record_activity(
        user,
        action="create",
        resource_type="eis_decision_logs",
        resource_id=decision_id,
        module="eis",
        status="success",
        description=f"Mencatat Executive Decision Log: {body['judul']}.",
    )
    return created[0] if created else body


async def update_decision(
    client: httpx.AsyncClient, user: InternalUser, decision_id: str, payload: DecisionLogUpdateBody
) -> dict[str, Any]:
    changes: dict[str, Any] = {"updated_at": _now_iso()}
    if payload.status is not None:
        changes["status"] = payload.status
        if payload.status == "completed":
            changes["completed_at"] = _now_iso()
    if payload.prioritas is not None:
        changes["prioritas"] = payload.prioritas
    if payload.tindak_lanjut is not None:
        changes["tindak_lanjut"] = payload.tindak_lanjut
    if payload.due_date is not None:
        changes["due_date"] = payload.due_date.isoformat()
    if payload.assigned_to is not None:
        changes["assigned_to"] = payload.assigned_to

    updated = await request(
        client,
        "PATCH",
        "decision_logs",
        schema=EIS_SCHEMA,
        params={"decision_id": f"eq.{decision_id}"},
        body=changes,
        prefer="return=representation",
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Decision log tidak ditemukan.")
    return updated[0]


async def list_briefings(client: httpx.AsyncClient) -> list[dict[str, Any]]:
    return await request(
        client, "GET", "executive_briefings", schema=EIS_SCHEMA, params={"select": "*", "order": "created_at.desc", "limit": "50"}
    )


async def create_briefing(
    client: httpx.AsyncClient, user: InternalUser, payload: BriefingCreateBody
) -> dict[str, Any]:
    if payload.periode_selesai < payload.periode_mulai:
        raise HTTPException(status_code=422, detail="Periode selesai tidak boleh sebelum periode mulai.")

    highlights = list(payload.highlights or [])
    risks = list(payload.risks or [])
    recommendations = list(payload.recommendations or [])
    ringkasan = payload.ringkasan or ""

    if payload.auto_populate:
        overview = await get_overview(client, date_from=payload.periode_mulai, date_to=payload.periode_selesai)
        s = overview["summary"]
        if not ringkasan:
            ringkasan = (
                f"Ringkasan Eksekutif periode {payload.periode_mulai.isoformat()} s.d. {payload.periode_selesai.isoformat()}: "
                f"Total pendapatan Rp {s['total_revenue']:,.0f} dengan gross profit Rp {s['gross_profit']:,.0f} "
                f"(margin {s['gross_margin_pct']:.1f}%) dari {s['transactions']} transaksi."
            )
        if not highlights:
            highlights = [
                f"Total Pendapatan: Rp {s['total_revenue']:,.0f} ({s['transactions']} transaksi)",
                f"Gross Margin: {s['gross_margin_pct']:.1f}% | Nilai Persediaan: Rp {s['inventory_value']:,.0f}",
                f"Fulfillment Completion Rate: {s['fulfillment_completion_rate']:.1f}%",
            ]
        if not risks:
            risks = [str(e.get("title")) for e in overview["top_exceptions"][:5]] or [
                "Tidak ada exception kritis aktif pada periode ini."
            ]
        if not recommendations:
            if s["out_of_stock_count"] > 0 or s["low_stock_count"] > 0:
                recommendations.append("Jalankan skenario DSS Restock untuk SKU dengan stok di bawah reorder point.")
            if s["pending_workflows_count"] > 0:
                recommendations.append("Tinjau pengajuan workflow tertunda menggunakan Sistem Pakar Workflow Approval.")
            if not recommendations:
                recommendations.append("Pertahankan kinerja channel utama dan evaluasi skenario What-If untuk periode berikutnya.")

    briefing_id = str(uuid4())
    body = {
        "briefing_id": briefing_id,
        "judul": payload.judul.strip(),
        "periode_mulai": payload.periode_mulai.isoformat(),
        "periode_selesai": payload.periode_selesai.isoformat(),
        "tipe_periode": payload.tipe_periode,
        "ringkasan": ringkasan,
        "highlights": highlights,
        "risks": risks,
        "recommendations": recommendations,
        "status": "draft",
        "created_by": _personnel_id(user),
        "created_at": _now_iso(),
    }
    created = await request(
        client, "POST", "executive_briefings", schema=EIS_SCHEMA, body=body, prefer="return=representation"
    )
    await record_activity(
        user,
        action="create",
        resource_type="eis_executive_briefings",
        resource_id=briefing_id,
        module="eis",
        status="success",
        description=f"Menyusun Executive Briefing: {body['judul']}.",
    )
    return created[0] if created else body


async def update_briefing_status(
    client: httpx.AsyncClient, user: InternalUser, briefing_id: str, payload: BriefingStatusBody
) -> dict[str, Any]:
    changes: dict[str, Any] = {"status": payload.status}
    if payload.ringkasan is not None:
        changes["ringkasan"] = payload.ringkasan
    if payload.status == "published":
        changes["published_at"] = _now_iso()
    updated = await request(
        client,
        "PATCH",
        "executive_briefings",
        schema=EIS_SCHEMA,
        params={"briefing_id": f"eq.{briefing_id}"},
        body=changes,
        prefer="return=representation",
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Executive briefing tidak ditemukan.")
    return updated[0]
