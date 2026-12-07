from datetime import date

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse

from core.auth import InternalUser, require_capability
from mis import get_dashboard
from mis_sync import sync_mis_summaries
from mis_kpi import (
    KpiPeriodBatchInput,
    KpiTargetCreate,
    KpiTargetUpdate,
    create_target,
    delete_period_targets,
    get_performance,
    list_kpis,
    list_targets,
    update_target,
    upsert_period_targets,
)
from mis_reports import inventory_report, profitability_report, sales_report, to_csv
from mis_ops_kms import get_operations_kms_report, operations_kms_to_csv

router = APIRouter(prefix="/api/mis", tags=["MIS"])


def _period(date_from: date | None, date_to: date | None) -> tuple[date, date]:
    end = date_to or date.today()
    start = date_from or end.replace(day=1)
    return start, end


async def _report_data(
    report: str,
    date_from: date | None,
    date_to: date | None,
    channel: str | None = None,
    product_id: str | None = None,
    stock_status: str = "all",
    category: str | None = None,
):
    start, end = _period(date_from, date_to)
    async with httpx.AsyncClient(timeout=30) as client:
        if report == "sales":
            return await sales_report(client, start, end, channel)
        if report == "profitability":
            return await profitability_report(client, start, end, product_id, category)
        return await inventory_report(client, start, end, stock_status, category)


@router.get("/dashboard")
async def read_mis_dashboard(
    date_from: str | None = None,
    date_to: str | None = None,
    channel: str | None = None,
    current_user: InternalUser = Depends(require_capability("mis.dashboard.view")),
):
    return await get_dashboard(
        current_user, date_from=date_from, date_to=date_to, channel=channel
    )


@router.post("/sync")
async def sync_mis_endpoint(
    date_from: date | None = None,
    date_to: date | None = None,
    _: InternalUser = Depends(require_capability("mis.dashboard.view")),
):
    return await sync_mis_summaries(date_from=date_from, date_to=date_to)


@router.get("/kpis")
async def read_kpis(
    active_only: bool = True,
    _: InternalUser = Depends(require_capability("mis.kpi.view")),
):
    async with httpx.AsyncClient(timeout=20) as client:
        return {"items": await list_kpis(client, active_only)}


@router.get("/kpis/targets")
async def read_kpi_targets(
    kpi_id: str | None = None,
    periode_tipe: str | None = None,
    periode_mulai: date | None = None,
    periode_selesai: date | None = None,
    personnel_id: str | None = None,
    _: InternalUser = Depends(require_capability("mis.kpi.view")),
):
    params = {}
    if kpi_id:
        params["kpi_id"] = f"eq.{kpi_id}"
    if periode_tipe:
        params["periode_tipe"] = f"eq.{periode_tipe}"
    if periode_mulai:
        params["periode_mulai"] = f"gte.{periode_mulai}"
    if periode_selesai:
        params["periode_selesai"] = f"lte.{periode_selesai}"
    if personnel_id:
        params["personnel_id"] = f"eq.{personnel_id}"
    async with httpx.AsyncClient(timeout=20) as client:
        return {"items": await list_targets(client, params)}


@router.post("/kpis/targets")
async def add_kpi_target(
    payload: KpiTargetCreate,
    current_user: InternalUser = Depends(require_capability("mis.kpi.manage")),
):
    async with httpx.AsyncClient(timeout=20) as client:
        return await create_target(client, payload, current_user)


@router.patch("/kpis/targets/{target_id}")
async def edit_kpi_target(
    target_id: str,
    payload: KpiTargetUpdate,
    _: InternalUser = Depends(require_capability("mis.kpi.manage")),
):
    async with httpx.AsyncClient(timeout=20) as client:
        return await update_target(client, target_id, payload)


@router.post("/kpis/targets/batch")
async def upsert_kpi_period_targets(
    payload: KpiPeriodBatchInput,
    current_user: InternalUser = Depends(require_capability("mis.kpi.manage")),
):
    async with httpx.AsyncClient(timeout=20) as client:
        return await upsert_period_targets(client, payload, current_user)


@router.delete("/kpis/targets/period")
async def remove_kpi_period_targets(
    periode_mulai: date,
    periode_selesai: date,
    periode_tipe: str | None = None,
    _: InternalUser = Depends(require_capability("mis.kpi.manage")),
):
    async with httpx.AsyncClient(timeout=20) as client:
        return await delete_period_targets(
            client, periode_mulai, periode_selesai, periode_tipe
        )


@router.get("/kpis/performance")
async def read_kpi_performance(
    date_from: date | None = None,
    date_to: date | None = None,
    personnel_id: str | None = None,
    _: InternalUser = Depends(require_capability("mis.kpi.view")),
):
    start, end = _period(date_from, date_to)
    async with httpx.AsyncClient(timeout=20) as client:
        return await get_performance(client, start, end, personnel_id)


@router.get("/reports/sales")
async def read_sales_report(
    date_from: date | None = None,
    date_to: date | None = None,
    channel: str | None = None,
    _: InternalUser = Depends(require_capability("mis.sales.view")),
):
    return await _report_data("sales", date_from, date_to, channel=channel)


@router.get("/reports/profitability")
async def read_profitability_report(
    date_from: date | None = None,
    date_to: date | None = None,
    product_id: str | None = None,
    category: str | None = None,
    _: InternalUser = Depends(require_capability("mis.profitability.view")),
):
    return await _report_data(
        "profitability", date_from, date_to, product_id=product_id, category=category
    )


@router.get("/reports/inventory")
async def read_inventory_report(
    date_from: date | None = None,
    date_to: date | None = None,
    stock_status: str = Query("all", pattern="^(all|in_stock|low_stock|out_of_stock)$"),
    category: str | None = None,
    _: InternalUser = Depends(require_capability("mis.inventory.view")),
):
    return await _report_data(
        "inventory", date_from, date_to, stock_status=stock_status, category=category
    )


@router.get("/reports/{report_type}/export")
async def export_mis_report(
    report_type: str,
    date_from: date | None = None,
    date_to: date | None = None,
    channel: str | None = None,
    product_id: str | None = None,
    stock_status: str = "all",
    category: str | None = None,
    _: InternalUser = Depends(require_capability("mis.report.export")),
):
    if report_type not in {"sales", "profitability", "inventory"}:
        raise HTTPException(status_code=404, detail="Jenis laporan tidak ditemukan.")
    data = await _report_data(
        report_type, date_from, date_to, channel, product_id, stock_status, category
    )
    stream = to_csv(data, report_type)
    start, end = _period(date_from, date_to)
    return StreamingResponse(
        iter([stream.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{report_type}-report-{start}-{end}.csv"'
        },
    )


@router.get("/reports/operations-kms")
async def read_operations_kms_report(
    date_from: date | None = None,
    date_to: date | None = None,
    _: InternalUser = Depends(require_capability("mis.dashboard.view")),
):
    start, end = _period(date_from, date_to)
    async with httpx.AsyncClient(timeout=30) as client:
        return await get_operations_kms_report(client, start, end)


@router.get("/reports/operations-kms/export")
async def export_operations_kms_report(
    section: str = Query("oas", pattern="^(oas|kms)$"),
    date_from: date | None = None,
    date_to: date | None = None,
    _: InternalUser = Depends(require_capability("mis.report.export")),
):
    start, end = _period(date_from, date_to)
    async with httpx.AsyncClient(timeout=30) as client:
        data = await get_operations_kms_report(client, start, end)
    stream = operations_kms_to_csv(data, section)
    return StreamingResponse(
        iter([stream.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="mis-{section}-report-{start}-{end}.csv"'
        },
    )
