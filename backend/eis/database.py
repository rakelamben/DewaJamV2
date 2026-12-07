from typing import Any

import httpx

from core.config import SCHEMA_EIS
from core.db import db_headers, db_request, db_upsert, resolve_schema

EIS_SCHEMA = SCHEMA_EIS
OLTP_SCHEMA = "__AUTO_RESOLVE__"


def headers(schema: str = EIS_SCHEMA, prefer: str | None = None) -> dict[str, str]:
    return db_headers(schema=schema, prefer=prefer)


async def request(
    client: httpx.AsyncClient,
    method: str,
    table: str,
    *,
    schema: str = EIS_SCHEMA,
    params: dict[str, str] | None = None,
    body: Any = None,
    prefer: str | None = None,
) -> list[dict[str, Any]]:
    target_schema = resolve_schema(table) if schema == OLTP_SCHEMA else schema
    return await db_request(
        client,
        method,
        table,
        schema=target_schema,
        params=params,
        body=body,
        prefer=prefer,
    )


async def upsert_rows(
    client: httpx.AsyncClient,
    table: str,
    rows: list[dict[str, Any]],
    *,
    on_conflict: str,
    schema: str = EIS_SCHEMA,
    chunk_size: int = 200,
) -> int:
    target_schema = resolve_schema(table) if schema == OLTP_SCHEMA else schema
    return await db_upsert(
        client,
        table,
        rows,
        on_conflict=on_conflict,
        schema=target_schema,
        chunk_size=chunk_size,
    )
