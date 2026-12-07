from typing import Any

import httpx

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

# Deterministic mapping of every active table across the 7 *_toko_jam schemas.
TABLE_SCHEMA_MAP: dict[str, str] = {
    # core_toko_jam (8 tables)
    "user_profiles": SCHEMA_CORE,
    "personnel": SCHEMA_CORE,
    "admins": SCHEMA_CORE,
    "executives": SCHEMA_CORE,
    "managers": SCHEMA_CORE,
    "staff": SCHEMA_CORE,
    "internal_capabilities": SCHEMA_CORE,
    "role_capabilities": SCHEMA_CORE,
    # tps_toko_jam (14 tables)
    "products": SCHEMA_TPS,
    "stores": SCHEMA_TPS,
    "customers": SCHEMA_TPS,
    "customer_addresses": SCHEMA_TPS,
    "carts": SCHEMA_TPS,
    "cart_items": SCHEMA_TPS,
    "transactions": SCHEMA_TPS,
    "transaction_items": SCHEMA_TPS,
    "payments": SCHEMA_TPS,
    "fulfillments": SCHEMA_TPS,
    "suppliers": SCHEMA_TPS,
    "supplier_purchases": SCHEMA_TPS,
    "supplier_purchase_items": SCHEMA_TPS,
    "mis_stock_movements": SCHEMA_TPS,
    # oas_toko_jam (12 tables)
    "internal_notifications": SCHEMA_OAS,
    "activity_logs": SCHEMA_OAS,
    "messages": SCHEMA_OAS,
    "documents": SCHEMA_OAS,
    "shifts": SCHEMA_OAS,
    "workflow_requests": SCHEMA_OAS,
    "workflow_approvals": SCHEMA_OAS,
    "workflow_status_history": SCHEMA_OAS,
    "correspondence": SCHEMA_OAS,
    "correspondence_dispositions": SCHEMA_OAS,
    "correspondence_status_history": SCHEMA_OAS,
    "correspondence_disposition_history": SCHEMA_OAS,
    # kms_toko_jam (9 tables)
    "knowledge_categories": SCHEMA_KMS,
    "knowledge_policies": SCHEMA_KMS,
    "knowledge_faqs": SCHEMA_KMS,
    "knowledge_articles": SCHEMA_KMS,
    "knowledge_videos": SCHEMA_KMS,
    "knowledge_case_studies": SCHEMA_KMS,
    "knowledge_attachments": SCHEMA_KMS,
    "knowledge_bookmarks": SCHEMA_KMS,
    "knowledge_versions": SCHEMA_KMS,
    # mis_toko_jam (5 tables)
    "mis_product_costs": SCHEMA_MIS,
    "mis_kpi_definitions": SCHEMA_MIS,
    "mis_kpi_targets": SCHEMA_MIS,
    "mis_daily_sales_summary": SCHEMA_MIS,
    "mis_product_daily_summary": SCHEMA_MIS,
    # iss_toko_jam (12 tables: DSS + ES)
    "iss_dss_scenarios": SCHEMA_ISS,
    "iss_dss_criteria": SCHEMA_ISS,
    "iss_dss_weight_sets": SCHEMA_ISS,
    "iss_dss_pairwise": SCHEMA_ISS,
    "iss_dss_weights": SCHEMA_ISS,
    "iss_dss_runs": SCHEMA_ISS,
    "iss_dss_results": SCHEMA_ISS,
    "iss_es_domains": SCHEMA_ISS,
    "iss_es_facts": SCHEMA_ISS,
    "iss_es_rules": SCHEMA_ISS,
    "iss_es_consultations": SCHEMA_ISS,
    "iss_es_results": SCHEMA_ISS,
    # eis_toko_jam (16 tables)
    "etl_runs": SCHEMA_EIS,
    "sales_daily_facts": SCHEMA_EIS,
    "product_daily_facts": SCHEMA_EIS,
    "inventory_snapshots": SCHEMA_EIS,
    "supplier_performance_snapshots": SCHEMA_EIS,
    "customer_rfm_snapshots": SCHEMA_EIS,
    "kpi_definitions": SCHEMA_EIS,
    "kpi_targets": SCHEMA_EIS,
    "kpi_snapshots": SCHEMA_EIS,
    "exception_rules": SCHEMA_EIS,
    "exceptions": SCHEMA_EIS,
    "forecasts": SCHEMA_EIS,
    "what_if_scenarios": SCHEMA_EIS,
    "what_if_assumptions": SCHEMA_EIS,
    "decision_logs": SCHEMA_EIS,
    "executive_briefings": SCHEMA_EIS,
}


def resolve_schema(table: str, explicit_schema: str | None = None) -> str:
    if explicit_schema:
        return explicit_schema
    return TABLE_SCHEMA_MAP.get(table, SCHEMA_TPS)


def db_headers(schema: str = SCHEMA_CORE, prefer: str | None = None) -> dict[str, str]:
    result = {
        "apikey": SUPABASE_SECRET_KEY,
        "Authorization": f"Bearer {SUPABASE_SECRET_KEY}",
        "Accept-Profile": schema,
        "Content-Profile": schema,
        "Content-Type": "application/json",
    }
    if prefer:
        result["Prefer"] = prefer
    return result


async def db_request(
    client: httpx.AsyncClient,
    method: str,
    table: str,
    *,
    schema: str | None = None,
    params: dict[str, str] | None = None,
    body: Any = None,
    prefer: str | None = None,
) -> list[dict[str, Any]]:
    target_schema = resolve_schema(table, schema)
    response = await client.request(
        method,
        f"{SUPABASE_URL}/rest/v1/{table}",
        headers=db_headers(schema=target_schema, prefer=prefer),
        params=params,
        json=body,
    )
    if response.status_code >= 400:
        raise RuntimeError(
            f"Supabase [{target_schema}.{table}] {method} error {response.status_code}: {response.text[:400]}"
        )
    if response.status_code == 204 or not response.text.strip():
        return []
    data = response.json()
    return data if isinstance(data, list) else [data]


async def db_upsert(
    client: httpx.AsyncClient,
    table: str,
    rows: list[dict[str, Any]],
    *,
    on_conflict: str,
    schema: str | None = None,
    chunk_size: int = 200,
) -> int:
    if not rows:
        return 0
    target_schema = resolve_schema(table, schema)
    total = 0
    for start in range(0, len(rows), chunk_size):
        chunk = rows[start : start + chunk_size]
        await db_request(
            client,
            "POST",
            table,
            schema=target_schema,
            params={"on_conflict": on_conflict},
            body=chunk,
            prefer="resolution=merge-duplicates,return=minimal",
        )
        total += len(chunk)
    return total
