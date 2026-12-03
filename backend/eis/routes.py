from datetime import date

import httpx
from fastapi import APIRouter, Depends, HTTPException

from auth import ROLE_CAPABILITIES, InternalUser, require_capability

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
from .services import (
    compute_and_save_scorecard,
    create_briefing,
    create_decision,
    create_what_if_scenario,
    generate_forecasts,
    get_drilldown_analytics,
    get_overview,
    list_briefings,
    list_decisions,
    list_etl_runs,
    list_exceptions,
    list_forecasts,
    list_what_if_scenarios,
    scan_exceptions,
    trigger_etl_sync,
    update_briefing_status,
    update_decision,
    update_exception_status,
    update_what_if_status,
    upsert_kpi_target,
)

ROLE_CAPABILITIES.setdefault("manager", set()).update(
    {
        "eis.view",
        "eis.etl.run",
        "eis.kpi.manage",
        "eis.exception.manage",
        "eis.decision.manage",
        "eis.scenario.manage",
    }
)

router = APIRouter(prefix="/api/eis", tags=["Executive Information System"])


async def _call(fn, *args, **kwargs):
    try:
        async with httpx.AsyncClient(timeout=45) as client:
            return await fn(client, *args, **kwargs)
    except HTTPException:
        raise
    except RuntimeError as error:
        raise HTTPException(
            status_code=502,
            detail=(
                f"Gagal mengakses schema EIS: {error}. "
                "Pastikan docs/eis_patch.sql sudah dijalankan dan schema 'eis_toko_jam' sudah ditambahkan ke Exposed Schemas Supabase."
            ),
        ) from error


@router.get("/overview")
async def read_eis_overview(
    date_from: date | None = None,
    date_to: date | None = None,
    channel: str | None = None,
    _: InternalUser = Depends(require_capability("eis.view")),
):
    return await _call(get_overview, date_from=date_from, date_to=date_to, channel=channel)


@router.post("/etl/sync")
async def run_eis_etl_sync(
    payload: EtlSyncBody,
    user: InternalUser = Depends(require_capability("eis.etl.run")),
):
    return await _call(trigger_etl_sync, user, payload)


@router.get("/etl/runs")
async def read_eis_etl_runs(_: InternalUser = Depends(require_capability("eis.view"))):
    return await _call(list_etl_runs)


@router.get("/scorecard")
async def read_eis_scorecard(
    date_from: date | None = None,
    date_to: date | None = None,
    scope_type: str = "company",
    scope_value: str = "all",
    persist: bool = False,
    _: InternalUser = Depends(require_capability("eis.view")),
):
    from datetime import datetime, timedelta, timezone

    end = date_to or datetime.now(timezone.utc).date()
    start = date_from or (end - timedelta(days=29))
    return await _call(
        compute_and_save_scorecard,
        start,
        end,
        scope_type=scope_type,
        scope_value=scope_value,
        persist=persist,
    )


@router.post("/kpi/targets")
async def save_eis_kpi_target(
    payload: KpiTargetUpsertBody,
    user: InternalUser = Depends(require_capability("eis.kpi.manage")),
):
    return await _call(upsert_kpi_target, user, payload)


@router.get("/analytics")
async def read_eis_analytics(
    date_from: date | None = None,
    date_to: date | None = None,
    category: str | None = None,
    brand: str | None = None,
    _: InternalUser = Depends(require_capability("eis.view")),
):
    return await _call(
        get_drilldown_analytics,
        date_from=date_from,
        date_to=date_to,
        category=category,
        brand=brand,
    )


@router.get("/exceptions")
async def read_eis_exceptions(
    status: str | None = None,
    severity: str | None = None,
    _: InternalUser = Depends(require_capability("eis.view")),
):
    return await _call(list_exceptions, status=status, severity=severity)


@router.post("/exceptions/scan")
async def run_eis_exception_scan(
    date_from: date | None = None,
    date_to: date | None = None,
    user: InternalUser = Depends(require_capability("eis.exception.manage")),
):
    return await _call(scan_exceptions, user, date_from=date_from, date_to=date_to)


@router.patch("/exceptions/{exception_id}")
async def patch_eis_exception(
    exception_id: str,
    payload: ExceptionStatusBody,
    user: InternalUser = Depends(require_capability("eis.exception.manage")),
):
    return await _call(update_exception_status, user, exception_id, payload)


@router.get("/forecasts")
async def read_eis_forecasts(_: InternalUser = Depends(require_capability("eis.view"))):
    return await _call(list_forecasts)


@router.post("/forecasts/generate")
async def create_eis_forecasts(
    payload: ForecastGenerateBody,
    user: InternalUser = Depends(require_capability("eis.scenario.manage")),
):
    return await _call(generate_forecasts, user, payload)


@router.get("/what-if")
async def read_eis_what_if(_: InternalUser = Depends(require_capability("eis.view"))):
    return await _call(list_what_if_scenarios)


@router.post("/what-if", status_code=201)
async def add_eis_what_if(
    payload: WhatIfScenarioCreateBody,
    user: InternalUser = Depends(require_capability("eis.scenario.manage")),
):
    return await _call(create_what_if_scenario, user, payload)


@router.patch("/what-if/{scenario_id}")
async def patch_eis_what_if(
    scenario_id: str,
    payload: WhatIfStatusBody,
    user: InternalUser = Depends(require_capability("eis.scenario.manage")),
):
    return await _call(update_what_if_status, user, scenario_id, payload)


@router.get("/decisions")
async def read_eis_decisions(
    status: str | None = None,
    _: InternalUser = Depends(require_capability("eis.view")),
):
    return await _call(list_decisions, status=status)


@router.post("/decisions", status_code=201)
async def add_eis_decision(
    payload: DecisionLogCreateBody,
    user: InternalUser = Depends(require_capability("eis.decision.manage")),
):
    return await _call(create_decision, user, payload)


@router.patch("/decisions/{decision_id}")
async def patch_eis_decision(
    decision_id: str,
    payload: DecisionLogUpdateBody,
    user: InternalUser = Depends(require_capability("eis.decision.manage")),
):
    return await _call(update_decision, user, decision_id, payload)


@router.get("/briefings")
async def read_eis_briefings(_: InternalUser = Depends(require_capability("eis.view"))):
    return await _call(list_briefings)


@router.post("/briefings", status_code=201)
async def add_eis_briefing(
    payload: BriefingCreateBody,
    user: InternalUser = Depends(require_capability("eis.decision.manage")),
):
    return await _call(create_briefing, user, payload)


@router.patch("/briefings/{briefing_id}")
async def patch_eis_briefing(
    briefing_id: str,
    payload: BriefingStatusBody,
    user: InternalUser = Depends(require_capability("eis.decision.manage")),
):
    return await _call(update_briefing_status, user, briefing_id, payload)
