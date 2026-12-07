import { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { useAuth } from "../../../auth/AuthContext"
import { getEisScorecard, saveEisKpiTarget } from "../../../../lib/eis-api"
import type { EisKpiItem, EisScorecardResponse } from "../../../../lib/eis-types"
import { formatPerspectiveLabel } from "../../../../lib/formatters"
import { toast } from "sonner"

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

function formatKpiValue(val: number | null, unit: string) {
  if (val === null || val === undefined) return "-"
  if (unit === "IDR") return `Rp ${Math.round(val).toLocaleString("id-ID")}`
  if (unit === "percent") return `${val.toFixed(1)}%`
  return val.toLocaleString("id-ID")
}

function statusBadge(status: EisKpiItem["status"]) {
  if (status === "green") return <Badge variant="default">Tercapai (Green)</Badge>
  if (status === "yellow") return <Badge variant="secondary">Peringatan (Yellow)</Badge>
  if (status === "red") return <Badge variant="destructive">Kritis (Red)</Badge>
  return <Badge variant="outline">Belum Ada Target</Badge>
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
        <div className="max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
            EIS / Balanced Scorecard (4 Perspektif)
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            Balanced Scorecard & KPI Strategis
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Evaluasi pencapaian target strategis lintas perspektif. KPI yang identik dengan MIS otomatis
            menggunakan target MIS sebagai fallback jika target khusus EIS belum ditetapkan.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label htmlFor="sc-from" className="mb-1 block text-xs text-muted-foreground">
              Mulai
            </label>
            <Input id="sc-from" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="h-10" />
          </div>
          <div>
            <label htmlFor="sc-to" className="mb-1 block text-xs text-muted-foreground">
              Sampai
            </label>
            <Input id="sc-to" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="h-10" />
          </div>
          <Button type="button" variant="outline" onClick={() => void load(false)} disabled={loading} className="min-h-10">
            Muat Ulang
          </Button>
          {canManageKpi && (
            <Button type="button" onClick={() => void load(true)} disabled={loading} className="min-h-10">
              Simpan Snapshot KPI
            </Button>
          )}
        </div>
      </header>

      {loading && !data ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i}>
              <CardContent className="h-36 animate-pulse bg-muted/40" />
            </Card>
          ))}
        </div>
      ) : error ? (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardHeader>
            <CardTitle className="text-base text-destructive">Gagal Memuat Scorecard</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between gap-4 text-sm">
            <p className="text-muted-foreground">{error}</p>
            <Button type="button" variant="outline" onClick={() => void load(false)}>
              Coba Lagi
            </Button>
          </CardContent>
        </Card>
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
                    <p className="rounded border border-dashed p-4 text-xs text-muted-foreground">
                      Belum ada definisi KPI aktif pada perspektif ini.
                    </p>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {items.map((kpi) => (
                        <Card key={kpi.kpi_id}>
                          <CardHeader className="pb-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono text-[11px] text-muted-foreground">
                                {kpi.kode_kpi}
                              </span>
                              {statusBadge(kpi.status)}
                            </div>
                            <CardTitle className="text-base">{kpi.nama_kpi}</CardTitle>
                          </CardHeader>
                          <CardContent className="grid gap-2 text-sm">
                            <p className="font-mono text-xl font-bold">
                              {formatKpiValue(kpi.actual_value, kpi.satuan)}
                            </p>
                            <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
                              <span>Target: {formatKpiValue(kpi.target_value, kpi.satuan)}</span>
                              <span>
                                Capaian:{" "}
                                {kpi.achievement_pct !== null ? `${kpi.achievement_pct.toFixed(1)}%` : "-"}
                              </span>
                            </div>
                            {kpi.target_source === "mis_fallback" && (
                              <p className="font-mono text-[11px] text-muted-foreground">
                                Sumber target: Fallback MIS KPI
                              </p>
                            )}
                          </CardContent>
                        </Card>
                      ))}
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
                <p className="text-xs text-muted-foreground">
                  Menyimpan atau memperbarui target pada periode {dateFrom} sampai {dateTo}.
                </p>
              </CardHeader>
              <CardContent>
                <form onSubmit={(e) => void handleSaveTarget(e)} className="grid gap-3.5 text-sm">
                  <div>
                    <label htmlFor="target-kpi-select" className="mb-1 block text-xs font-medium">
                      Pilih KPI
                    </label>
                    <select
                      id="target-kpi-select"
                      className="h-10 w-full rounded-md border bg-background px-2.5 text-xs"
                      value={selectedKpiId}
                      onChange={(e) => setSelectedKpiId(e.target.value)}
                    >
                      {(data?.items ?? []).map((item) => (
                        <option key={item.kpi_id} value={item.kpi_id}>
                          [{formatPerspectiveLabel(item.perspektif)}] {item.nama_kpi} ({item.satuan})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="target-periode-tipe" className="mb-1 block text-xs font-medium">
                      Tipe Periode
                    </label>
                    <select
                      id="target-periode-tipe"
                      className="h-10 w-full rounded-md border bg-background px-2.5 text-xs"
                      value={periodeTipe}
                      onChange={(e) => setPeriodeTipe(e.target.value as "monthly" | "quarterly" | "yearly")}
                    >
                      <option value="monthly">Bulanan (Monthly)</option>
                      <option value="quarterly">Kuartalan (Quarterly)</option>
                      <option value="yearly">Tahunan (Yearly)</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="target-nilai" className="mb-1 block text-xs font-medium">
                      Nilai Target
                    </label>
                    <Input
                      id="target-nilai"
                      type="number"
                      step="any"
                      placeholder="Contoh: 50000000"
                      value={targetVal}
                      onChange={(e) => setTargetVal(e.target.value)}
                      required
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor="target-warning" className="mb-1 block text-xs font-medium">
                        Batas Peringatan (Yellow)
                      </label>
                      <Input
                        id="target-warning"
                        type="number"
                        step="any"
                        placeholder="Opsional"
                        value={warningVal}
                        onChange={(e) => setWarningVal(e.target.value)}
                      />
                    </div>
                    <div>
                      <label htmlFor="target-critical" className="mb-1 block text-xs font-medium">
                        Batas Kritis (Red)
                      </label>
                      <Input
                        id="target-critical"
                        type="number"
                        step="any"
                        placeholder="Opsional"
                        value={criticalVal}
                        onChange={(e) => setCriticalVal(e.target.value)}
                      />
                    </div>
                  </div>

                  <Button type="submit" disabled={saving} className="min-h-10 w-full">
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
