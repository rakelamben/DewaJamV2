import httpx
from fastapi import APIRouter, Depends, HTTPException

from core.auth import InternalUser, require_capability

from .schemas import ConsultBody, DecisionBody, RuleCreateBody, RuleUpdateBody
from .services import (
    create_rule,
    decide_es_result,
    get_consultation_detail,
    get_domain_context,
    list_consultations,
    list_domain_rules,
    list_domains_for_user,
    run_consultation,
    sync_registry,
    update_rule,
)

router = APIRouter(prefix="/api/es", tags=["Expert System"])


async def _call(function, *args, **kwargs):
    try:
        async with httpx.AsyncClient(timeout=45) as client:
            return await function(client, *args, **kwargs)
    except HTTPException:
        raise
    except RuntimeError as error:
        raise HTTPException(
            status_code=502, detail=f"Gagal mengakses data Sistem Pakar: {error}"
        ) from error


@router.get("/domains")
async def read_es_domains(user: InternalUser = Depends(require_capability("es.view"))):
    return await _call(list_domains_for_user, user)


@router.post("/admin/sync")
async def sync_es_registry(_: InternalUser = Depends(require_capability("es.rules.manage"))):
    return await _call(sync_registry)


@router.get("/domains/{code}")
@router.get("/domains/{code}/context")
async def read_es_domain_context(
    code: str,
    reference_id: str | None = None,
    user: InternalUser = Depends(require_capability("es.view")),
):
    return await _call(get_domain_context, user, code, reference_id)


@router.post("/domains/{code}/consult")
async def create_es_consultation(
    code: str,
    payload: ConsultBody,
    user: InternalUser = Depends(require_capability("es.consult")),
):
    return await _call(run_consultation, code, payload, internal_user=user)


@router.get("/domains/{code}/consultations")
async def read_es_consultations(
    code: str,
    _: InternalUser = Depends(require_capability("es.view")),
):
    return await _call(list_consultations, code)


@router.get("/consultations/{consultation_id}")
async def read_es_consultation_detail(
    consultation_id: str,
    _: InternalUser = Depends(require_capability("es.view")),
):
    return await _call(get_consultation_detail, consultation_id)


@router.get("/domains/{code}/rules")
async def read_es_domain_rules(
    code: str,
    _: InternalUser = Depends(require_capability("es.view")),
):
    return await _call(list_domain_rules, code)


@router.post("/domains/{code}/rules", status_code=201)
async def add_es_domain_rule(
    code: str,
    payload: RuleCreateBody,
    user: InternalUser = Depends(require_capability("es.rules.manage")),
):
    return await _call(create_rule, user, code, payload)


@router.patch("/rules/{rule_id}")
async def edit_es_rule(
    rule_id: str,
    payload: RuleUpdateBody,
    user: InternalUser = Depends(require_capability("es.rules.manage")),
):
    return await _call(update_rule, user, rule_id, payload)


@router.post("/results/{result_id}/decision")
async def decide_es_consultation_result(
    result_id: str,
    payload: DecisionBody,
    user: InternalUser = Depends(require_capability("es.decide")),
):
    return await _call(decide_es_result, user, result_id, payload.decision, payload.note)
