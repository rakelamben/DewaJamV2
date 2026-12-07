import { useCallback, useEffect, useMemo, useState } from "react"
import { Link } from "react-router"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { LineChart, Line } from "../../../components/charts/line-chart"
import { BarChart } from "../../../components/charts/bar-chart"
import { Bar } from "../../../components/charts/bar"
import { BarXAxis } from "../../../components/charts/bar-x-axis"
import { XAxis } from "../../../components/charts/x-axis"
import { Grid } from "../../../components/charts/grid"
import { ChartTooltip } from "../../../components/charts/tooltip/chart-tooltip"
import { useAuth } from "../../../auth/AuthContext"
import { getEisOverview, syncEisEtl } from "../../../../lib/eis-api"
import type { EisOverviewResponse } from "../../../../lib/eis-types"
import { formatPriorityLabel, formatSeverityLabel, formatStatusLabel, formatTitleCase } from "../../../../lib/formatters"
import { toast } from "sonner"

const isoDate = (d: Date) => d.toISOString().slice(0, 10)
const money = (v: number) => `Rp ${Math.round(v).toLocaleString("id-ID")}`
const today = new Date()
const defaultFrom = new Date(today.getTime() - 29 * 24 * 60 * 60 * 1000)

export default function EisOverviewPage() {
  const { session, can } = useAuth()
  const canSyncEtl = can("eis.etl.run")
  const [dateFrom, setDateFrom] = useState(isoDate(defaultFrom))
  const [dateTo, setDateTo] = useState(isoDate(today))
  const [channel, setChannel] = useState("")
  const [data, setData] = useState<EisOverviewResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!session) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await getEisOverview(session.access_token, {
        date_from: dateFrom,
        date_to: dateTo,
        channel: channel || undefined,
      })
      setData(res)
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal memuat Executive Overview EIS."
      setError(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }, [session, dateFrom, dateTo, channel])

  useEffect(() => {
    void load()
  }, [load])

  async function handleSync() {
    if (!session) return
    setSyncing(true)
    try {
      await syncEisEtl(session.access_token, {
        date_from: dateFrom,
        date_to: dateTo,
        run_kpi_refresh: true,
        run_exception_scan: true,
        run_rfm_snapshot: true,
      })
      toast.success("Sinkronisasi ETL EIS, KPI, dan Exception selesai.")
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sinkronisasi ETL EIS gagal.")
    } finally {
      setSyncing(false)
    }
  }

  function applyPreset(days: number) {
    const end = new Date()
    const start = new Date(end.getTime() - (days - 1) * 24 * 60 * 60 * 1000)
    setDateFrom(isoDate(start))
    setDateTo(isoDate(end))
  }

  const dailySeries = useMemo(
    () => (data?.daily_trend ?? []).map((row) => ({ ...row, date: new Date(`${row.date}T00:00:00`) })),
    [data]
  )
  const s = data?.summary

  return (
    <main className="grid gap-6 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-5">
        <div className="max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
            EIS / Executive Information System
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight md:text-3xl">
            Executive Command Center
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Ringkasan strategis kinerja keuangan, nilai persediaan, pemenuhan pesanan, exception kritis,
            dan tindak lanjut keputusan eksekutif Dewa Jam.
          </p>
          <p className="mt-2 font-mono text-xs text-muted-foreground">
            Sinkronisasi ETL terakhir:{" "}
            {data?.last_etl?.finished_at
              ? `${new Date(data.last_etl.finished_at).toLocaleString("id-ID")} (${formatStatusLabel(data.last_etl.status)})`
              : "Belum pernah disinkronkan"}
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label htmlFor="eis-from" className="mb-1 block text-xs text-muted-foreground">
              Mulai
            </label>
            <Input
              id="eis-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-10"
            />
          </div>
          <div>
            <label htmlFor="eis-to" className="mb-1 block text-xs text-muted-foreground">
              Sampai
            </label>
            <Input
              id="eis-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-10"
            />
          </div>
          <div>
            <label htmlFor="eis-channel" className="mb-1 block text-xs text-muted-foreground">
              Channel
            </label>
            <select
              id="eis-channel"
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              className="h-10 rounded-md border bg-background px-3 text-sm"
            >
              <option value="">Semua Channel</option>
              <option value="pos">POS</option>
              <option value="marketplace">Marketplace</option>
            </select>
          </div>
          <Button type="button" variant="outline" onClick={() => void load()} disabled={loading} className="min-h-10">
            Terapkan
          </Button>
          {canSyncEtl && (
            <Button type="button" onClick={() => void handleSync()} disabled={syncing} className="min-h-10">
              {syncing ? "Menyinkronkan ETL..." : "Sinkronkan Data EIS"}
            </Button>
          )}
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">Preset Periode:</span>
        <Button type="button" size="sm" variant="ghost" onClick={() => applyPreset(7)}>
          7 Hari
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => applyPreset(30)}>
          30 Hari
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => applyPreset(90)}>
          90 Hari (Kuartal)
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => applyPreset(365)}>
          365 Hari
        </Button>
      </div>

      {loading && !data ? (
        <section aria-label="Memuat Executive Overview" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i}>
              <CardContent className="grid gap-2 p-6">
                <div className="h-4 w-28 animate-pulse rounded bg-muted" />
                <div className="h-7 w-40 animate-pulse rounded bg-muted" />
                <div className="h-3 w-32 animate-pulse rounded bg-muted" />
              </CardContent>
            </Card>
          ))}
        </section>
      ) : error ? (
        <section aria-live="polite">
          <Card className="border-destructive/40 bg-destructive/5">
            <CardHeader>
              <CardTitle className="text-base text-destructive">Gagal Memuat Executive Overview</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center justify-between gap-4 text-sm">
              <p className="text-muted-foreground">{error}</p>
              <Button type="button" variant="outline" onClick={() => void load()}>
                Coba Lagi
              </Button>
            </CardContent>
          </Card>
        </section>
      ) : (
        <>
          <section aria-label="Ringkasan KPI Eksekutif" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="border-foreground/25">
              <CardContent className="pt-6">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Total Pendapatan
                </p>
                <p className="mt-2 font-mono text-2xl font-semibold">{money(s?.total_revenue ?? 0)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {s?.revenue_growth_pct !== null && s?.revenue_growth_pct !== undefined
                    ? `Pertumbuhan ${s.revenue_growth_pct >= 0 ? "+" : ""}${s.revenue_growth_pct.toFixed(1)}% vs periode lalu`
                    : `${s?.transactions ?? 0} transaksi berhasil`}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Gross Profit & Margin
                </p>
                <p className="mt-2 font-mono text-2xl font-semibold">{money(s?.gross_profit ?? 0)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Margin {(s?.gross_margin_pct ?? 0).toFixed(1)}% | AOV {money(s?.average_order_value ?? 0)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Nilai Aset Persediaan
                </p>
                <p className="mt-2 font-mono text-2xl font-semibold">{money(s?.inventory_value ?? 0)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {s?.out_of_stock_count ?? 0} SKU habis | {s?.low_stock_count ?? 0} SKU stok rendah
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Exception & Fulfillment
                </p>
                <p className="mt-2 font-mono text-2xl font-semibold">
                  {s?.critical_exceptions_count ?? 0} Kritis / {s?.open_exceptions_count ?? 0} Aktif
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Fulfillment {(s?.fulfillment_completion_rate ?? 0).toFixed(1)}% | {s?.pending_workflows_count ?? 0} workflow pending
                </p>
              </CardContent>
            </Card>
          </section>

          <section className="grid gap-6 xl:grid-cols-3" aria-label="Grafik tren dan komposisi channel">
            <Card className="xl:col-span-2">
              <CardHeader>
                <CardTitle className="text-base">Tren Pendapatan & Gross Profit Harian</CardTitle>
              </CardHeader>
              <CardContent>
                {dailySeries.length === 0 ? (
                  <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
                    {canSyncEtl ? (
                      <>
                        Belum ada fakta penjualan pada periode ini. Klik tombol{" "}
                        <strong className="text-foreground">Sinkronkan Data EIS</strong> di atas untuk menarik data dari MIS.
                      </>
                    ) : (
                      "Belum ada fakta penjualan pada periode ini."
                    )}
                  </div>
                ) : (
                  <LineChart data={dailySeries} xDataKey="date" className="min-h-72">
                    <Grid horizontal />
                    <Line dataKey="revenue" stroke="var(--chart-1)" />
                    <Line dataKey="profit" stroke="var(--chart-2)" />
                    <XAxis />
                    <ChartTooltip />
                  </LineChart>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Kontribusi Pendapatan per Channel</CardTitle>
              </CardHeader>
              <CardContent>
                {(data?.channels ?? []).length === 0 ? (
                  <p className="py-10 text-center text-sm text-muted-foreground">
                    Belum ada data channel.
                  </p>
                ) : (
                  <BarChart data={data?.channels ?? []} xDataKey="channel" className="min-h-72">
                    <Grid horizontal />
                    <Bar dataKey="revenue" fill="var(--chart-1)" lineCap="round" />
                    <BarXAxis />
                    <ChartTooltip />
                  </BarChart>
                )}
              </CardContent>
            </Card>
          </section>

          <section className="grid gap-6 lg:grid-cols-3" aria-label="Sorotan lintas modul dan fulfillment">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">Exception Aktif Terbaru</CardTitle>
                <Link to="/internal/eis/exceptions" className="text-xs underline">
                  Lihat Semua
                </Link>
              </CardHeader>
              <CardContent className="grid gap-2.5">
                {(data?.top_exceptions ?? []).length === 0 ? (
                  <p className="rounded border border-dashed p-4 text-center text-xs text-muted-foreground">
                    Tidak ada exception aktif saat ini.
                  </p>
                ) : (
                  data!.top_exceptions.map((exc) => (
                    <div key={exc.exception_id} className="rounded-md border p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant={exc.severity === "critical" ? "destructive" : "outline"}>
                          {formatSeverityLabel(exc.severity)}
                        </Badge>
                        <span className="text-[11px] text-muted-foreground">{formatStatusLabel(exc.status)}</span>
                      </div>
                      <p className="mt-1.5 font-medium text-foreground">{exc.title}</p>
                      <p className="mt-0.5 text-muted-foreground">{exc.description}</p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">Decision Log Berjalan</CardTitle>
                <Link to="/internal/eis/decisions" className="text-xs underline">
                  Kelola Keputusan
                </Link>
              </CardHeader>
              <CardContent className="grid gap-2.5">
                {(data?.active_decisions ?? []).length === 0 ? (
                  <p className="rounded border border-dashed p-4 text-center text-xs text-muted-foreground">
                    Belum ada keputusan eksekutif yang terbuka.
                  </p>
                ) : (
                  data!.active_decisions.map((dec) => (
                    <div key={dec.decision_id} className="rounded-md border p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="secondary">{formatPriorityLabel(dec.prioritas)}</Badge>
                        <span className="text-[11px] text-muted-foreground">
                          {dec.due_date ? `Tenggat: ${dec.due_date}` : formatStatusLabel(dec.status)}
                        </span>
                      </div>
                      <p className="mt-1.5 font-medium text-foreground">{dec.judul}</p>
                      <p className="mt-0.5 line-clamp-2 text-muted-foreground">{dec.keputusan}</p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Fulfillment, Cabang & Pintasan Lintas Modul</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 text-xs">
                <div className="grid gap-1.5">
                  <p className="font-mono uppercase text-muted-foreground">Metode Fulfillment</p>
                  {(data?.fulfillment_mix ?? []).length === 0 ? (
                    <p className="text-muted-foreground">Belum ada transaksi fulfillment pada periode ini.</p>
                  ) : (
                    data!.fulfillment_mix.map((f) => (
                      <div key={f.method} className="flex justify-between rounded border px-2.5 py-1.5">
                        <span>{formatTitleCase(f.method)}</span>
                        <span className="font-mono font-semibold">{f.count} pesanan</span>
                      </div>
                    ))
                  )}
                </div>

                {(data?.store_performance ?? []).length > 0 && (
                  <div className="grid gap-1.5">
                    <p className="font-mono uppercase text-muted-foreground">Pesanan per Cabang</p>
                    {data!.store_performance.map((st) => (
                      <div key={st.store} className="flex justify-between rounded border px-2.5 py-1.5">
                        <span>{st.store}</span>
                        <span className="font-mono font-semibold">{st.orders}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid gap-2 border-t pt-3">
                  <p className="font-mono uppercase text-muted-foreground">Sinergi DSS & Sistem Pakar</p>
                  <div className="flex flex-wrap gap-2">
                    <Link to="/internal/es/MGR_KPI_DIAGNOSTIC">
                      <Button type="button" size="sm" variant="outline">
                        Diagnosa KPI (ES)
                      </Button>
                    </Link>
                    <Link to="/internal/dss">
                      <Button type="button" size="sm" variant="outline">
                        Ranking DSS
                      </Button>
                    </Link>
                    <Link to="/internal/eis/scorecard">
                      <Button type="button" size="sm" variant="secondary">
                        Balanced Scorecard
                      </Button>
                    </Link>
                  </div>
                </div>
              </CardContent>
            </Card>
          </section>
        </>
      )}
    </main>
  )
}
