import { useCallback, useEffect, useState } from "react"
import { AlertTriangleIcon, CalculatorIcon, LineChartIcon, SparklesIcon } from "lucide-react"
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
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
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
import {
  formatForecastMethodLabel,
  formatStatusLabel,
  getStatusBadgeClass,
} from "../../../../lib/formatters"
import {
  createEisWhatIfScenario,
  generateEisForecasts,
  getEisForecasts,
  getEisWhatIfScenarios,
  updateEisWhatIfStatus,
} from "../../../../lib/eis-api"
import type { EisForecastItem, EisWhatIfScenario } from "../../../../lib/eis-types"
import { useAuth } from "../../../auth/AuthContext"

const isoDate = (d: Date) => d.toISOString().slice(0, 10)
const money = (v: number | null | undefined) => `Rp ${Math.round(v ?? 0).toLocaleString("id-ID")}`
const today = new Date()
const defaultFrom = new Date(today.getTime() - 29 * 24 * 60 * 60 * 1000)

const METRIC_LABELS: Record<string, string> = {
  EIS_TOTAL_REVENUE: "Total Pendapatan (IDR)",
  EIS_GROSS_PROFIT: "Gross Profit (IDR)",
  EIS_TRANSACTION_COUNT: "Jumlah Transaksi",
}

const FORECAST_PERIOD_LABELS: Record<string, string> = {
  monthly: "Bulanan",
  quarterly: "Kuartalan",
}

const ASSUMPTION_LABELS: Record<string, string> = {
  discount_change: "Perubahan Diskon (%)",
  price_change: "Perubahan Harga Jual (%)",
  cost_change: "Perubahan HPP / Biaya (%)",
  quantity_change: "Perubahan Volume Terjual (%)",
}

const PRODUCT_CATEGORIES = [
  "Jam Tangan Pria",
  "Jam Tangan Wanita",
  "Jam Tangan Anak-anak",
  "Smartwatch",
  "Jam Tangan Luxury",
  "Strap & Aksesoris",
]

export default function EisPlanningPage() {
  const { session, can } = useAuth()
  const canManageScenarios = can("eis.scenario.manage")
  const [tab, setTab] = useState<"forecast" | "whatif">("forecast")
  const [forecasts, setForecasts] = useState<EisForecastItem[]>([])
  const [scenarios, setScenarios] = useState<EisWhatIfScenario[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [metricCode, setMetricCode] = useState<
    "EIS_TOTAL_REVENUE" | "EIS_GROSS_PROFIT" | "EIS_TRANSACTION_COUNT"
  >("EIS_TOTAL_REVENUE")
  const [periodeTipe, setPeriodeTipe] = useState<"monthly" | "quarterly">("monthly")
  const [method, setMethod] = useState<"moving_average" | "exponential_smoothing">("moving_average")
  const [periodsAhead, setPeriodsAhead] = useState("3")
  const [windowVal, setWindowVal] = useState("3")
  const [alphaVal, setAlphaVal] = useState("0.35")

  const [scKode, setScKode] = useState("")
  const [scNama, setScNama] = useState("")
  const [scFrom, setScFrom] = useState(isoDate(defaultFrom))
  const [scTo, setScTo] = useState(isoDate(today))
  const [asmType, setAsmType] = useState<
    "price_change" | "discount_change" | "cost_change" | "quantity_change"
  >("discount_change")
  const [asmKategori, setAsmKategori] = useState("all")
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
            kategori: asmKategori === "all" ? null : asmKategori,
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
      toast.success(`Status skenario diperbarui menjadi ${formatStatusLabel(status)}.`)
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui status skenario.")
    }
  }

  return (
    <main className="grid gap-6 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-5">
        <div className="max-w-2xl space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">
            Forecasting &amp; What-If Scenario Simulator
          </h1>
          <p className="text-sm text-muted-foreground">
            Proyeksikan tren bisnis menggunakan Moving Average atau Exponential Smoothing, serta
            simulasikan dampak perubahan harga, diskon, HPP, atau volume penjualan terhadap laba kotor.
          </p>
        </div>
      </header>

      <ToggleGroup
        value={[tab]}
        onValueChange={(vals) => {
          const picked = vals[0] as "forecast" | "whatif" | undefined
          if (picked) setTab(picked)
        }}
      >
        <ToggleGroupItem value="forecast">Forecasting Tren ({forecasts.length})</ToggleGroupItem>
        <ToggleGroupItem value="whatif">What-If Simulator ({scenarios.length})</ToggleGroupItem>
      </ToggleGroup>

      {loading ? (
        <Card>
          <CardContent className="grid gap-3 pt-6">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-44 w-full" />
          </CardContent>
        </Card>
      ) : error ? (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle>Gagal Memuat Perencanaan EIS</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-4">
            <span>{error}</span>
            <Button type="button" size="sm" variant="outline" onClick={() => void load()}>
              Coba Lagi
            </Button>
          </AlertDescription>
        </Alert>
      ) : tab === "forecast" ? (
        <div className="grid gap-6 lg:grid-cols-3">
          {canManageScenarios && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Hitung Forecast Baru</CardTitle>
                <CardDescription>
                  Menghitung proyeksi dari fakta penjualan historis EIS.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={(e) => void handleGenerateForecast(e)} className="grid gap-4">
                  <FieldGroup>
                    <Field>
                      <FieldLabel>Metrik Target</FieldLabel>
                      <Select
                        value={metricCode}
                        onValueChange={(v) => v && setMetricCode(v as typeof metricCode)}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue>{METRIC_LABELS[metricCode]}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="EIS_TOTAL_REVENUE">Total Pendapatan (IDR)</SelectItem>
                            <SelectItem value="EIS_GROSS_PROFIT">Gross Profit (IDR)</SelectItem>
                            <SelectItem value="EIS_TRANSACTION_COUNT">Jumlah Transaksi</SelectItem>
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>

                    <div className="grid grid-cols-2 gap-3">
                      <Field>
                        <FieldLabel>Periode</FieldLabel>
                        <Select
                          value={periodeTipe}
                          onValueChange={(v) => v && setPeriodeTipe(v as "monthly" | "quarterly")}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue>{FORECAST_PERIOD_LABELS[periodeTipe]}</SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectItem value="monthly">Bulanan</SelectItem>
                              <SelectItem value="quarterly">Kuartalan</SelectItem>
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="fc-ahead">Jumlah Periode</FieldLabel>
                        <Input
                          id="fc-ahead"
                          type="number"
                          min="1"
                          max="6"
                          value={periodsAhead}
                          onChange={(e) => setPeriodsAhead(e.target.value)}
                        />
                      </Field>
                    </div>

                    <Field>
                      <FieldLabel>Metode Peramalan</FieldLabel>
                      <Select
                        value={method}
                        onValueChange={(v) => v && setMethod(v as typeof method)}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue>{formatForecastMethodLabel(method)}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="moving_average">Moving Average</SelectItem>
                            <SelectItem value="exponential_smoothing">Exponential Smoothing</SelectItem>
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>

                    {method === "moving_average" ? (
                      <Field>
                        <FieldLabel htmlFor="fc-window">Window Periode (n)</FieldLabel>
                        <Input
                          id="fc-window"
                          type="number"
                          min="2"
                          max="12"
                          value={windowVal}
                          onChange={(e) => setWindowVal(e.target.value)}
                        />
                      </Field>
                    ) : (
                      <Field>
                        <FieldLabel htmlFor="fc-alpha">Smoothing Alpha (0.05 – 0.95)</FieldLabel>
                        <Input
                          id="fc-alpha"
                          type="number"
                          step="0.05"
                          min="0.05"
                          max="0.95"
                          value={alphaVal}
                          onChange={(e) => setAlphaVal(e.target.value)}
                        />
                      </Field>
                    )}
                  </FieldGroup>

                  <Button type="submit" disabled={busy} className="w-full">
                    <LineChartIcon data-icon="inline-start" />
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
                <Empty className="border py-8">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <LineChartIcon />
                    </EmptyMedia>
                    <EmptyTitle>Belum Ada Proyeksi Forecast</EmptyTitle>
                    <EmptyDescription>
                      Gunakan formulir di samping untuk menghitung proyeksi pendapatan, profit, atau
                      jumlah transaksi.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Metrik</TableHead>
                      <TableHead>Periode</TableHead>
                      <TableHead>Metode</TableHead>
                      <TableHead className="text-right">Batas Bawah</TableHead>
                      <TableHead className="text-right">Proyeksi</TableHead>
                      <TableHead className="text-right">Batas Atas</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {forecasts.map((fc, idx) => {
                      const isMoney = fc.metric_code !== "EIS_TRANSACTION_COUNT"
                      return (
                        <TableRow key={fc.forecast_id ?? idx}>
                          <TableCell className="font-medium">{fc.metric_name}</TableCell>
                          <TableCell className="text-xs tabular-nums">
                            {fc.periode_mulai} s.d. {fc.periode_selesai}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{formatForecastMethodLabel(fc.method)}</Badge>
                          </TableCell>
                          <TableCell className="text-right text-muted-foreground tabular-nums">
                            {isMoney ? money(fc.lower_bound) : Math.round(fc.lower_bound ?? 0)}
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">
                            {isMoney ? money(fc.forecast_value) : Math.round(fc.forecast_value)}
                          </TableCell>
                          <TableCell className="text-right text-muted-foreground tabular-nums">
                            {isMoney ? money(fc.upper_bound) : Math.round(fc.upper_bound ?? 0)}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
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
                <CardDescription>
                  Simulasikan skenario diskon, harga, biaya HPP, atau volume penjualan.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={(e) => void handleCreateWhatIf(e)} className="grid gap-4">
                  <FieldGroup>
                    <Field>
                      <FieldLabel htmlFor="wi-kode">Kode Skenario (Unik)</FieldLabel>
                      <Input
                        id="wi-kode"
                        placeholder="Misal: PROMO_Q4_2026"
                        value={scKode}
                        onChange={(e) => setScKode(e.target.value)}
                        required
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="wi-nama">Nama Skenario</FieldLabel>
                      <Input
                        id="wi-nama"
                        placeholder="Misal: Diskon 10% Kategori Smartwatch"
                        value={scNama}
                        onChange={(e) => setScNama(e.target.value)}
                        required
                      />
                    </Field>
                    <div className="grid grid-cols-2 gap-3">
                      <Field>
                        <FieldLabel htmlFor="wi-from">Baseline Mulai</FieldLabel>
                        <Input
                          id="wi-from"
                          type="date"
                          value={scFrom}
                          onChange={(e) => setScFrom(e.target.value)}
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="wi-to">Baseline Sampai</FieldLabel>
                        <Input
                          id="wi-to"
                          type="date"
                          value={scTo}
                          onChange={(e) => setScTo(e.target.value)}
                        />
                      </Field>
                    </div>
                    <Field>
                      <FieldLabel>Jenis Asumsi</FieldLabel>
                      <Select value={asmType} onValueChange={(v) => v && setAsmType(v as typeof asmType)}>
                        <SelectTrigger className="w-full">
                          <SelectValue>{ASSUMPTION_LABELS[asmType]}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="discount_change">Perubahan Diskon (%)</SelectItem>
                            <SelectItem value="price_change">Perubahan Harga Jual (%)</SelectItem>
                            <SelectItem value="cost_change">Perubahan HPP / Biaya (%)</SelectItem>
                            <SelectItem value="quantity_change">Perubahan Volume Terjual (%)</SelectItem>
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field>
                      <FieldLabel>Target Kategori</FieldLabel>
                      <Select value={asmKategori} onValueChange={(v) => v && setAsmKategori(v)}>
                        <SelectTrigger className="w-full">
                          <SelectValue>
                            {asmKategori === "all" ? "Semua Kategori" : asmKategori}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="all">Semua Kategori</SelectItem>
                            {PRODUCT_CATEGORIES.map((cat) => (
                              <SelectItem key={cat} value={cat}>
                                {cat}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="wi-pct">Nilai Perubahan (%)</FieldLabel>
                      <Input
                        id="wi-pct"
                        type="number"
                        step="0.5"
                        value={asmPersen}
                        onChange={(e) => setAsmPersen(e.target.value)}
                        required
                      />
                    </Field>
                  </FieldGroup>
                  <Button type="submit" disabled={busy} className="w-full">
                    <CalculatorIcon data-icon="inline-start" />
                    {busy ? "Mensimulasikan..." : "Hitung & Simpan Skenario"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <section
            className={
              canManageScenarios
                ? "grid content-start gap-4 lg:col-span-2"
                : "grid content-start gap-4 lg:col-span-3"
            }
            aria-label="Daftar skenario What-If"
          >
            {scenarios.length === 0 ? (
              <Empty className="border py-10">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <SparklesIcon />
                  </EmptyMedia>
                  <EmptyTitle>Belum Ada Skenario What-If</EmptyTitle>
                  <EmptyDescription>
                    Buat simulasi baru untuk membandingkan proyeksi omzet dan laba terhadap baseline.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              scenarios.map((sc) => {
                const deltaProfit = (sc.projected_profit ?? 0) - (sc.base_profit ?? 0)
                return (
                  <Card key={sc.scenario_id}>
                    <CardHeader className="pb-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs text-muted-foreground">{sc.kode}</span>
                        <Badge
                          variant="outline"
                          className={cn("font-medium", getStatusBadgeClass(sc.status))}
                        >
                          {formatStatusLabel(sc.status)}
                        </Badge>
                      </div>
                      <CardTitle className="text-base">{sc.nama}</CardTitle>
                      <CardDescription>
                        Baseline: {sc.periode_mulai} s.d. {sc.periode_selesai}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-3 text-sm">
                      <div className="grid gap-3 rounded-md border bg-muted/20 p-3 sm:grid-cols-3">
                        <div>
                          <p className="text-xs text-muted-foreground">Base vs Projected Revenue</p>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {money(sc.base_revenue)}
                          </p>
                          <p className="font-semibold tabular-nums">{money(sc.projected_revenue)}</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Base vs Projected Profit</p>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {money(sc.base_profit)}
                          </p>
                          <p className="font-semibold tabular-nums">{money(sc.projected_profit)}</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Selisih Profit (Delta)</p>
                          <p
                            className={cn(
                              "text-base font-bold tabular-nums",
                              deltaProfit < 0
                                ? "text-destructive"
                                : "text-emerald-700 dark:text-emerald-400"
                            )}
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
