import { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { useAuth } from "../../../auth/AuthContext"
import {
  createEisWhatIfScenario,
  generateEisForecasts,
  getEisForecasts,
  getEisWhatIfScenarios,
  updateEisWhatIfStatus,
} from "../../../../lib/eis-api"
import type { EisForecastItem, EisWhatIfScenario } from "../../../../lib/eis-types"
import { formatForecastMethodLabel, formatStatusLabel } from "../../../../lib/formatters"
import { toast } from "sonner"

const isoDate = (d: Date) => d.toISOString().slice(0, 10)
const money = (v: number | null | undefined) => `Rp ${Math.round(v ?? 0).toLocaleString("id-ID")}`
const today = new Date()
const defaultFrom = new Date(today.getTime() - 29 * 24 * 60 * 60 * 1000)

export default function EisPlanningPage() {
  const { session, can } = useAuth()
  const canManageScenarios = can("eis.scenario.manage")
  const [tab, setTab] = useState<"forecast" | "whatif">("forecast")
  const [forecasts, setForecasts] = useState<EisForecastItem[]>([])
  const [scenarios, setScenarios] = useState<EisWhatIfScenario[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Forecast form
  const [metricCode, setMetricCode] = useState<"EIS_TOTAL_REVENUE" | "EIS_GROSS_PROFIT" | "EIS_TRANSACTION_COUNT">("EIS_TOTAL_REVENUE")
  const [periodeTipe, setPeriodeTipe] = useState<"monthly" | "quarterly">("monthly")
  const [method, setMethod] = useState<"moving_average" | "exponential_smoothing">("moving_average")
  const [periodsAhead, setPeriodsAhead] = useState("3")
  const [windowVal, setWindowVal] = useState("3")
  const [alphaVal, setAlphaVal] = useState("0.35")

  // What-If form
  const [scKode, setScKode] = useState("")
  const [scNama, setScNama] = useState("")
  const [scFrom, setScFrom] = useState(isoDate(defaultFrom))
  const [scTo, setScTo] = useState(isoDate(today))
  const [asmType, setAsmType] = useState<"price_change" | "discount_change" | "cost_change" | "quantity_change">("discount_change")
  const [asmKategori, setAsmKategori] = useState("")
  const [asmPersen, setAsmPersen] = useState("10")

  const load = useCallback(async () => {
    if (!session) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const [fc, wi] = await Promise.all([
        getEisForecasts(session.access_token),
        getEisWhatIfScenarios(session.access_token),
      ])
      setForecasts(fc)
      setScenarios(wi)
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal memuat data Forecasting & What-If."
      setError(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }, [session])

  useEffect(() => {
    void load()
  }, [load])

  async function handleGenerateForecast(e: React.FormEvent) {
    e.preventDefault()
    if (!session) return
    setBusy(true)
    try {
      await generateEisForecasts(session.access_token, {
        metric_code: metricCode,
        periode_tipe: periodeTipe,
        method,
        periods_ahead: Number(periodsAhead || 3),
        window: Number(windowVal || 3),
        alpha: Number(alphaVal || 0.35),
      })
      toast.success("Proyeksi forecast berhasil dihitung dan disimpan.")
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghitung forecast.")
    } finally {
      setBusy(false)
    }
  }

  async function handleCreateWhatIf(e: React.FormEvent) {
    e.preventDefault()
    if (!session || !scKode.trim() || !scNama.trim()) {
      toast.error("Kode dan nama skenario wajib diisi.")
      return
    }
    setBusy(true)
    try {
      await createEisWhatIfScenario(session.access_token, {
        kode: scKode.trim().toUpperCase(),
        nama: scNama.trim(),
        periode_mulai: scFrom,
        periode_selesai: scTo,
        assumptions: [
          {
            assumption_type: asmType,
            kategori: asmKategori.trim() || null,
            nilai_persen: Number(asmPersen || 0),
          },
        ],
      })
      toast.success("Simulasi skenario What-If berhasil dihitung dan disimpan.")
      setScKode("")
      setScNama("")
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal membuat skenario What-If.")
    } finally {
      setBusy(false)
    }
  }

  async function handleWhatIfStatus(id: string, status: "approved" | "archived") {
    if (!session) return
    try {
      await updateEisWhatIfStatus(session.access_token, id, status)
      toast.success(`Status skenario diperbarui menjadi ${status}.`)
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui status skenario.")
    }
  }

  return (
    <main className="grid gap-6 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-5">
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
            EIS / Perencanaan Strategis & Simulasi
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            Forecasting & What-If Scenario Simulator
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Proyeksikan tren bisnis menggunakan Moving Average atau Exponential Smoothing, serta
            simulasikan dampak perubahan harga, diskon, HPP, atau volume penjualan terhadap laba kotor.
          </p>
        </div>
      </header>

      <div role="tablist" aria-label="Mode perencanaan EIS" className="flex flex-wrap gap-2 border-b pb-3">
        <Button
          type="button"
          role="tab"
          aria-selected={tab === "forecast"}
          variant={tab === "forecast" ? "default" : "outline"}
          onClick={() => setTab("forecast")}
          className="min-h-10"
        >
          Forecasting Tren ({forecasts.length})
        </Button>
        <Button
          type="button"
          role="tab"
          aria-selected={tab === "whatif"}
          variant={tab === "whatif" ? "default" : "outline"}
          onClick={() => setTab("whatif")}
          className="min-h-10"
        >
          What-If Scenario Simulator ({scenarios.length})
        </Button>
      </div>

      {loading ? (
        <Card>
          <CardContent className="h-56 animate-pulse bg-muted/40" />
        </Card>
      ) : error ? (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardHeader>
            <CardTitle className="text-base text-destructive">Gagal Memuat Perencanaan EIS</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between gap-4 text-sm">
            <p className="text-muted-foreground">{error}</p>
            <Button type="button" variant="outline" onClick={() => void load()}>
              Coba Lagi
            </Button>
          </CardContent>
        </Card>
      ) : tab === "forecast" ? (
        <div className="grid gap-6 lg:grid-cols-3">
          {canManageScenarios && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Hitung Forecast Baru</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void handleGenerateForecast(e)} className="grid gap-3 text-sm">
                <div>
                  <label htmlFor="fc-metric" className="mb-1 block text-xs font-medium">
                    Metrik Target
                  </label>
                  <select
                    id="fc-metric"
                    className="h-10 w-full rounded-md border bg-background px-2.5 text-xs"
                    value={metricCode}
                    onChange={(e) => setMetricCode(e.target.value as typeof metricCode)}
                  >
                    <option value="EIS_TOTAL_REVENUE">Total Pendapatan (IDR)</option>
                    <option value="EIS_GROSS_PROFIT">Gross Profit (IDR)</option>
                    <option value="EIS_TRANSACTION_COUNT">Jumlah Transaksi</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="fc-period" className="mb-1 block text-xs font-medium">
                      Periode
                    </label>
                    <select
                      id="fc-period"
                      className="h-10 w-full rounded-md border bg-background px-2.5 text-xs"
                      value={periodeTipe}
                      onChange={(e) => setPeriodeTipe(e.target.value as "monthly" | "quarterly")}
                    >
                      <option value="monthly">Bulanan</option>
                      <option value="quarterly">Kuartalan</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="fc-ahead" className="mb-1 block text-xs font-medium">
                      Jumlah Periode
                    </label>
                    <Input
                      id="fc-ahead"
                      type="number"
                      min="1"
                      max="6"
                      value={periodsAhead}
                      onChange={(e) => setPeriodsAhead(e.target.value)}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="fc-method" className="mb-1 block text-xs font-medium">
                    Metode Peramalan
                  </label>
                  <select
                    id="fc-method"
                    className="h-10 w-full rounded-md border bg-background px-2.5 text-xs"
                    value={method}
                    onChange={(e) => setMethod(e.target.value as typeof method)}
                  >
                    <option value="moving_average">Moving Average</option>
                    <option value="exponential_smoothing">Exponential Smoothing</option>
                  </select>
                </div>

                {method === "moving_average" ? (
                  <div>
                    <label htmlFor="fc-window" className="mb-1 block text-xs font-medium">
                      Window Periode (n)
                    </label>
                    <Input
                      id="fc-window"
                      type="number"
                      min="2"
                      max="12"
                      value={windowVal}
                      onChange={(e) => setWindowVal(e.target.value)}
                    />
                  </div>
                ) : (
                  <div>
                    <label htmlFor="fc-alpha" className="mb-1 block text-xs font-medium">
                      Smoothing Alpha (0.05 - 0.95)
                    </label>
                    <Input
                      id="fc-alpha"
                      type="number"
                      step="0.05"
                      min="0.05"
                      max="0.95"
                      value={alphaVal}
                      onChange={(e) => setAlphaVal(e.target.value)}
                    />
                  </div>
                )}

                <Button type="submit" disabled={busy} className="min-h-10 w-full">
                  {busy ? "Menghitung..." : "Generate Forecast"}
                </Button>
              </form>
            </CardContent>
          </Card>
          )}

          <Card className={canManageScenarios ? "lg:col-span-2" : "lg:col-span-3"}>
            <CardHeader>
              <CardTitle className="text-base">Hasil Proyeksi Forecast Tersimpan</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {forecasts.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Belum ada hasil forecast. Gunakan formulir di sebelah kiri untuk menghasilkan proyeksi baru.
                </p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="p-2">Metrik</th>
                      <th className="p-2">Periode</th>
                      <th className="p-2">Metode</th>
                      <th className="p-2 text-right">Batas Bawah</th>
                      <th className="p-2 text-right">Proyeksi</th>
                      <th className="p-2 text-right">Batas Atas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {forecasts.map((fc, idx) => {
                      const isMoney = fc.metric_code !== "EIS_TRANSACTION_COUNT"
                      return (
                        <tr key={fc.forecast_id ?? idx} className="border-b last:border-0">
                          <td className="p-2 font-medium">{fc.metric_name}</td>
                          <td className="p-2 font-mono text-xs">
                            {fc.periode_mulai} s.d. {fc.periode_selesai}
                          </td>
                          <td className="p-2">
                            <Badge variant="outline">{formatForecastMethodLabel(fc.method)}</Badge>
                          </td>
                          <td className="p-2 text-right font-mono text-muted-foreground">
                            {isMoney ? money(fc.lower_bound) : Math.round(fc.lower_bound ?? 0)}
                          </td>
                          <td className="p-2 text-right font-mono font-semibold">
                            {isMoney ? money(fc.forecast_value) : Math.round(fc.forecast_value)}
                          </td>
                          <td className="p-2 text-right font-mono text-muted-foreground">
                            {isMoney ? money(fc.upper_bound) : Math.round(fc.upper_bound ?? 0)}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {canManageScenarios && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Buat Skenario What-If Baru</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void handleCreateWhatIf(e)} className="grid gap-3 text-sm">
                <div>
                  <label htmlFor="wi-kode" className="mb-1 block text-xs font-medium">
                    Kode Skenario (Unik)
                  </label>
                  <Input
                    id="wi-kode"
                    placeholder="Misal: PROMO_Q4_2026"
                    value={scKode}
                    onChange={(e) => setScKode(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="wi-nama" className="mb-1 block text-xs font-medium">
                    Nama Skenario
                  </label>
                  <Input
                    id="wi-nama"
                    placeholder="Misal: Diskon 10% Kategori Smartwatch"
                    value={scNama}
                    onChange={(e) => setScNama(e.target.value)}
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="wi-from" className="mb-1 block text-xs font-medium">
                      Baseline Mulai
                    </label>
                    <Input id="wi-from" type="date" value={scFrom} onChange={(e) => setScFrom(e.target.value)} />
                  </div>
                  <div>
                    <label htmlFor="wi-to" className="mb-1 block text-xs font-medium">
                      Baseline Sampai
                    </label>
                    <Input id="wi-to" type="date" value={scTo} onChange={(e) => setScTo(e.target.value)} />
                  </div>
                </div>
                <div>
                  <label htmlFor="wi-type" className="mb-1 block text-xs font-medium">
                    Jenis Asumsi
                  </label>
                  <select
                    id="wi-type"
                    className="h-10 w-full rounded-md border bg-background px-2.5 text-xs"
                    value={asmType}
                    onChange={(e) => setAsmType(e.target.value as typeof asmType)}
                  >
                    <option value="discount_change">Perubahan Diskon (%)</option>
                    <option value="price_change">Perubahan Harga Jual (%)</option>
                    <option value="cost_change">Perubahan HPP / Biaya (%)</option>
                    <option value="quantity_change">Perubahan Volume Terjual (%)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="wi-kat" className="mb-1 block text-xs font-medium">
                    Target Kategori (Opsional, kosong = semua)
                  </label>
                  <Input
                    id="wi-kat"
                    placeholder="Misal: Jam Tangan Pria"
                    value={asmKategori}
                    onChange={(e) => setAsmKategori(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="wi-pct" className="mb-1 block text-xs font-medium">
                    Nilai Perubahan (%)
                  </label>
                  <Input
                    id="wi-pct"
                    type="number"
                    step="0.5"
                    value={asmPersen}
                    onChange={(e) => setAsmPersen(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" disabled={busy} className="min-h-10 w-full">
                  {busy ? "Mensimulasikan..." : "Hitung & Simpan Skenario"}
                </Button>
              </form>
            </CardContent>
          </Card>
          )}

          <section
            className={canManageScenarios ? "grid content-start gap-4 lg:col-span-2" : "grid content-start gap-4 lg:col-span-3"}
            aria-label="Daftar skenario What-If"
          >
            {scenarios.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center text-sm text-muted-foreground">
                  Belum ada skenario What-If tersimpan.
                </CardContent>
              </Card>
            ) : (
              scenarios.map((sc) => {
                const deltaProfit = (sc.projected_profit ?? 0) - (sc.base_profit ?? 0)
                return (
                  <Card key={sc.scenario_id}>
                    <CardHeader className="pb-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs text-muted-foreground">{sc.kode}</span>
                        <Badge variant={sc.status === "approved" ? "default" : "outline"}>{formatStatusLabel(sc.status)}</Badge>
                      </div>
                      <CardTitle className="text-base">{sc.nama}</CardTitle>
                      <p className="text-xs text-muted-foreground">
                        Baseline: {sc.periode_mulai} s.d. {sc.periode_selesai}
                      </p>
                    </CardHeader>
                    <CardContent className="grid gap-3 text-sm">
                      <div className="grid gap-3 rounded-md border bg-muted/20 p-3 sm:grid-cols-3">
                        <div>
                          <p className="text-xs text-muted-foreground">Base vs Projected Revenue</p>
                          <p className="font-mono text-xs">{money(sc.base_revenue)}</p>
                          <p className="font-mono font-semibold">{money(sc.projected_revenue)}</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Base vs Projected Profit</p>
                          <p className="font-mono text-xs">{money(sc.base_profit)}</p>
                          <p className="font-mono font-semibold">{money(sc.projected_profit)}</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Selisih Profit (Delta)</p>
                          <p
                            className={`font-mono text-base font-bold ${
                              deltaProfit < 0 ? "text-destructive" : ""
                            }`}
                          >
                            {deltaProfit >= 0 ? "+" : ""}
                            {money(deltaProfit)}
                          </p>
                        </div>
                      </div>

                      {canManageScenarios && (
                        <div className="flex flex-wrap justify-end gap-2">
                          {sc.status !== "approved" && (
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => void handleWhatIfStatus(sc.scenario_id, "approved")}
                            >
                              Setujui Skenario
                            </Button>
                          )}
                          {sc.status !== "archived" && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => void handleWhatIfStatus(sc.scenario_id, "archived")}
                            >
                              Arsipkan
                            </Button>
                          )}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )
              })
            )}
          </section>
        </div>
      )}
    </main>
  )
}
