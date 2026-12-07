from typing import Any

import httpx

from core.config import SCHEMA_ISS
from core.db import db_headers, db_request


def headers(prefer: str | None = None, schema: str = SCHEMA_ISS) -> dict[str, str]:
    return db_headers(schema=schema, prefer=prefer)


async def request(
    client: httpx.AsyncClient,
    method: str,
    table: str,
    *,
    schema: str | None = None,
    params: dict[str, str] | None = None,
    body: Any = None,
    prefer: str | None = None,
) -> list[dict[str, Any]]:
    return await db_request(
        client,
        method,
        table,
        schema=schema,
        params=params,
        body=body,
        prefer=prefer,
    )
