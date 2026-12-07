/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useState } from "react"
import { Link } from "react-router"
import {
  ArrowRightIcon,
  BookmarkIcon,
  BookOpenIcon,
  CalendarClockIcon,
  ClockIcon,
  DownloadIcon,
  EyeIcon,
  FileTextIcon,
  GitPullRequestIcon,
  MailIcon,
  RefreshCwIcon,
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
import {
  exportMisOperationsKmsReport,
  getMisOperationsKmsReport,
  type MisOperationsKmsReport,
} from "../../../lib/api"
import {
  formatKnowledgeTypeLabel,
  formatRoleLabel,
  getKnowledgeTypeBadgeClass,
} from "../../../lib/formatters"
import { useAuth } from "../../auth/AuthContext"

function localIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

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

export default function OperationsKmsReportPage() {
  const { session, can } = useAuth()
  const initialDates = getPresetDates("30d")

  const [activeTab, setActiveTab] = useState<"oas" | "kms">("oas")
  const [preset, setPreset] = useState<"7d" | "30d" | "month" | "custom">("30d")
  const [dateFrom, setDateFrom] = useState(initialDates.from)
  const [dateTo, setDateTo] = useState(initialDates.to)
  const [data, setData] = useState<MisOperationsKmsReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)

  const load = useCallback(async () => {
    if (!session) return
    setLoading(true)
    try {
      setData(
        await getMisOperationsKmsReport(session.access_token, {
          date_from: dateFrom,
          date_to: dateTo,
        })
      )
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Laporan OAS & KMS gagal dimuat."
      )
    } finally {
      setLoading(false)
    }
  }, [session, dateFrom, dateTo])

  useEffect(() => {
    void load()
  }, [load])

  function applyPreset(next: "7d" | "30d" | "month") {
    const dates = getPresetDates(next)
    setPreset(next)
    setDateFrom(dates.from)
    setDateTo(dates.to)
  }

  async function handleExport() {
    if (!session) return
    setExporting(true)
    try {
      const blob = await exportMisOperationsKmsReport(
        session.access_token,
        activeTab,
        { date_from: dateFrom, date_to: dateTo }
      )
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = `mis-${activeTab}-report-${dateFrom}-${dateTo}.csv`
      link.click()
      URL.revokeObjectURL(url)
      toast.success("Laporan CSV berhasil diunduh.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Export gagal.")
    } finally {
      setExporting(false)
    }
  }

  return (
    <main className="grid gap-6 p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Operations &amp; KMS Report
          </h1>
          <p className="text-sm text-muted-foreground">
            Pemantauan kedisiplinan shift, kinerja administrasi OAS, dan adopsi
            Knowledge Management System (KMS).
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

          <Button
            variant="outline"
            onClick={() => void load()}
            disabled={loading}
          >
            <RefreshCwIcon
              data-icon="inline-start"
              className={cn(loading && "animate-spin")}
            />
            Refresh
          </Button>
          {can("mis.report.export") && (
            <Button
              variant="outline"
              onClick={() => void handleExport()}
              disabled={exporting}
            >
              <DownloadIcon data-icon="inline-start" />
              {exporting ? "Mengekspor..." : "Export CSV"}
            </Button>
          )}
        </div>
      </div>

      {/* Segmented Tabs */}
      <ToggleGroup
        value={[activeTab]}
        onValueChange={(values) => {
          const next = values[0]
          if (next === "oas" || next === "kms") setActiveTab(next)
        }}
        variant="outline"
        className="justify-start"
      >
        <ToggleGroupItem value="oas">
          <CalendarClockIcon data-icon="inline-start" />
          OAS &amp; Shift
        </ToggleGroupItem>
        <ToggleGroupItem value="kms">
          <BookOpenIcon data-icon="inline-start" />
          Adopsi KMS
        </ToggleGroupItem>
      </ToggleGroup>

      {loading && !data ? (
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 w-full rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      ) : (
        data &&
        (activeTab === "oas" ? (
          <div className="grid gap-6">
            {/* 4 KPI Cards OAS */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardContent className="flex items-start gap-3 p-5">
                  <div className="rounded-lg bg-emerald-500/15 p-2.5 text-emerald-700 dark:text-emerald-400">
                    <CalendarClockIcon className="size-5" />
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">
                      Tingkat Kehadiran Shift
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums">
                      {data.oas.shifts.attendance_rate_pct !== null
                        ? `${data.oas.shifts.attendance_rate_pct}%`
                        : "-"}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                      {data.oas.shifts.hadir} hadir dari {data.oas.shifts.total}{" "}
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
                    <p className="mt-1 text-2xl font-semibold tabular-nums">
                      {data.oas.workflows.pending}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                      {data.oas.workflows.approved_or_done} selesai ·{" "}
                      {data.oas.workflows.rejected} ditolak
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-start gap-3 p-5">
                  <div className="rounded-lg bg-sky-500/15 p-2.5 text-sky-700 dark:text-sky-400">
                    <ClockIcon className="size-5" />
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">
                      Rata-rata SLA Approval
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums">
                      {data.oas.workflows.avg_sla_hours !== null
                        ? `${data.oas.workflows.avg_sla_hours} jam`
                        : "-"}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Waktu tunggu keputusan Manager
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-start gap-3 p-5">
                  <div className="rounded-lg bg-violet-500/15 p-2.5 text-violet-700 dark:text-violet-400">
                    <MailIcon className="size-5" />
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">
                      Disposisi Surat
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums">
                      {data.oas.correspondence.dispositions_done}/
                      {data.oas.correspondence.dispositions_total}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                      {data.oas.correspondence.dispositions_open} terbuka ·{" "}
                      {data.oas.correspondence.dispositions_overdue} terlambat
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Staff Attendance Table */}
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CardTitle>Rekap Kehadiran Shift per Staf</CardTitle>
                  <Badge variant="secondary" className="tabular-nums">
                    {data.oas.shifts.staff_attendance.length}
                  </Badge>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  render={<Link to="/internal/oas/personnel" />}
                >
                  Kelola Jadwal Shift
                  <ArrowRightIcon data-icon="inline-end" />
                </Button>
              </CardHeader>
              <CardContent>
                {data.oas.shifts.staff_attendance.length === 0 ? (
                  <Empty className="border">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <CalendarClockIcon />
                      </EmptyMedia>
                      <EmptyTitle>Belum ada data shift pada periode ini</EmptyTitle>
                      <EmptyDescription>
                        Jadwal shift staf akan direkap otomatis di sini.
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Nama Staf</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead className="text-right">Total Shift</TableHead>
                        <TableHead className="text-right">Hadir</TableHead>
                        <TableHead className="text-right">Terjadwal</TableHead>
                        <TableHead className="text-right">Izin</TableHead>
                        <TableHead className="text-right">Alpha</TableHead>
                        <TableHead className="text-right">Total Jam</TableHead>
                        <TableHead className="text-right">Kehadiran</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.oas.shifts.staff_attendance.map((row) => (
                        <TableRow key={row.personnel_id}>
                          <TableCell className="font-medium">
                            {row.nama}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">
                              {formatRoleLabel(row.role)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {row.total_shifts}
                          </TableCell>
                          <TableCell className="text-right font-medium text-emerald-700 tabular-nums dark:text-emerald-400">
                            {row.hadir}
                          </TableCell>
                          <TableCell className="text-right tabular-nums text-muted-foreground">
                            {row.terjadwal}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {row.izin}
                          </TableCell>
                          <TableCell className="text-right tabular-nums text-destructive">
                            {row.alpha}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {row.total_hours} jam
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {row.attendance_rate_pct !== null ? (
                              <Badge
                                variant="outline"
                                className={
                                  row.attendance_rate_pct >= 90
                                    ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                                    : row.attendance_rate_pct >= 75
                                    ? "border-amber-500/35 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                                    : "border-rose-500/35 bg-rose-500/15 text-rose-800 dark:text-rose-300"
                                }
                              >
                                {row.attendance_rate_pct}%
                              </Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                Terjadwal
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>
        ) : (
          <div className="grid gap-6">
            {/* 4 KPI Cards KMS */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardContent className="flex items-start gap-3 p-5">
                  <div className="rounded-lg bg-emerald-500/15 p-2.5 text-emerald-700 dark:text-emerald-400">
                    <BookOpenIcon className="size-5" />
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">
                      Konten Terbit
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums">
                      {data.kms.summary.published_count}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                      Dari {data.kms.summary.total_items} total konten
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-start gap-3 p-5">
                  <div className="rounded-lg bg-amber-500/15 p-2.5 text-amber-700 dark:text-amber-400">
                    <FileTextIcon className="size-5" />
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">
                      Draf / Usang (&gt;90h)
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums">
                      {data.kms.summary.draft_count +
                        data.kms.summary.stale_count}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                      {data.kms.summary.draft_count} draf ·{" "}
                      {data.kms.summary.stale_count} usang
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-start gap-3 p-5">
                  <div className="rounded-lg bg-sky-500/15 p-2.5 text-sky-700 dark:text-sky-400">
                    <EyeIcon className="size-5" />
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">
                      Total Dilihat (Views)
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums">
                      {data.kms.summary.total_views.toLocaleString("id-ID")}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Akumulasi pembacaan staf
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-start gap-3 p-5">
                  <div className="rounded-lg bg-violet-500/15 p-2.5 text-violet-700 dark:text-violet-400">
                    <BookmarkIcon className="size-5" />
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">
                      Total Bookmark
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums">
                      {data.kms.summary.total_bookmarks.toLocaleString("id-ID")}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Konten disimpan oleh tim
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* By Type Table */}
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                <CardTitle>Distribusi per Jenis Konten KMS</CardTitle>
                <Button
                  size="sm"
                  variant="outline"
                  render={<Link to="/internal/kms/manage" />}
                >
                  Kelola Knowledge
                  <ArrowRightIcon data-icon="inline-end" />
                </Button>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Jenis Konten</TableHead>
                      <TableHead className="text-right">Terbit</TableHead>
                      <TableHead className="text-right">Draf</TableHead>
                      <TableHead className="text-right">Total Views</TableHead>
                      <TableHead className="text-right">Bookmark</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.kms.by_type.map((row) => (
                      <TableRow key={row.tipe}>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={getKnowledgeTypeBadgeClass(row.tipe)}
                          >
                            {formatKnowledgeTypeLabel(row.tipe)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {row.published}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-muted-foreground">
                          {row.draft}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {row.views.toLocaleString("id-ID")}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {row.bookmarks.toLocaleString("id-ID")}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            {/* Top Items */}
            <Card>
              <CardHeader>
                <CardTitle>Konten KMS Paling Diminati</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Judul Konten</TableHead>
                      <TableHead>Jenis</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Views</TableHead>
                      <TableHead className="text-right">Bookmark</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.kms.top_items.map((item) => (
                      <TableRow key={item.item_id}>
                        <TableCell className="font-medium">
                          {item.judul}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={getKnowledgeTypeBadgeClass(item.tipe)}
                          >
                            {formatKnowledgeTypeLabel(item.tipe)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              item.is_published ? "secondary" : "outline"
                            }
                          >
                            {item.is_published ? "Terbit" : "Draf"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {item.view_count}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {item.bookmark_count}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            render={
                              <Link
                                to={`/internal/kms/${item.tipe}/${item.item_id}`}
                              />
                            }
                          >
                            Buka
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        ))
      )}
    </main>
  )
}
