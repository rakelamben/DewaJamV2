from typing import Any

import httpx

from config import SUPABASE_SECRET_KEY, SUPABASE_URL

EIS_SCHEMA = "eis_toko_jam"
OLTP_SCHEMA = "toko_jam"


def headers(schema: str = EIS_SCHEMA, prefer: str | None = None) -> dict[str, str]:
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
    response = await client.request(
        method,
        f"{SUPABASE_URL}/rest/v1/{table}",
        headers=headers(schema=schema, prefer=prefer),
        params=params,
        json=body,
    )
    if response.status_code >= 400:
        raise RuntimeError(
            f"Supabase [{schema}.{table}] error {response.status_code}: {response.text[:350]}"
        )
    if response.status_code == 204 or not response.text.strip():
        return []
    data = response.json()
    return data if isinstance(data, list) else [data]


async def upsert_rows(
    client: httpx.AsyncClient,
    table: str,
    rows: list[dict[str, Any]],
    *,
    on_conflict: str,
    schema: str = EIS_SCHEMA,
    chunk_size: int = 200,
) -> int:
    if not rows:
        return 0
    total = 0
    for start in range(0, len(rows), chunk_size):
        chunk = rows[start : start + chunk_size]
        await request(
            client,
            "POST",
            table,
            schema=schema,
            params={"on_conflict": on_conflict},
            body=chunk,
            prefer="resolution=merge-duplicates,return=minimal",
        )
        total += len(chunk)
    return total
