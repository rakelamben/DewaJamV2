import { useCallback, useEffect, useMemo, useState } from "react"
import { AlertTriangleIcon, ArrowDownIcon, ArrowUpIcon, RefreshCwIcon, SaveIcon, TargetIcon } from "lucide-react"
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
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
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
import { cn } from "cn"
import {
  formatPerspectiveLabel,
  formatStatusLabel,
  getStatusBadgeClass,
} from "../../../../lib/formatters"
import { getEisScorecard, saveEisKpiTarget } from "../../../../lib/eis-api"
import type { EisKpiItem, EisScorecardResponse } from "../../../../lib/eis-types"
import { useAuth } from "../../../auth/AuthContext"

const isoDate = (d: Date) => d.toISOString().slice(0, 10)
const now = new Date()
const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

const perspectiveMeta: Record<string, { title: string; subtitle: string }> = {
  keuangan: {
    title: "Perspektif Keuangan",
    subtitle: "Pendapatan, laba kotor, margin, transaksi, dan nilai rata-rata pesanan.",
  },
  pelanggan: {
    title: "Perspektif Pelanggan",
    subtitle: "Akuisisi pelanggan baru, repeat purchase rate, dan ketuntasan fulfillment.",
  },
  proses_internal: {
    title: "Perspektif Proses Internal",
    subtitle: "Ketersediaan stok, stockout rate, dan kinerja fill rate supplier.",
  },
  pembelajaran_pertumbuhan: {
    title: "Perspektif Pembelajaran & Pertumbuhan",
    subtitle: "Kedisiplinan kehadiran shift dan ketuntasan eksekusi keputusan strategis.",
  },
}

const PERIOD_LABELS: Record<string, string> = {
  monthly: "Bulanan (Monthly)",
  quarterly: "Kuartalan (Quarterly)",
  yearly: "Tahunan (Yearly)",
}

function formatKpiValue(val: number | null, unit: string) {
  if (val === null || val === undefined) return "-"
  if (unit === "IDR") return `Rp ${Math.round(val).toLocaleString("id-ID")}`
  if (unit === "percent") return `${val.toFixed(1)}%`
  return val.toLocaleString("id-ID")
}

export default function EisScorecardPage() {
  const { session, can } = useAuth()
  const canManageKpi = can("eis.kpi.manage")
  const [dateFrom, setDateFrom] = useState(isoDate(startOfMonth))
  const [dateTo, setDateTo] = useState(isoDate(now))
  const [data, setData] = useState<EisScorecardResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [selectedKpiId, setSelectedKpiId] = useState("")
  const [periodeTipe, setPeriodeTipe] = useState<"monthly" | "quarterly" | "yearly">("monthly")
  const [targetVal, setTargetVal] = useState("")
  const [warningVal, setWarningVal] = useState("")
  const [criticalVal, setCriticalVal] = useState("")

  const load = useCallback(
    async (persist = false) => {
      if (!session) {
        setLoading(false)
        return
      }
      setLoading(true)
      setError(null)
      try {
        const res = await getEisScorecard(session.access_token, {
          date_from: dateFrom,
          date_to: dateTo,
          persist,
        })
        setData(res)
        if (!selectedKpiId && res.items.length > 0) {
          setSelectedKpiId(res.items[0].kpi_id)
        }
        if (persist) {
          toast.success("Snapshot Balanced Scorecard berhasil disimpan.")
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Gagal memuat Balanced Scorecard."
        setError(msg)
        toast.error(msg)
      } finally {
        setLoading(false)
      }
    },
    [session, dateFrom, dateTo, selectedKpiId]
  )

  useEffect(() => {
    void load(false)
  }, [session, dateFrom, dateTo])

  const selectedKpi = useMemo(
    () => (data?.items ?? []).find((item) => item.kpi_id === selectedKpiId) ?? null,
    [data, selectedKpiId]
  )

  function handleSelectForEdit(kpi: EisKpiItem) {
    setSelectedKpiId(kpi.kpi_id)
    setTargetVal(kpi.target_value !== null ? String(kpi.target_value) : "")
    setWarningVal(kpi.warning_value !== null ? String(kpi.warning_value) : "")
    setCriticalVal(kpi.critical_value !== null ? String(kpi.critical_value) : "")
  }

  async function handleSaveTarget(e: React.FormEvent) {
    e.preventDefault()
    if (!session || !selectedKpiId || targetVal === "") {
      toast.error("Pilih KPI dan isi nilai target terlebih dahulu.")
      return
    }
    setSaving(true)
    try {
      await saveEisKpiTarget(session.access_token, {
        kpi_id: selectedKpiId,
        periode_tipe: periodeTipe,
        periode_mulai: dateFrom,
        periode_selesai: dateTo,
        scope_type: "company",
        scope_value: "all",
        nilai_target: Number(targetVal),
        nilai_peringatan: warningVal !== "" ? Number(warningVal) : null,
        nilai_kritis: criticalVal !== "" ? Number(criticalVal) : null,
      })
      toast.success("Target KPI strategis berhasil disimpan.")
      setTargetVal("")
      setWarningVal("")
      setCriticalVal("")
      await load(true)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan target KPI.")
    } finally {
      setSaving(false)
    }
  }

  const grouped = (data?.items ?? []).reduce<Record<string, EisKpiItem[]>>((acc, item) => {
    const key = item.perspektif
    acc[key] = [...(acc[key] ?? []), item]
    return acc
  }, {})

  return (
    <main className="grid gap-6 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-5">
        <div className="max-w-2xl space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">
            Balanced Scorecard &amp; KPI Strategis
          </h1>
          <p className="text-sm text-muted-foreground">
            Evaluasi pencapaian target strategis lintas 4 perspektif. KPI yang selaras dengan MIS
            otomatis memakai target MIS sebagai fallback bila target khusus EIS belum ditetapkan.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div className="grid gap-1">
            <label htmlFor="sc-from" className="text-xs text-muted-foreground">
              Mulai
            </label>
            <Input
              id="sc-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-9"
            />
          </div>
          <div className="grid gap-1">
            <label htmlFor="sc-to" className="text-xs text-muted-foreground">
              Sampai
            </label>
            <Input
              id="sc-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-9"
            />
          </div>
          <Button type="button" variant="outline" onClick={() => void load(false)} disabled={loading}>
            <RefreshCwIcon data-icon="inline-start" className={loading ? "animate-spin" : ""} />
            Muat Ulang
          </Button>
          {canManageKpi && (
            <Button type="button" onClick={() => void load(true)} disabled={loading}>
              <SaveIcon data-icon="inline-start" />
              Simpan Snapshot KPI
            </Button>
          )}
        </div>
      </header>

      {loading && !data ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i}>
              <CardContent className="grid gap-2 pt-6">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-8 w-44" />
                <Skeleton className="h-2 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : error ? (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle>Gagal Memuat Scorecard</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-4">
            <span>{error}</span>
            <Button type="button" size="sm" variant="outline" onClick={() => void load(false)}>
              Coba Lagi
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <div className={canManageKpi ? "grid gap-6 lg:grid-cols-3" : "grid gap-6"}>
          <div className={canManageKpi ? "grid content-start gap-6 lg:col-span-2" : "grid content-start gap-6"}>
            {Object.entries(perspectiveMeta).map(([key, meta]) => {
              const items = grouped[key] ?? []
              return (
                <section key={key} aria-label={meta.title} className="grid gap-3">
                  <div>
                    <h2 className="text-lg font-semibold">{meta.title}</h2>
                    <p className="text-xs text-muted-foreground">{meta.subtitle}</p>
                  </div>
                  {items.length === 0 ? (
                    <p className="rounded-md border border-dashed p-4 text-xs text-muted-foreground">
                      Belum ada definisi KPI aktif pada perspektif ini.
                    </p>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {items.map((kpi) => {
                        const pct = Math.max(0, Math.min(100, kpi.achievement_pct ?? 0))
                        return (
                          <Card key={kpi.kpi_id}>
                            <CardHeader className="pb-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                                  {kpi.arah_baik === "lower" ? (
                                    <ArrowDownIcon className="size-3.5" />
                                  ) : (
                                    <ArrowUpIcon className="size-3.5" />
                                  )}
                                  {kpi.arah_baik === "lower" ? "Makin rendah baik" : "Makin tinggi baik"}
                                </span>
                                <Badge
                                  variant="outline"
                                  className={cn("font-medium", getStatusBadgeClass(kpi.status))}
                                >
                                  {formatStatusLabel(kpi.status)}
                                </Badge>
                              </div>
                              <CardTitle className="text-base">{kpi.nama_kpi}</CardTitle>
                            </CardHeader>
                            <CardContent className="grid gap-2.5 text-sm">
                              <p className="text-2xl font-semibold tabular-nums">
                                {formatKpiValue(kpi.actual_value, kpi.satuan)}
                              </p>
                              {kpi.achievement_pct !== null && (
                                <div
                                  role="progressbar"
                                  aria-valuenow={Math.round(pct)}
                                  aria-valuemin={0}
                                  aria-valuemax={100}
                                  className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
                                >
                                  <div
                                    className="h-full rounded-full bg-primary transition-all"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              )}
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
                                <span>Target: {formatKpiValue(kpi.target_value, kpi.satuan)}</span>
                                <span>
                                  Capaian:{" "}
                                  {kpi.achievement_pct !== null
                                    ? `${kpi.achievement_pct.toFixed(1)}%`
                                    : "-"}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2 pt-1">
                                <span className="text-[11px] text-muted-foreground">
                                  {kpi.target_source === "mis_fallback"
                                    ? "Target mengikuti MIS"
                                    : kpi.target_source === "eis"
                                      ? "Target khusus EIS"
                                      : "Belum ada target"}
                                </span>
                                {canManageKpi && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => handleSelectForEdit(kpi)}
                                  >
                                    <TargetIcon data-icon="inline-start" />
                                    Atur Target
                                  </Button>
                                )}
                              </div>
                            </CardContent>
                          </Card>
                        )
                      })}
                    </div>
                  )}
                </section>
              )
            })}
          </div>

          {canManageKpi && (
            <aside className="grid content-start gap-4" aria-label="Formulir target KPI strategis">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Tetapkan Target KPI Strategis</CardTitle>
                  <CardDescription>
                    Periode berlaku: {dateFrom} s.d. {dateTo}.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={(e) => void handleSaveTarget(e)} className="grid gap-4">
                    <FieldGroup>
                      <Field>
                        <FieldLabel>Pilih KPI</FieldLabel>
                        <Select value={selectedKpiId} onValueChange={(v) => v && setSelectedKpiId(v)}>
                          <SelectTrigger className="w-full">
                            <SelectValue>
                              {selectedKpi
                                ? `${selectedKpi.nama_kpi} (${formatPerspectiveLabel(selectedKpi.perspektif)})`
                                : "Pilih KPI strategis"}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              {(data?.items ?? []).map((item) => (
                                <SelectItem key={item.kpi_id} value={item.kpi_id}>
                                  [{formatPerspectiveLabel(item.perspektif)}] {item.nama_kpi} ({item.satuan})
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </Field>

                      <Field>
                        <FieldLabel>Tipe Periode</FieldLabel>
                        <Select
                          value={periodeTipe}
                          onValueChange={(v) =>
                            v && setPeriodeTipe(v as "monthly" | "quarterly" | "yearly")
                          }
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue>{PERIOD_LABELS[periodeTipe]}</SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectItem value="monthly">Bulanan (Monthly)</SelectItem>
                              <SelectItem value="quarterly">Kuartalan (Quarterly)</SelectItem>
                              <SelectItem value="yearly">Tahunan (Yearly)</SelectItem>
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </Field>

                      <Field>
                        <FieldLabel htmlFor="target-nilai">Nilai Target</FieldLabel>
                        <Input
                          id="target-nilai"
                          type="number"
                          step="any"
                          placeholder="Contoh: 50000000"
                          value={targetVal}
                          onChange={(e) => setTargetVal(e.target.value)}
                          required
                        />
                        {selectedKpi && (
                          <FieldDescription>
                            {selectedKpi.arah_baik === "lower"
                              ? "Makin rendah makin baik: batas peringatan & kritis harus >= target."
                              : "Makin tinggi makin baik: batas peringatan & kritis harus <= target."}
                          </FieldDescription>
                        )}
                      </Field>

                      <div className="grid grid-cols-2 gap-3">
                        <Field>
                          <FieldLabel htmlFor="target-warning">Batas Peringatan</FieldLabel>
                          <Input
                            id="target-warning"
                            type="number"
                            step="any"
                            placeholder="Opsional"
                            value={warningVal}
                            onChange={(e) => setWarningVal(e.target.value)}
                          />
                        </Field>
                        <Field>
                          <FieldLabel htmlFor="target-critical">Batas Kritis</FieldLabel>
                          <Input
                            id="target-critical"
                            type="number"
                            step="any"
                            placeholder="Opsional"
                            value={criticalVal}
                            onChange={(e) => setCriticalVal(e.target.value)}
                          />
                        </Field>
                      </div>
                    </FieldGroup>

                    <Button type="submit" disabled={saving} className="w-full">
                      <SaveIcon data-icon="inline-start" />
                      {saving ? "Menyimpan..." : "Simpan Target KPI"}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </aside>
          )}
        </div>
      )}
    </main>
  )
}
