import { ApiError } from "./api"
import type {
  EisAnalyticsResponse,
  EisBriefing,
  EisDecisionLog,
  EisEtlRun,
  EisExceptionItem,
  EisForecastItem,
  EisOverviewResponse,
  EisScorecardResponse,
  EisWhatIfScenario,
} from "./eis-types"

const apiUrl = import.meta.env.VITE_API_URL ?? "http://localhost:8000"

async function request<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiUrl}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers as Record<string, string> | undefined),
    },
  })
  if (!response.ok) {
    let detail = "Permintaan EIS gagal."
    try {
      detail = ((await response.json()) as { detail?: string }).detail ?? detail
    } catch {
      /* ignore */
    }
    throw new ApiError(detail, response.status)
  }
  return (await response.json()) as T
}

function qs(params: Record<string, string | boolean | undefined>) {
  const sp = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") sp.set(k, String(v))
  }
  const s = sp.toString()
  return s ? `?${s}` : ""
}

export function getEisOverview(
  token: string,
  params: { date_from?: string; date_to?: string; channel?: string }
) {
  return request<EisOverviewResponse>(token, `/api/eis/overview${qs(params)}`)
}

export function syncEisEtl(
  token: string,
  payload: {
    date_from?: string
    date_to?: string
    snapshot_date?: string
    run_kpi_refresh?: boolean
    run_exception_scan?: boolean
    run_rfm_snapshot?: boolean
  }
) {
  return request<Record<string, unknown>>(token, "/api/eis/etl/sync", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export function getEisEtlRuns(token: string) {
  return request<EisEtlRun[]>(token, "/api/eis/etl/runs")
}

export function getEisScorecard(
  token: string,
  params: {
    date_from?: string
    date_to?: string
    scope_type?: string
    scope_value?: string
    persist?: boolean
  }
) {
  return request<EisScorecardResponse>(token, `/api/eis/scorecard${qs(params)}`)
}

export function saveEisKpiTarget(
  token: string,
  payload: {
    kpi_id: string
    periode_tipe: "daily" | "weekly" | "monthly" | "quarterly" | "yearly"
    periode_mulai: string
    periode_selesai: string
    scope_type?: string
    scope_value?: string
    nilai_target: number
    nilai_peringatan?: number | null
    nilai_kritis?: number | null
  }
) {
  return request<Record<string, unknown>>(token, "/api/eis/kpi/targets", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export function getEisAnalytics(
  token: string,
  params: { date_from?: string; date_to?: string; category?: string; brand?: string }
) {
  return request<EisAnalyticsResponse>(token, `/api/eis/analytics${qs(params)}`)
}

export function getEisExceptions(
  token: string,
  params: { status?: string; severity?: string } = {}
) {
  return request<{ items: EisExceptionItem[]; rules: Array<Record<string, unknown>> }>(
    token,
    `/api/eis/exceptions${qs(params)}`
  )
}

export function scanEisExceptions(
  token: string,
  params: { date_from?: string; date_to?: string } = {}
) {
  return request<{ scanned_rules: number; new_or_updated: number }>(
    token,
    `/api/eis/exceptions/scan${qs(params)}`,
    { method: "POST" }
  )
}

export function updateEisExceptionStatus(
  token: string,
  exceptionId: string,
  status: "open" | "acknowledged" | "resolved" | "dismissed"
) {
  return request<EisExceptionItem>(token, `/api/eis/exceptions/${exceptionId}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  })
}

export function getEisForecasts(token: string) {
  return request<EisForecastItem[]>(token, "/api/eis/forecasts")
}

export function generateEisForecasts(
  token: string,
  payload: {
    metric_code: "EIS_TOTAL_REVENUE" | "EIS_GROSS_PROFIT" | "EIS_TRANSACTION_COUNT"
    periode_tipe: "monthly" | "quarterly"
    method: "moving_average" | "exponential_smoothing"
    periods_ahead?: number
    window?: number
    alpha?: number
    scope_type?: string
    scope_value?: string
  }
) {
  return request<{
    history: Array<{ periode_mulai: string; value: number }>
    forecasts: EisForecastItem[]
  }>(token, "/api/eis/forecasts/generate", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export function getEisWhatIfScenarios(token: string) {
  return request<EisWhatIfScenario[]>(token, "/api/eis/what-if")
}

export function createEisWhatIfScenario(
  token: string,
  payload: {
    kode: string
    nama: string
    deskripsi?: string
    periode_mulai: string
    periode_selesai: string
    assumptions: Array<{
      assumption_type: "price_change" | "discount_change" | "cost_change" | "quantity_change"
      product_id?: string | null
      kategori?: string | null
      nilai_persen?: number | null
      nilai_nominal?: number | null
      catatan?: string | null
    }>
  }
) {
  return request<EisWhatIfScenario & { simulation?: Record<string, unknown> }>(
    token,
    "/api/eis/what-if",
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  )
}

export function updateEisWhatIfStatus(
  token: string,
  scenarioId: string,
  status: "draft" | "calculated" | "approved" | "archived"
) {
  return request<EisWhatIfScenario>(token, `/api/eis/what-if/${scenarioId}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  })
}

export function getEisDecisions(token: string, status?: string) {
  return request<EisDecisionLog[]>(token, `/api/eis/decisions${qs({ status })}`)
}

export function createEisDecision(
  token: string,
  payload: {
    judul: string
    tanggal_keputusan?: string
    keputusan: string
    alasan?: string
    sumber_temuan?: string
    reference_table?: string
    reference_id?: string
    prioritas?: "low" | "normal" | "high" | "critical"
    tindak_lanjut?: string
    due_date?: string
  }
) {
  return request<EisDecisionLog>(token, "/api/eis/decisions", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export function updateEisDecision(
  token: string,
  decisionId: string,
  payload: {
    status?: "open" | "in_progress" | "completed" | "cancelled"
    prioritas?: "low" | "normal" | "high" | "critical"
    tindak_lanjut?: string
    due_date?: string
  }
) {
  return request<EisDecisionLog>(token, `/api/eis/decisions/${decisionId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  })
}

export function getEisBriefings(token: string) {
  return request<EisBriefing[]>(token, "/api/eis/briefings")
}

export function createEisBriefing(
  token: string,
  payload: {
    judul: string
    periode_mulai: string
    periode_selesai: string
    tipe_periode: "weekly" | "monthly" | "quarterly" | "yearly"
    ringkasan?: string
    auto_populate?: boolean
  }
) {
  return request<EisBriefing>(token, "/api/eis/briefings", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export function updateEisBriefingStatus(
  token: string,
  briefingId: string,
  status: "draft" | "published" | "archived"
) {
  return request<EisBriefing>(token, `/api/eis/briefings/${briefingId}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  })
}
