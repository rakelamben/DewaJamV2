/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useMemo, useState } from "react"
import { Link } from "react-router"
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  BookOpenIcon,
  CalendarClockIcon,
  DatabaseZapIcon,
  DollarSignIcon,
  GitPullRequestIcon,
  MailIcon,
  PercentIcon,
  RefreshCwIcon,
  ShoppingBagIcon,
  TrendingUpIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Empty,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "cn"
import { Bar } from "../../components/charts/bar"
import { BarChart } from "../../components/charts/bar-chart"
import { BarXAxis } from "../../components/charts/bar-x-axis"
import { BarYAxis } from "../../components/charts/bar-y-axis"
import { Grid } from "../../components/charts/grid"
import { Line, LineChart } from "../../components/charts/line-chart"
import { PieCenter } from "../../components/charts/pie-center"
import { PieChart } from "../../components/charts/pie-chart"
import { PieSlice } from "../../components/charts/pie-slice"
import { ChartTooltip } from "../../components/charts/tooltip/chart-tooltip"
import { XAxis } from "../../components/charts/x-axis"
import { KpiGrid } from "../../../components/mis/KpiGrid"
import {
  getMisDashboard,
  getMisOperationsKmsReport,
  syncMisData,
  type MisDashboard,
  type MisOperationsKmsReport,
} from "../../../lib/api"
import { formatStatusLabel, getStatusBadgeClass } from "../../../lib/formatters"
import { useAuth } from "../../auth/AuthContext"

function localIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

const CHANNEL_LABELS: Record<string, string> = {
  all: "Semua Channel",
  pos: "POS Kasir",
  marketplace: "Marketplace",
  inplace: "Di Toko",
}

const money = (value: number) =>
  `Rp ${Math.round(value).toLocaleString("id-ID")}`

function getPresetDates(preset: "7d" | "30d" | "month"): {
  from: string
  to: string
} {
  const now = new Date()
  const to = localIsoDate(now)
  if (preset === "7d") {
    const start = new Date(now)
    start.setDate(start.getDate() - 6)
    return { from: localIsoDate(start), to }
  }
  if (preset === "month") {
    const start = new Date(now.getFullYear(), now.getMonth(), 1)
    return { from: localIsoDate(start), to }
  }
  const start = new Date(now)
  start.setDate(start.getDate() - 29)
  return { from: localIsoDate(start), to }
}

export default function DashboardPage() {
  const { session, can } = useAuth()
  const canViewWarehouse = can("tps.warehouse.view")

  const initialDates = getPresetDates("30d")
  const [preset, setPreset] = useState<"7d" | "30d" | "month" | "custom">("30d")
  const [dateFrom, setDateFrom] = useState(initialDates.from)
  const [dateTo, setDateTo] = useState(initialDates.to)
  const [channel, setChannel] = useState("all")
  const [dashboard, setDashboard] = useState<MisDashboard | null>(null)
  const [opsKms, setOpsKms] = useState<MisOperationsKmsReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)

  const load = useCallback(async () => {
    if (!session) return
    setLoading(true)
    try {
      const [dash, okms] = await Promise.all([
        getMisDashboard(session.access_token, {
          date_from: dateFrom,
          date_to: dateTo,
          channel: channel === "all" ? undefined : channel,
        }),
        getMisOperationsKmsReport(session.access_token, {
          date_from: dateFrom,
          date_to: dateTo,
        }).catch(() => null),
      ])
      setDashboard(dash)
      setOpsKms(okms)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Dashboard MIS gagal dimuat."
      )
    } finally {
      setLoading(false)
    }
  }, [session, dateFrom, dateTo, channel])

  useEffect(() => {
    void load()
  }, [load])

  function applyPreset(next: "7d" | "30d" | "month") {
    const dates = getPresetDates(next)
    setPreset(next)
    setDateFrom(dates.from)
    setDateTo(dates.to)
  }

  async function handleSync() {
    if (!session) return
    setSyncing(true)
    try {
      const res = await syncMisData(session.access_token, {
        date_from: dateFrom,
        date_to: dateTo,
      })
      toast.success(
        `Sinkronisasi selesai (${res.daily_rows_synced} ringkasan harian, ${res.product_rows_synced} ringkasan produk).`
      )
      await load()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Sinkronisasi MIS gagal."
      )
    } finally {
      setSyncing(false)
    }
  }

  const daily = useMemo(() => {
    const byDate = new Map(
      (dashboard?.daily || []).map((row) => [row.date, row])
    )
    const start = new Date(`${dateFrom}T00:00:00`)
    const end = new Date(`${dateTo}T00:00:00`)
    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      start > end
    ) {
      return (dashboard?.daily || []).map((row) => ({
        ...row,
        date: new Date(`${row.date}T00:00:00`),
      }))
    }
    const filled: Array<{
      date: Date
      revenue: number
      profit: number
      transactions: number
      items: number
    }> = []
    const cur = new Date(start)
    let guard = 0
    while (cur <= end && guard < 370) {
      const key = localIsoDate(cur)
      const existing = byDate.get(key)
      filled.push({
        date: new Date(`${key}T00:00:00`),
        revenue: existing?.revenue ?? 0,
        profit: existing?.profit ?? 0,
        transactions: existing?.transactions ?? 0,
        items: existing?.items ?? 0,
      })
      cur.setDate(cur.getDate() + 1)
      guard += 1
    }
    return filled
  }, [dashboard, dateFrom, dateTo])

  const channelData = useMemo(
    () =>
      (dashboard?.channels || []).map((row) => ({
        ...row,
        channel: CHANNEL_LABELS[row.channel] ?? row.channel,
      })),
    [dashboard]
  )

  const statusData = useMemo(
    () =>
      (dashboard?.statuses || []).map((row, index) => ({
        label: formatStatusLabel(row.status),
        value: row.count,
        color: `var(--chart-${(index % 5) + 1})`,
      })),
    [dashboard]
  )

  const topProducts = dashboard?.top_products || []
  const kpis = dashboard?.kpis
  const comp = dashboard?.comparison

  const renderDeltaBadge = (pct?: number | null) => {
    if (pct === null || pct === undefined) return null
    const positive = pct >= 0
    return (
      <Badge
        variant="outline"
        className={cn(
          "ml-auto text-xs tabular-nums",
          positive
            ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
            : "border-rose-500/35 bg-rose-500/15 text-rose-800 dark:text-rose-300"
        )}
      >
        {positive ? "+" : ""}
        {pct.toFixed(1)}%
      </Badge>
    )
  }

  return (
    <main className="grid gap-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            MIS Dashboard
          </h1>
          <p className="text-sm text-muted-foreground">
            Ringkasan penjualan, profit, channel, dan kesehatan persediaan.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <ToggleGroup
            value={preset === "custom" ? [] : [preset]}
            onValueChange={(values) => {
              const next = values[0] as "7d" | "30d" | "month" | undefined
              if (next) applyPreset(next)
            }}
            variant="outline"
          >
            <ToggleGroupItem value="7d">7 Hari</ToggleGroupItem>
            <ToggleGroupItem value="30d">30 Hari</ToggleGroupItem>
            <ToggleGroupItem value="month">Bulan Ini</ToggleGroupItem>
          </ToggleGroup>

          <div>
            <label className="mb-1 block text-xs text-muted-foreground">
              Mulai
            </label>
            <Input
              type="date"
              value={dateFrom}
              onChange={(event) => {
                setPreset("custom")
                setDateFrom(event.target.value)
              }}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">
              Sampai
            </label>
            <Input
              type="date"
              value={dateTo}
              onChange={(event) => {
                setPreset("custom")
                setDateTo(event.target.value)
              }}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">
              Channel
            </label>
            <Select
              value={channel}
              onValueChange={(value) => setChannel(value ?? "all")}
            >
              <SelectTrigger className="w-40">
                <SelectValue>
                  {CHANNEL_LABELS[channel] ?? "Semua Channel"}
                </SelectValue>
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

          <Button
            variant="outline"
            onClick={() => void handleSync()}
            disabled={syncing || loading}
          >
            <DatabaseZapIcon data-icon="inline-start" />
            {syncing ? "Menyinkronkan..." : "Sinkronkan Data"}
          </Button>
          <Button onClick={() => void load()} disabled={loading}>
            <RefreshCwIcon
              data-icon="inline-start"
              className={cn(loading && "animate-spin")}
            />
            Refresh
          </Button>
        </div>
      </div>

      {can("mis.kpi.view") && <KpiGrid dateFrom={dateFrom} dateTo={dateTo} />}

      {loading && !dashboard ? (
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-28 w-full rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-72 w-full rounded-xl" />
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="flex items-start gap-3 p-5">
                <div className="rounded-lg bg-primary/10 p-2.5 text-primary">
                  <DollarSignIcon className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm text-muted-foreground">
                      Total Pendapatan
                    </p>
                    {renderDeltaBadge(comp?.revenue_pct)}
                  </div>
                  <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums">
                    {money(kpis?.revenue || 0)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {dashboard?.period.date_from} s.d. {dashboard?.period.date_to}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex items-start gap-3 p-5">
                <div className="rounded-lg bg-emerald-500/15 p-2.5 text-emerald-700 dark:text-emerald-400">
                  <PercentIcon className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm text-muted-foreground">Gross Profit</p>
                    {renderDeltaBadge(comp?.profit_pct)}
                  </div>
                  <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums">
                    {money(kpis?.profit || 0)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                    Margin {(kpis?.margin || 0).toFixed(1)}%
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex items-start gap-3 p-5">
                <div className="rounded-lg bg-sky-500/15 p-2.5 text-sky-700 dark:text-sky-400">
                  <ShoppingBagIcon className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm text-muted-foreground">Transaksi</p>
                    {renderDeltaBadge(comp?.transactions_pct)}
                  </div>
                  <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums">
                    {(kpis?.transactions || 0).toLocaleString("id-ID")}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                    {(kpis?.items || 0).toLocaleString("id-ID")} item terjual
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex items-start gap-3 p-5">
                <div className="rounded-lg bg-violet-500/15 p-2.5 text-violet-700 dark:text-violet-400">
                  <TrendingUpIcon className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm text-muted-foreground">
                      Rata-rata Transaksi
                    </p>
                    {renderDeltaBadge(comp?.average_transaction_pct)}
                  </div>
                  <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums">
                    {money(kpis?.average_transaction || 0)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                    {(kpis?.unique_customers || 0).toLocaleString("id-ID")}{" "}
                    pelanggan unik
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                <CardTitle>Tren Pendapatan dan Laba Kotor</CardTitle>
                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <i
                      className="inline-block size-2.5 rounded-full"
                      style={{ background: "var(--chart-1)" }}
                    />
                    Pendapatan
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <i
                      className="inline-block size-2.5 rounded-full"
                      style={{ background: "var(--chart-2)" }}
                    />
                    Laba Kotor
                  </span>
                </div>
              </CardHeader>
              <CardContent>
                <LineChart
                  data={daily}
                  xDataKey="date"
                  status={loading ? "loading" : "ready"}
                  className="min-h-72"
                >
                  <Grid horizontal />
                  <Line dataKey="revenue" stroke="var(--chart-1)" />
                  <Line dataKey="profit" stroke="var(--chart-2)" />
                  <XAxis />
                  <ChartTooltip />
                </LineChart>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Status Transaksi</CardTitle>
              </CardHeader>
              <CardContent className="grid place-items-center gap-4">
                <PieChart data={statusData} innerRadius={72} size={230}>
                  {statusData.map((_, index) => (
                    <PieSlice key={index} index={index} />
                  ))}
                  <PieCenter defaultLabel="Transaksi" />
                </PieChart>
                <div className="flex flex-wrap justify-center gap-3 text-xs text-muted-foreground">
                  {statusData.map((row) => (
                    <span key={row.label} className="tabular-nums">
                      <i
                        className="mr-1.5 inline-block size-2.5 rounded-full"
                        style={{ background: row.color }}
                      />
                      {row.label}: {row.value}
                    </span>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Pendapatan per Channel</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4">
                <BarChart
                  data={channelData}
                  xDataKey="channel"
                  barWidth={64}
                  margin={{ top: 20, right: 20, bottom: 36, left: 20 }}
                  className="min-h-64"
                >
                  <Grid horizontal />
                  <Bar
                    dataKey="revenue"
                    fill="var(--chart-1)"
                    lineCap="round"
                  />
                  <BarXAxis />
                  <ChartTooltip />
                </BarChart>
                {channelData.length > 0 && (
                  <div className="flex flex-wrap justify-center gap-4 text-xs text-muted-foreground">
                    {channelData.map((row) => (
                      <span key={row.channel} className="tabular-nums">
                        <strong className="font-medium text-foreground">
                          {row.channel}:
                        </strong>{" "}
                        {money(row.revenue)} ({row.transactions} transaksi)
                      </span>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Top 10 Produk Berdasarkan Pendapatan</CardTitle>
              </CardHeader>
              <CardContent>
                <BarChart
                  data={topProducts}
                  xDataKey="name"
                  orientation="horizontal"
                  margin={{ top: 16, right: 24, bottom: 24, left: 170 }}
                  className="min-h-72"
                >
                  <Grid horizontal />
                  <Bar
                    dataKey="revenue"
                    fill="var(--chart-3)"
                    lineCap="round"
                  />
                  <BarYAxis />
                  <ChartTooltip />
                </BarChart>
              </CardContent>
            </Card>
          </div>

          {opsKms && (
            <section className="grid gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold tracking-tight">
                  Kesehatan Operasional (OAS &amp; KMS)
                </h2>
                <Button
                  size="sm"
                  variant="outline"
                  render={<Link to="/internal/mis/operations" />}
                >
                  Lihat Laporan Detail
                  <ArrowRightIcon data-icon="inline-end" />
                </Button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card>
                  <CardContent className="flex items-start gap-3 p-5">
                    <div className="rounded-lg bg-emerald-500/15 p-2.5 text-emerald-700 dark:text-emerald-400">
                      <CalendarClockIcon className="size-5" />
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">
                        Kehadiran Shift
                      </p>
                      <p className="mt-1 text-xl font-semibold tabular-nums">
                        {opsKms.oas.shifts.attendance_rate_pct !== null
                          ? `${opsKms.oas.shifts.attendance_rate_pct}%`
                          : "-"}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                        {opsKms.oas.shifts.hadir} hadir / {opsKms.oas.shifts.total}{" "}
                        shift
                      </p>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="flex items-start gap-3 p-5">
                    <div className="rounded-lg bg-amber-500/15 p-2.5 text-amber-700 dark:text-amber-400">
                      <GitPullRequestIcon className="size-5" />
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">
                        Workflow Menunggu
                      </p>
                      <p className="mt-1 text-xl font-semibold tabular-nums">
                        {opsKms.oas.workflows.pending}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                        {opsKms.oas.workflows.approved_or_done} selesai
                      </p>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="flex items-start gap-3 p-5">
                    <div className="rounded-lg bg-sky-500/15 p-2.5 text-sky-700 dark:text-sky-400">
                      <MailIcon className="size-5" />
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">
                        Disposisi Terbuka
                      </p>
                      <p className="mt-1 text-xl font-semibold tabular-nums">
                        {opsKms.oas.correspondence.dispositions_open}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                        {opsKms.oas.correspondence.dispositions_overdue}{" "}
                        terlambat
                      </p>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="flex items-start gap-3 p-5">
                    <div className="rounded-lg bg-violet-500/15 p-2.5 text-violet-700 dark:text-violet-400">
                      <BookOpenIcon className="size-5" />
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">
                        KMS Terbit &amp; Bookmark
                      </p>
                      <p className="mt-1 text-xl font-semibold tabular-nums">
                        {opsKms.kms.summary.published_count} konten
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                        {opsKms.kms.summary.total_bookmarks} bookmark ·{" "}
                        {opsKms.kms.summary.total_views} views
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </section>
          )}

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CardTitle>Stok Kritis &amp; Perlu Restok</CardTitle>
                <Badge variant="secondary" className="tabular-nums">
                  {dashboard?.low_stock?.length ?? 0}
                </Badge>
              </div>
              {canViewWarehouse && (
                <Button
                  size="sm"
                  variant="outline"
                  render={<Link to="/internal/tps/warehouse" />}
                >
                  Buka Warehouse
                  <ArrowRightIcon data-icon="inline-end" />
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {(dashboard?.low_stock || []).length === 0 ? (
                <Empty className="border">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <AlertTriangleIcon />
                    </EmptyMedia>
                    <EmptyTitle>Stok gudang dalam kondisi aman</EmptyTitle>
                    <EmptyDescription>
                      Tidak ada produk dengan stok di bawah batas minimum / ROP.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Produk</TableHead>
                      <TableHead>Kategori</TableHead>
                      <TableHead className="text-right">Stok</TableHead>
                      <TableHead className="text-right">Batas ROP</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {dashboard?.low_stock.map((row) => {
                      const statusKey =
                        row.stok <= 0 ? "out_of_stock" : "low_stock"
                      return (
                        <TableRow key={row.product_id}>
                          <TableCell className="font-medium">
                            {row.nama_barang}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {row.kategori || "-"}
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums text-destructive">
                            {row.stok}
                          </TableCell>
                          <TableCell className="text-right tabular-nums text-muted-foreground">
                            {row.stock_threshold}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={getStatusBadgeClass(statusKey)}
                            >
                              {formatStatusLabel(statusKey)}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <p className="text-right text-xs text-muted-foreground">
            Diperbarui:{" "}
            {dashboard?.generated_at
              ? new Date(dashboard.generated_at).toLocaleString("id-ID")
              : "-"}
          </p>
        </>
      )}
    </main>
  )
}
