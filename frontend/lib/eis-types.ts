export type EisEtlRun = {
  run_id: string
  date_from: string
  date_to: string
  snapshot_date: string
  status: "running" | "success" | "failed"
  summary: Record<string, number>
  error_message?: string | null
  started_at: string
  finished_at?: string | null
}

export type EisOverviewResponse = {
  period: { date_from: string; date_to: string; channel: string | null }
  last_etl: EisEtlRun | null
  inventory_snapshot_date: string | null
  summary: {
    total_revenue: number
    total_cost: number
    gross_profit: number
    gross_margin_pct: number
    revenue_growth_pct: number | null
    profit_growth_pct: number | null
    transactions: number
    cancelled_transactions: number
    items_sold: number
    average_order_value: number
    new_customers: number
    inventory_value: number
    low_stock_count: number
    out_of_stock_count: number
    open_exceptions_count: number
    critical_exceptions_count: number
    pending_workflows_count: number
    fulfillment_total: number
    fulfillment_completion_rate: number
  }
  daily_trend: Array<{ date: string; revenue: number; profit: number; transactions: number }>
  channels: Array<{ channel: string; revenue: number; profit: number; transactions: number }>
  fulfillment_mix: Array<{ method: string; count: number }>
  store_performance: Array<{ store: string; orders: number }>
  top_exceptions: EisExceptionItem[]
  active_decisions: EisDecisionLog[]
}

export type EisKpiItem = {
  kpi_id: string
  kode_kpi: string
  nama_kpi: string
  perspektif: "keuangan" | "pelanggan" | "proses_internal" | "pembelajaran_pertumbuhan"
  deskripsi: string | null
  satuan: string
  arah_baik: "higher" | "lower"
  rumus_deskripsi: string | null
  actual_value: number
  target_value: number | null
  warning_value: number | null
  critical_value: number | null
  achievement_pct: number | null
  variance: number | null
  status: "green" | "yellow" | "red" | "unknown"
  target_source: "eis" | "mis_fallback" | null
}

export type EisScorecardResponse = {
  period: { date_from: string; date_to: string }
  scope: { scope_type: string; scope_value: string }
  items: EisKpiItem[]
  targets: Array<Record<string, unknown>>
}

export type EisAnalyticsResponse = {
  period: { date_from: string; date_to: string }
  by_category: Array<{
    category: string
    quantity_sold: number
    revenue: number
    total_cost: number
    profit: number
    margin_pct: number
  }>
  by_brand: Array<{
    brand: string
    quantity_sold: number
    revenue: number
    total_cost: number
    profit: number
    margin_pct: number
  }>
  products: Array<{
    product_id: string
    product_name: string
    category: string
    brand: string
    quantity_sold: number
    revenue: number
    total_cost: number
    profit: number
    margin_pct: number
  }>
  negative_margin_products: Array<{
    product_id: string
    product_name: string
    revenue: number
    profit: number
    margin_pct: number
  }>
  inventory: {
    snapshot_date: string | null
    total_value: number
    total_units: number
    items: Array<{
      product_id: string
      product_name: string
      category: string | null
      brand: string | null
      stock_quantity: number
      minimum_stock: number
      reorder_point: number
      unit_cost: number
      inventory_value: number
      stock_status: "normal" | "low" | "out"
    }>
  }
  suppliers: {
    snapshot_date: string | null
    items: Array<{
      supplier_id: string
      supplier_name: string
      purchase_order_count: number
      quantity_ordered: number
      quantity_received: number
      quantity_damaged: number
      fill_rate_percent: number
      defect_rate_percent: number
      on_time_rate_percent: number
    }>
  }
  rfm: {
    snapshot_date: string | null
    segments: Array<{ segment: string; customers: number; total_monetary: number }>
    top_customers: Array<{
      customer_id: string
      customer_name: string
      recency_days: number
      frequency_count: number
      monetary_total: number
      r_score: number
      f_score: number
      m_score: number
      segment: string
    }>
  }
}

export type EisExceptionItem = {
  exception_id: string
  rule_id: string | null
  detected_at: string
  severity: "info" | "warning" | "critical"
  title: string
  description: string
  reference_table: string | null
  reference_id: string | null
  context: Record<string, unknown>
  status: "open" | "acknowledged" | "resolved" | "dismissed"
}

export type EisForecastItem = {
  forecast_id?: string
  metric_code: string
  metric_name: string
  periode_tipe: "monthly" | "quarterly"
  periode_mulai: string
  periode_selesai: string
  method: "moving_average" | "exponential_smoothing"
  scope_type?: string
  scope_value?: string
  forecast_value: number
  lower_bound: number | null
  upper_bound: number | null
  actual_value?: number | null
  generated_at?: string
}

export type EisWhatIfScenario = {
  scenario_id: string
  kode: string
  nama: string
  deskripsi: string | null
  periode_mulai: string
  periode_selesai: string
  status: "draft" | "calculated" | "approved" | "archived"
  base_revenue: number | null
  base_cost: number | null
  base_profit: number | null
  projected_revenue: number | null
  projected_cost: number | null
  projected_profit: number | null
  assumptions: Array<{
    assumption_id?: string
    assumption_type: "price_change" | "discount_change" | "cost_change" | "quantity_change"
    product_id?: string | null
    kategori?: string | null
    nilai_persen?: number | null
    nilai_nominal?: number | null
    catatan?: string | null
  }>
  created_at: string
}

export type EisDecisionLog = {
  decision_id: string
  judul: string
  tanggal_keputusan: string
  keputusan: string
  alasan: string | null
  sumber_temuan: string | null
  reference_table: string | null
  reference_id: string | null
  prioritas: "low" | "normal" | "high" | "critical"
  status: "open" | "in_progress" | "completed" | "cancelled"
  tindak_lanjut: string | null
  due_date: string | null
  completed_at: string | null
  created_at: string
}

export type EisBriefing = {
  briefing_id: string
  judul: string
  periode_mulai: string
  periode_selesai: string
  tipe_periode: "weekly" | "monthly" | "quarterly" | "yearly"
  ringkasan: string | null
  highlights: string[]
  risks: string[]
  recommendations: string[]
  status: "draft" | "published" | "archived"
  created_at: string
  published_at: string | null
}
