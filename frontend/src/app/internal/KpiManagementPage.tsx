/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react"
import {
  BarChart3Icon,
  CalendarRangeIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  TargetIcon,
  Trash2Icon,
} from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "cn"
import {
  deleteKpiPeriodTargets,
  getKpiPerformance,
  getKpiTargets,
  getKpis,
  upsertKpiPeriodTargets,
  type KpiPerformance,
  type KpiTarget,
} from "../../../lib/api"
import { formatStatusLabel, getStatusBadgeClass } from "../../../lib/formatters"
import { useAuth } from "../../auth/AuthContext"

type KpiDefinition = {
  kpi_id: string
  kode_kpi: string
  nama_kpi: string
  satuan: string
  arah_baik?: string
}

type PeriodGroup = {
  key: string
  periode_tipe: string
  periode_mulai: string
  periode_selesai: string
  catatan: string | null
  items: KpiTarget[]
}

const PERIOD_TYPE_LABELS: Record<string, string> = {
  daily: "Harian",
  weekly: "Mingguan",
  monthly: "Bulanan",
}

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

function formatKpiMetric(value: number | null, unit?: string): string {
  if (value === null || value === undefined) return "-"
  if (unit === "IDR") return `Rp ${Math.round(value).toLocaleString("id-ID")}`
  if (unit === "percent") return `${value.toLocaleString("id-ID")}%`
  return value.toLocaleString("id-ID")
}

export default function KpiManagementPage() {
  const { session, can } = useAuth()
  const canManage = can("mis.kpi.manage")

  const [activeTab, setActiveTab] = useState<"monitoring" | "targets">(
    "monitoring"
  )
  const [kpis, setKpis] = useState<KpiDefinition[]>([])
  const [targets, setTargets] = useState<KpiTarget[]>([])
  const [performance, setPerformance] = useState<KpiPerformance[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // Monitoring filter state
  const initialDates = getPresetDates("month")
  const [preset, setPreset] = useState<"7d" | "30d" | "month" | "custom">(
    "month"
  )
  const [monFrom, setMonFrom] = useState(initialDates.from)
  const [monTo, setMonTo] = useState(initialDates.to)

  // Batch Period Sheet state
  const [sheetOpen, setSheetOpen] = useState(false)
  const [editingGroupKey, setEditingGroupKey] = useState<string | null>(null)
  const [periodType, setPeriodType] = useState<"daily" | "weekly" | "monthly">(
    "monthly"
  )
  const [dateFrom, setDateFrom] = useState(initialDates.from)
  const [dateTo, setDateTo] = useState(() => {
    const now = new Date()
    return localIsoDate(new Date(now.getFullYear(), now.getMonth() + 1, 0))
  })
  const [note, setNote] = useState("")
  const [matrixInputs, setMatrixInputs] = useState<
    Record<string, { target: string; warning: string }>
  >({})

  // Delete Period Dialog state
  const [deleteTarget, setDeleteTarget] = useState<PeriodGroup | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    if (!session) return
    setLoading(true)
    try {
      const [kpiResponse, targetResponse, perfResponse] = await Promise.all([
        getKpis(session.access_token),
        getKpiTargets(session.access_token),
        getKpiPerformance(session.access_token, {
          date_from: monFrom,
          date_to: monTo,
        }),
      ])
      setKpis(kpiResponse.items as KpiDefinition[])
      setTargets(targetResponse.items)
      setPerformance(perfResponse.items)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Data KPI gagal dimuat."
      )
    } finally {
      setLoading(false)
    }
  }, [session, monFrom, monTo])

  useEffect(() => {
    void load()
  }, [load])

  const periodGroups = useMemo<PeriodGroup[]>(() => {
    const map = new Map<string, PeriodGroup>()
    for (const t of targets) {
      if (t.personnel_id) continue
      const key = `${t.periode_mulai}|${t.periode_selesai}|${t.periode_tipe}`
      let group = map.get(key)
      if (!group) {
        group = {
          key,
          periode_tipe: t.periode_tipe,
          periode_mulai: t.periode_mulai,
          periode_selesai: t.periode_selesai,
          catatan: t.catatan,
          items: [],
        }
        map.set(key, group)
      }
      if (!group.catatan && t.catatan) group.catatan = t.catatan
      group.items.push(t)
    }
    return Array.from(map.values()).sort((a, b) =>
      b.periode_mulai.localeCompare(a.periode_mulai)
    )
  }, [targets])

  function applyPreset(next: "7d" | "30d" | "month") {
    const dates = getPresetDates(next)
    setPreset(next)
    setMonFrom(dates.from)
    setMonTo(dates.to)
  }

  function openCreatePeriodSheet() {
    setEditingGroupKey(null)
    setPeriodType("monthly")
    const now = new Date()
    setDateFrom(localIsoDate(new Date(now.getFullYear(), now.getMonth(), 1)))
    setDateTo(localIsoDate(new Date(now.getFullYear(), now.getMonth() + 1, 0)))
    setNote("")
    const blank: Record<string, { target: string; warning: string }> = {}
    for (const kpi of kpis) {
      blank[kpi.kpi_id] = { target: "", warning: "" }
    }
    setMatrixInputs(blank)
    setSheetOpen(true)
  }

  function openEditPeriodSheet(group: PeriodGroup) {
    setEditingGroupKey(group.key)
    setPeriodType(
      (group.periode_tipe as "daily" | "weekly" | "monthly") || "monthly"
    )
    setDateFrom(group.periode_mulai)
    setDateTo(group.periode_selesai)
    setNote(group.catatan ?? "")
    const prefilled: Record<string, { target: string; warning: string }> = {}
    for (const kpi of kpis) {
      const match = group.items.find((i) => i.kpi_id === kpi.kpi_id)
      prefilled[kpi.kpi_id] = {
        target: match ? String(match.nilai_target) : "",
        warning:
          match && match.nilai_peringatan !== null
            ? String(match.nilai_peringatan)
            : "",
      }
    }
    setMatrixInputs(prefilled)
    setSheetOpen(true)
  }

  async function handleSavePeriod(event: FormEvent) {
    event.preventDefault()
    if (!session || !canManage) return

    const batchItems: Array<{
      kpi_id: string
      nilai_target: number
      nilai_peringatan: number | null
    }> = []

    for (const kpi of kpis) {
      const entry = matrixInputs[kpi.kpi_id]
      if (!entry || entry.target.trim() === "") continue
      const tVal = Number(entry.target)
      const wVal = entry.warning.trim() !== "" ? Number(entry.warning) : null
      if (!Number.isFinite(tVal) || tVal < 0) {
        toast.error(`Nilai target ${kpi.nama_kpi} tidak valid.`)
        return
      }
      if (wVal !== null) {
        if (!Number.isFinite(wVal) || wVal < 0) {
          toast.error(`Ambang peringatan ${kpi.nama_kpi} tidak valid.`)
          return
        }
        if (kpi.arah_baik === "lower" && wVal < tVal) {
          toast.error(
            `${kpi.nama_kpi}: semakin rendah semakin baik, jadi peringatan harus ≥ target.`
          )
          return
        }
        if (kpi.arah_baik !== "lower" && wVal > tVal) {
          toast.error(
            `${kpi.nama_kpi}: ambang peringatan tidak boleh melebihi target.`
          )
          return
        }
      }
      batchItems.push({
        kpi_id: kpi.kpi_id,
        nilai_target: tVal,
        nilai_peringatan: wVal,
      })
    }

    if (batchItems.length === 0) {
      toast.error("Isi minimal 1 metrik target KPI untuk periode ini.")
      return
    }

    setSaving(true)
    try {
      await upsertKpiPeriodTargets(session.access_token, {
        periode_tipe: periodType,
        periode_mulai: dateFrom,
        periode_selesai: dateTo,
        catatan: note.trim() || null,
        items: batchItems,
      })
      toast.success(
        `Target periode berhasil disimpan (${batchItems.length} metrik KPI).`
      )
      setSheetOpen(false)
      await load()
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Target periode gagal disimpan."
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleDeletePeriod() {
    if (!session || !deleteTarget) return
    setDeleting(true)
    try {
      await deleteKpiPeriodTargets(session.access_token, {
        periode_mulai: deleteTarget.periode_mulai,
        periode_selesai: deleteTarget.periode_selesai,
        periode_tipe: deleteTarget.periode_tipe,
      })
      toast.success("Target periode berhasil dihapus.")
      setDeleteTarget(null)
      await load()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal menghapus periode."
      )
    } finally {
      setDeleting(false)
    }
  }

  return (
    <main className="grid gap-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            KPI Management
          </h1>
          <p className="text-sm text-muted-foreground">
            Pantau realisasi KPI toko &amp; manajemen, dan kelola matriks target
            per periode.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
          {canManage && (
            <Button onClick={openCreatePeriodSheet}>
              <PlusIcon data-icon="inline-start" />
              Atur Target Periode
            </Button>
          )}
        </div>
      </div>

      {/* Segmented Tabs */}
      <ToggleGroup
        value={[activeTab]}
        onValueChange={(values) => {
          const next = values[0]
          if (next === "monitoring" || next === "targets") {
            setActiveTab(next)
          }
        }}
        variant="outline"
        className="justify-start"
      >
        <ToggleGroupItem value="monitoring">
          <BarChart3Icon data-icon="inline-start" />
          Monitoring Realisasi ({performance.length})
        </ToggleGroupItem>
        <ToggleGroupItem value="targets">
          <CalendarRangeIcon data-icon="inline-start" />
          Kelola Target Per Periode ({periodGroups.length})
        </ToggleGroupItem>
      </ToggleGroup>

      {/* Tab 1: Monitoring Realisasi */}
      {activeTab === "monitoring" && (
        <div className="grid gap-5">
          <Card>
            <CardContent className="flex flex-wrap items-end justify-between gap-3 p-4">
              <div className="flex flex-wrap items-end gap-2">
                <ToggleGroup
                  value={preset === "custom" ? [] : [preset]}
                  onValueChange={(values) => {
                    const next = values[0] as
                      | "7d"
                      | "30d"
                      | "month"
                      | undefined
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
                    value={monFrom}
                    onChange={(event) => {
                      setPreset("custom")
                      setMonFrom(event.target.value)
                    }}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">
                    Sampai
                  </label>
                  <Input
                    type="date"
                    value={monTo}
                    onChange={(event) => {
                      setPreset("custom")
                      setMonTo(event.target.value)
                    }}
                  />
                </div>
              </div>

              <Badge variant="secondary">Cakupan: Seluruh Toko &amp; Manajemen</Badge>
            </CardContent>
          </Card>

          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 5 }).map((_, index) => (
                <Skeleton key={index} className="h-44 w-full rounded-xl" />
              ))}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {performance.map((item) => {
                const pct =
                  item.achievement_percentage !== null
                    ? Math.min(
                        100,
                        Math.max(0, Math.round(item.achievement_percentage))
                      )
                    : null
                return (
                  <Card key={item.kpi_id}>
                    <CardContent className="grid gap-3 p-5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-medium text-muted-foreground">
                            {item.nama_kpi}
                          </p>
                          <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
                            {formatKpiMetric(item.actual, item.satuan)}
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className={getStatusBadgeClass(item.status)}
                        >
                          {formatStatusLabel(item.status)}
                        </Badge>
                      </div>

                      <div className="grid gap-1.5 text-xs text-muted-foreground">
                        <div className="flex items-center justify-between tabular-nums">
                          <span>
                            {item.arah_baik === "lower"
                              ? "Batas Maksimal"
                              : "Target Minimal"}
                          </span>
                          <span className="font-medium text-foreground">
                            {formatKpiMetric(item.target, item.satuan)}
                          </span>
                        </div>
                        {item.achievement_percentage !== null && (
                          <div className="flex items-center justify-between tabular-nums">
                            <span>Pencapaian</span>
                            <span className="font-medium text-foreground">
                              {item.achievement_percentage.toFixed(1)}%
                            </span>
                          </div>
                        )}
                        {item.variance !== null && (
                          <div className="flex items-center justify-between tabular-nums">
                            <span>Selisih (Variance)</span>
                            <span
                              className={cn(
                                "font-medium",
                                item.variance >= 0
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-destructive"
                              )}
                            >
                              {item.variance >= 0 ? "+" : ""}
                              {formatKpiMetric(item.variance, item.satuan)}
                            </span>
                          </div>
                        )}
                      </div>

                      {pct !== null && (
                        <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className={cn(
                              "h-full rounded-full transition-all",
                              item.status === "achieved"
                                ? "bg-emerald-500"
                                : item.status === "warning"
                                ? "bg-amber-500"
                                : "bg-primary"
                            )}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Kelola Target Per Periode */}
      {activeTab === "targets" && (
        <div className="grid gap-4">
          {loading ? (
            <div className="grid gap-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <Skeleton key={index} className="h-44 w-full rounded-xl" />
              ))}
            </div>
          ) : periodGroups.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <TargetIcon />
                </EmptyMedia>
                <EmptyTitle>Belum ada target periode</EmptyTitle>
                <EmptyDescription>
                  Tetapkan matriks target untuk seluruh metrik KPI dalam satu
                  periode sekaligus.
                </EmptyDescription>
              </EmptyHeader>
              {canManage && (
                <EmptyContent>
                  <Button size="sm" onClick={openCreatePeriodSheet}>
                    <PlusIcon data-icon="inline-start" />
                    Atur Target Periode
                  </Button>
                </EmptyContent>
              )}
            </Empty>
          ) : (
            periodGroups.map((group) => (
              <Card key={group.key}>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="text-base tabular-nums">
                      {group.periode_mulai} — {group.periode_selesai}
                    </CardTitle>
                    <Badge variant="outline">
                      {PERIOD_TYPE_LABELS[group.periode_tipe] ??
                        group.periode_tipe}
                    </Badge>
                    <Badge variant="secondary" className="tabular-nums">
                      {group.items.length} metrik
                    </Badge>
                  </div>
                  {canManage && (
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openEditPeriodSheet(group)}
                      >
                        <PencilIcon data-icon="inline-start" />
                        Edit Periode
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label="Hapus periode"
                        onClick={() => setDeleteTarget(group)}
                      >
                        <Trash2Icon className="size-4 text-destructive" />
                      </Button>
                    </div>
                  )}
                </CardHeader>
                <CardContent className="grid gap-3">
                  {group.catatan && (
                    <p className="text-xs text-muted-foreground">
                      Catatan: {group.catatan}
                    </p>
                  )}
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Indikator KPI</TableHead>
                        <TableHead>Arah Ideal</TableHead>
                        <TableHead className="text-right">Target</TableHead>
                        <TableHead className="text-right">
                          Ambang Peringatan
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {group.items.map((item) => {
                        const def = item.mis_kpi_definitions
                        return (
                          <TableRow key={item.target_id}>
                            <TableCell className="font-medium">
                              {def?.nama_kpi ?? "KPI"}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {def?.arah_baik === "lower"
                                ? "Lebih rendah lebih baik (≤)"
                                : "Lebih tinggi lebih baik (≥)"}
                            </TableCell>
                            <TableCell className="text-right font-semibold tabular-nums">
                              {formatKpiMetric(item.nilai_target, def?.satuan)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums text-muted-foreground">
                              {formatKpiMetric(
                                item.nilai_peringatan,
                                def?.satuan
                              )}
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {/* Right Sheet: Atur Target Periode (Batch Matrix) */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-lg"
        >
          <SheetHeader className="border-b px-6 py-4">
            <SheetTitle>
              {editingGroupKey
                ? "Edit Target Periode"
                : "Atur Target KPI Periode"}
            </SheetTitle>
            <SheetDescription>
              Tetapkan target seluruh metrik KPI toko &amp; manajemen untuk satu
              periode sekaligus.
            </SheetDescription>
          </SheetHeader>

          <form
            onSubmit={handleSavePeriod}
            className="flex min-h-0 flex-1 flex-col"
          >
            <ScrollArea className="min-h-0 flex-1">
              <div className="px-6 py-5">
                <FieldGroup>
                  <Field>
                    <FieldLabel>Tipe Periode</FieldLabel>
                    <Select
                      value={periodType}
                      onValueChange={(value) =>
                        setPeriodType(
                          (value as "daily" | "weekly" | "monthly") ?? "monthly"
                        )
                      }
                      disabled={Boolean(editingGroupKey)}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue>
                          {PERIOD_TYPE_LABELS[periodType] ?? "Bulanan"}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="daily">Harian</SelectItem>
                          <SelectItem value="weekly">Mingguan</SelectItem>
                          <SelectItem value="monthly">Bulanan</SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>

                  <div className="grid grid-cols-2 gap-3">
                    <Field>
                      <FieldLabel>Mulai</FieldLabel>
                      <Input
                        type="date"
                        value={dateFrom}
                        disabled={Boolean(editingGroupKey)}
                        onChange={(event) => setDateFrom(event.target.value)}
                        required
                      />
                    </Field>
                    <Field>
                      <FieldLabel>Selesai</FieldLabel>
                      <Input
                        type="date"
                        value={dateTo}
                        disabled={Boolean(editingGroupKey)}
                        onChange={(event) => setDateTo(event.target.value)}
                        required
                      />
                    </Field>
                  </div>

                  <div className="grid gap-3 pt-1">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">
                        Matriks Target Metrik KPI
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Kosongkan jika tidak ditargetkan
                      </span>
                    </div>

                    {kpis.map((kpi) => {
                      const entry = matrixInputs[kpi.kpi_id] ?? {
                        target: "",
                        warning: "",
                      }
                      const isLower = kpi.arah_baik === "lower"
                      const unitHint =
                        kpi.satuan === "IDR"
                          ? "Rp"
                          : kpi.satuan === "percent"
                          ? "%"
                          : "Unit"
                      return (
                        <div
                          key={kpi.kpi_id}
                          className="grid gap-2.5 rounded-xl border p-3.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-medium">
                              {kpi.nama_kpi}
                            </span>
                            <Badge variant="outline" className="text-xs">
                              {isLower ? "Maksimal (≤)" : "Minimal (≥)"} ·{" "}
                              {unitHint}
                            </Badge>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="mb-1 block text-xs text-muted-foreground">
                                Nilai Target
                              </label>
                              <Input
                                type="number"
                                min="0"
                                step="any"
                                placeholder={
                                  kpi.satuan === "IDR"
                                    ? "10000000"
                                    : kpi.satuan === "percent"
                                    ? isLower
                                      ? "5"
                                      : "35"
                                    : "20"
                                }
                                value={entry.target}
                                onChange={(event) =>
                                  setMatrixInputs((prev) => ({
                                    ...prev,
                                    [kpi.kpi_id]: {
                                      ...entry,
                                      target: event.target.value,
                                    },
                                  }))
                                }
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-xs text-muted-foreground">
                                Peringatan {isLower ? "(≥ target)" : "(≤ target)"}
                              </label>
                              <Input
                                type="number"
                                min="0"
                                step="any"
                                placeholder="Opsional"
                                value={entry.warning}
                                onChange={(event) =>
                                  setMatrixInputs((prev) => ({
                                    ...prev,
                                    [kpi.kpi_id]: {
                                      ...entry,
                                      warning: event.target.value,
                                    },
                                  }))
                                }
                              />
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <Field>
                    <FieldLabel>Catatan Periode (opsional)</FieldLabel>
                    <Textarea
                      className="min-h-20"
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                      placeholder="Contoh: Target operasional bulan Desember."
                    />
                  </Field>
                </FieldGroup>
              </div>
            </ScrollArea>

            <SheetFooter className="flex-row justify-end gap-2 border-t px-6 py-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setSheetOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Menyimpan..." : "Simpan Target Periode"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Delete Period Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Target Periode?</DialogTitle>
            <DialogDescription>
              Seluruh target KPI pada periode{" "}
              <strong>
                {deleteTarget?.periode_mulai} — {deleteTarget?.periode_selesai}
              </strong>{" "}
              akan dihapus.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleting}
              onClick={() => void handleDeletePeriod()}
            >
              {deleting ? "Menghapus..." : "Ya, Hapus"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  )
}
