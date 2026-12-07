import { useCallback, useEffect, useMemo, useState } from "react"
import { Link } from "react-router"
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  DatabaseZapIcon,
  RefreshCwIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "cn"
import { Bar } from "../../../components/charts/bar"
import { BarChart } from "../../../components/charts/bar-chart"
import { BarXAxis } from "../../../components/charts/bar-x-axis"
import { Grid } from "../../../components/charts/grid"
import { Line, LineChart } from "../../../components/charts/line-chart"
import { ChartTooltip } from "../../../components/charts/tooltip/chart-tooltip"
import { XAxis } from "../../../components/charts/x-axis"
import {
  formatPriorityLabel,
  formatSeverityLabel,
  formatStatusLabel,
  formatTitleCase,
  getPriorityBadgeClass,
  getSeverityBadgeClass,
  getStatusBadgeClass,
} from "../../../../lib/formatters"
import { getEisOverview, syncEisEtl } from "../../../../lib/eis-api"
import type { EisOverviewResponse } from "../../../../lib/eis-types"
import { useAuth } from "../../../auth/AuthContext"

const isoDate = (d: Date) => d.toISOString().slice(0, 10)
const money = (v: number) => `Rp ${Math.round(v).toLocaleString("id-ID")}`
const today = new Date()
const defaultFrom = new Date(today.getTime() - 29 * 24 * 60 * 60 * 1000)

const CHANNEL_LABELS: Record<string, string> = {
  all: "Semua Channel",
  pos: "POS Kasir",
  marketplace: "Marketplace",
}

export default function EisOverviewPage() {
  const { session, can } = useAuth()
  const canSyncEtl = can("eis.etl.run")
  const [dateFrom, setDateFrom] = useState(isoDate(defaultFrom))
  const [dateTo, setDateTo] = useState(isoDate(today))
  const [preset, setPreset] = useState<string>("30")
  const [channel, setChannel] = useState("all")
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
        channel: channel === "all" ? undefined : channel,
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
    setPreset(String(days))
    setDateFrom(isoDate(start))
    setDateTo(isoDate(end))
  }

  const dailySeries = useMemo(
    () =>
      (data?.daily_trend ?? []).map((row) => ({
        ...row,
        date: new Date(`${row.date}T00:00:00`),
      })),
    [data]
  )

  const channelChartData = useMemo(
    () =>
      (data?.channels ?? []).map((row) => ({
        ...row,
        channelLabel: CHANNEL_LABELS[row.channel.toLowerCase()] ?? formatTitleCase(row.channel),
      })),
    [data]
  )

  const s = data?.summary

  return (
    <main className="grid gap-6 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-5">
        <div className="max-w-2xl space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
              Executive Command Center
            </h1>
            {data?.last_etl ? (
              <Badge
                variant="outline"
                className={cn("font-medium", getStatusBadgeClass(data.last_etl.status))}
              >
                ETL {formatStatusLabel(data.last_etl.status)}
              </Badge>
            ) : (
              !loading && (
                <Badge variant="outline" className="border-amber-500/35 bg-amber-500/15 text-amber-800 dark:text-amber-300">
                  Belum Disinkronkan
                </Badge>
              )
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            Ringkasan strategis kinerja keuangan, nilai aset persediaan, pemenuhan pesanan,
            exception kritis, dan tindak lanjut keputusan eksekutif Dewa Jam.
          </p>
          <p className="text-xs text-muted-foreground">
            Sinkronisasi ETL terakhir:{" "}
            <span className="font-medium text-foreground">
              {data?.last_etl?.finished_at
                ? new Date(data.last_etl.finished_at).toLocaleString("id-ID")
                : "Belum pernah disinkronkan"}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div className="grid gap-1">
            <label htmlFor="eis-from" className="text-xs text-muted-foreground">
              Mulai
            </label>
            <Input
              id="eis-from"
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setPreset("")
                setDateFrom(e.target.value)
              }}
              className="h-9"
            />
          </div>
          <div className="grid gap-1">
            <label htmlFor="eis-to" className="text-xs text-muted-foreground">
              Sampai
            </label>
            <Input
              id="eis-to"
              type="date"
              value={dateTo}
              onChange={(e) => {
                setPreset("")
                setDateTo(e.target.value)
              }}
              className="h-9"
            />
          </div>
          <div className="grid gap-1">
            <span className="text-xs text-muted-foreground">Channel</span>
            <Select value={channel} onValueChange={(v) => v && setChannel(v)}>
              <SelectTrigger className="h-9 w-40">
                <SelectValue>{CHANNEL_LABELS[channel] ?? "Semua Channel"}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="all">Semua Channel</SelectItem>
                  <SelectItem value="pos">POS Kasir</SelectItem>
                  <SelectItem value="marketplace">Marketplace</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
          <Button type="button" variant="outline" onClick={() => void load()} disabled={loading}>
            <RefreshCwIcon data-icon="inline-start" className={loading ? "animate-spin" : ""} />
            Terapkan
          </Button>
          {canSyncEtl && (
            <Button type="button" onClick={() => void handleSync()} disabled={syncing}>
              <DatabaseZapIcon data-icon="inline-start" />
              {syncing ? "Menyinkronkan..." : "Sinkronkan Data EIS"}
            </Button>
          )}
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">Preset Periode:</span>
        <ToggleGroup
          value={preset ? [preset] : []}
          onValueChange={(vals) => {
            const picked = vals[0]
            if (picked) applyPreset(Number(picked))
          }}
        >
          <ToggleGroupItem value="7">7 Hari</ToggleGroupItem>
          <ToggleGroupItem value="30">30 Hari</ToggleGroupItem>
          <ToggleGroupItem value="90">90 Hari</ToggleGroupItem>
          <ToggleGroupItem value="365">365 Hari</ToggleGroupItem>
        </ToggleGroup>
      </div>

      {!loading && !error && !data?.last_etl && canSyncEtl && (
        <Alert>
          <DatabaseZapIcon />
          <AlertTitle>Data Mart EIS Belum Disinkronkan</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>
              Jalankan sinkronisasi ETL agar fakta penjualan, snapshot stok, KPI Balanced Scorecard,
              dan deteksi exception langsung terisi dari data operasional terbaru.
            </span>
            <Button type="button" size="sm" onClick={() => void handleSync()} disabled={syncing}>
              {syncing ? "Menyinkronkan..." : "Sinkronkan Sekarang"}
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {loading && !data ? (
        <section aria-label="Memuat Executive Overview" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i}>
              <CardContent className="grid gap-2 pt-6">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-7 w-40" />
                <Skeleton className="h-3 w-32" />
              </CardContent>
            </Card>
          ))}
        </section>
      ) : error ? (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle>Gagal Memuat Executive Overview</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-4">
            <span>{error}</span>
            <Button type="button" size="sm" variant="outline" onClick={() => void load()}>
              Coba Lagi
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <>
          <section aria-label="Ringkasan KPI Eksekutif" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Total Pendapatan</CardDescription>
                <CardTitle className="text-2xl tabular-nums">
                  {money(s?.total_revenue ?? 0)}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {s?.revenue_growth_pct !== null && s?.revenue_growth_pct !== undefined
                  ? `Pertumbuhan ${s.revenue_growth_pct >= 0 ? "+" : ""}${s.revenue_growth_pct.toFixed(1)}% vs periode lalu`
                  : `${s?.transactions ?? 0} transaksi berhasil`}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Gross Profit &amp; Margin</CardDescription>
                <CardTitle className="text-2xl tabular-nums">
                  {money(s?.gross_profit ?? 0)}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground tabular-nums">
                Margin {(s?.gross_margin_pct ?? 0).toFixed(1)}% · AOV {money(s?.average_order_value ?? 0)}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Nilai Aset Persediaan</CardDescription>
                <CardTitle className="text-2xl tabular-nums">
                  {money(s?.inventory_value ?? 0)}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground tabular-nums">
                {s?.out_of_stock_count ?? 0} SKU habis · {s?.low_stock_count ?? 0} SKU stok rendah
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Exception &amp; Fulfillment</CardDescription>
                <CardTitle className="text-2xl tabular-nums">
                  {s?.critical_exceptions_count ?? 0} Kritis / {s?.open_exceptions_count ?? 0} Aktif
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground tabular-nums">
                Fulfillment {(s?.fulfillment_completion_rate ?? 0).toFixed(1)}% · {s?.pending_workflows_count ?? 0} workflow pending
              </CardContent>
            </Card>
          </section>

          <section className="grid gap-6 xl:grid-cols-3" aria-label="Grafik tren dan komposisi channel">
            <Card className="xl:col-span-2">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base">Tren Pendapatan &amp; Gross Profit Harian</CardTitle>
                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full bg-[var(--chart-1)]" />
                    Pendapatan
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full bg-[var(--chart-2)]" />
                    Gross Profit
                  </span>
                </div>
              </CardHeader>
              <CardContent>
                {dailySeries.length === 0 ? (
                  <Empty className="border py-8">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <DatabaseZapIcon />
                      </EmptyMedia>
                      <EmptyTitle>Belum Ada Fakta Penjualan</EmptyTitle>
                      <EmptyDescription>
                        {canSyncEtl
                          ? "Klik Sinkronkan Data EIS di kanan atas untuk menarik data transaksi terbaru."
                          : "Belum ada fakta penjualan pada periode yang dipilih."}
                      </EmptyDescription>
                    </EmptyHeader>
                    {canSyncEtl && (
                      <EmptyContent>
                        <Button type="button" size="sm" onClick={() => void handleSync()} disabled={syncing}>
                          Sinkronkan Data EIS
                        </Button>
                      </EmptyContent>
                    )}
                  </Empty>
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
                {channelChartData.length === 0 ? (
                  <p className="py-10 text-center text-sm text-muted-foreground">
                    Belum ada data channel pada periode ini.
                  </p>
                ) : (
                  <BarChart data={channelChartData} xDataKey="channelLabel" barWidth={64} className="min-h-72">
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
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle className="text-base">Exception Aktif Terbaru</CardTitle>
                <Button
                  size="sm"
                  variant="ghost"
                  render={<Link to="/internal/eis/exceptions" />}
                >
                  Lihat Semua
                  <ArrowRightIcon data-icon="inline-end" />
                </Button>
              </CardHeader>
              <CardContent className="grid gap-2.5">
                {(data?.top_exceptions ?? []).length === 0 ? (
                  <p className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
                    Tidak ada exception aktif saat ini.
                  </p>
                ) : (
                  data!.top_exceptions.map((exc) => (
                    <div key={exc.exception_id} className="rounded-md border p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <Badge
                          variant="outline"
                          className={cn("font-medium", getSeverityBadgeClass(exc.severity))}
                        >
                          {formatSeverityLabel(exc.severity)}
                        </Badge>
                        <span className="text-[11px] text-muted-foreground">
                          {formatStatusLabel(exc.status)}
                        </span>
                      </div>
                      <p className="mt-1.5 font-medium text-foreground">{exc.title}</p>
                      <p className="mt-0.5 text-muted-foreground">{exc.description}</p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle className="text-base">Decision Log Berjalan</CardTitle>
                <Button
                  size="sm"
                  variant="ghost"
                  render={<Link to="/internal/eis/decisions" />}
                >
                  Kelola
                  <ArrowRightIcon data-icon="inline-end" />
                </Button>
              </CardHeader>
              <CardContent className="grid gap-2.5">
                {(data?.active_decisions ?? []).length === 0 ? (
                  <p className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
                    Belum ada keputusan eksekutif yang terbuka.
                  </p>
                ) : (
                  data!.active_decisions.map((dec) => (
                    <div key={dec.decision_id} className="rounded-md border p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <Badge
                          variant="outline"
                          className={cn("font-medium", getPriorityBadgeClass(dec.prioritas))}
                        >
                          {formatPriorityLabel(dec.prioritas)}
                        </Badge>
                        <span className="text-[11px] text-muted-foreground tabular-nums">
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
                <CardTitle className="text-base">Fulfillment, Cabang &amp; Pintasan Modul</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 text-xs">
                <div className="grid gap-1.5">
                  <p className="font-medium text-muted-foreground">Metode Fulfillment</p>
                  {(data?.fulfillment_mix ?? []).length === 0 ? (
                    <p className="text-muted-foreground">Belum ada transaksi fulfillment pada periode ini.</p>
                  ) : (
                    data!.fulfillment_mix.map((f) => (
                      <div key={f.method} className="flex justify-between rounded-md border px-2.5 py-1.5">
                        <span>{formatTitleCase(f.method)}</span>
                        <span className="font-semibold tabular-nums">{f.count} pesanan</span>
                      </div>
                    ))
                  )}
                </div>

                {(data?.store_performance ?? []).length > 0 && (
                  <div className="grid gap-1.5">
                    <p className="font-medium text-muted-foreground">Pesanan per Cabang</p>
                    {data!.store_performance.map((st) => (
                      <div key={st.store} className="flex justify-between rounded-md border px-2.5 py-1.5">
                        <span>{st.store}</span>
                        <span className="font-semibold tabular-nums">{st.orders}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid gap-2 border-t pt-3">
                  <p className="font-medium text-muted-foreground">Sinergi DSS &amp; Sistem Pakar</p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      render={<Link to="/internal/es/MGR_KPI_DIAGNOSTIC" />}
                    >
                      Diagnosa KPI (ES)
                    </Button>
                    <Button size="sm" variant="outline" render={<Link to="/internal/dss" />}>
                      Ranking DSS
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      render={<Link to="/internal/eis/scorecard" />}
                    >
                      Balanced Scorecard
                    </Button>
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
