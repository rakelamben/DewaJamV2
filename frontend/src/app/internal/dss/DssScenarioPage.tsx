import { useCallback, useEffect, useMemo, useState } from "react"
import { Link, useNavigate, useParams } from "react-router"
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  ChevronDownIcon,
  HistoryIcon,
  PlayIcon,
  SaveIcon,
  SlidersHorizontalIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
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
import { cn } from "cn"
import {
  getDssRuns,
  getDssScenarios,
  runDss,
} from "../../../../lib/dss-api"
import type {
  DssResult,
  DssRun,
  DssScenario,
  DssScenarioCode,
} from "../../../../lib/dss-types"
import { formatColumnLabel, formatEnumValue } from "../../../../lib/formatters"
import { useAuth } from "../../../auth/AuthContext"

const codes = new Set<DssScenarioCode>(["RESTOCK", "PROMO", "SUPPLIER"])
const labels: Record<string, string> = {
  RESTOCK: "Restock",
  PROMO: "Promo",
  SUPPLIER: "Supplier",
}
const productCategories = [
  "Jam Tangan Pria",
  "Jam Tangan Wanita",
  "Jam Tangan Anak-anak",
  "Smartwatch",
  "Jam Tangan Luxury",
  "Strap & Aksesoris",
]

const PRIMARY_PARAMS: Record<DssScenarioCode, Set<string>> = {
  RESTOCK: new Set(["window_days", "target_cover_days", "safety_days"]),
  PROMO: new Set(["window_days", "margin_min_pct", "discount_cap_high"]),
  SUPPLIER: new Set(["window_days", "min_purchases"]),
}

const parameterInfo: Record<
  DssScenarioCode,
  Record<string, { label: string; description: string; suffix?: string }>
> = {
  RESTOCK: {
    window_days: {
      label: "Periode analisis penjualan",
      description:
        "Jumlah hari histori penjualan untuk menghitung kecepatan jual dan tren.",
      suffix: "hari",
    },
    target_cover_days: {
      label: "Target days of cover",
      description: "Target jumlah hari stok harus mencukupi penjualan.",
      suffix: "hari",
    },
    safety_days: {
      label: "Hari stok pengaman",
      description:
        "Tambahan cadangan hari untuk mengantisipasi keterlambatan atau lonjakan permintaan.",
      suffix: "hari",
    },
    default_lead_time_days: {
      label: "Lead time default supplier",
      description:
        "Estimasi waktu tunggu jika supplier belum memiliki histori lead time.",
      suffix: "hari",
    },
    days_of_cover_cap: {
      label: "Batas maksimum days of cover",
      description:
        "Nilai maksimum days of cover saat kecepatan jual produk bernilai nol.",
      suffix: "hari",
    },
    prefilter_max_stok_rop_ratio: {
      label: "Batas rasio stok terhadap ROP",
      description:
        "Produk di atas rasio ini dianggap stoknya masih aman dan dikecualikan.",
      suffix: "kali ROP",
    },
    threshold_high: {
      label: "Ambang restock segera",
      description:
        "Skor minimal agar rekomendasi dikategorikan Restock Segera.",
    },
    threshold_mid: {
      label: "Ambang restock terjadwal",
      description:
        "Skor minimal agar rekomendasi dikategorikan Restock Terjadwal.",
    },
  },
  PROMO: {
    window_days: {
      label: "Periode analisis penjualan",
      description:
        "Jumlah hari histori penjualan untuk menghitung days of cover dan tren.",
      suffix: "hari",
    },
    margin_min_pct: {
      label: "Margin minimum setelah diskon",
      description:
        "Batas margin minimum yang harus tetap tersisa setelah diskon diterapkan.",
      suffix: "%",
    },
    discount_cap_high: {
      label: "Batas diskon promo agresif",
      description:
        "Diskon maksimum untuk produk dengan status Promo Agresif.",
      suffix: "%",
    },
    discount_cap_mid: {
      label: "Batas diskon promo ringan",
      description:
        "Diskon maksimum untuk produk dengan status Promo Ringan.",
      suffix: "%",
    },
    days_of_cover_cap: {
      label: "Batas maksimum days of cover",
      description:
        "Nilai maksimum days of cover saat kecepatan jual produk bernilai nol.",
      suffix: "hari",
    },
    threshold_high: {
      label: "Ambang promo agresif",
      description:
        "Skor minimal agar produk dikategorikan Promo Agresif.",
    },
    threshold_mid: {
      label: "Ambang promo ringan",
      description:
        "Skor minimal agar produk dikategorikan Promo Ringan.",
    },
  },
  SUPPLIER: {
    window_days: {
      label: "Periode histori pembelian",
      description:
        "Jumlah hari histori PO dan penerimaan untuk menilai performa supplier.",
      suffix: "hari",
    },
    min_purchases: {
      label: "Minimum jumlah PO",
      description:
        "Jumlah minimum PO selesai yang harus dimiliki supplier agar bisa dibandingkan.",
      suffix: "PO",
    },
    threshold_high: {
      label: "Ambang supplier direkomendasikan",
      description:
        "Skor minimal agar supplier dikategorikan Direkomendasikan.",
    },
    threshold_mid: {
      label: "Ambang supplier cadangan",
      description: "Skor minimal agar supplier dikategorikan Cadangan.",
    },
  },
}

function displayValue(value: unknown) {
  if (value === null || value === undefined || value === "") return "-"
  if (typeof value === "number")
    return Number.isInteger(value)
      ? value.toLocaleString("id-ID")
      : value.toFixed(2)
  return String(value)
}

function getDssStatusClass(status: string): string {
  const s = status.toLowerCase()
  if (s.includes("segera") || s.includes("agresif") || s.includes("hindari")) {
    return "border-rose-500/35 bg-rose-500/15 text-rose-800 dark:text-rose-300"
  }
  if (s.includes("terjadwal") || s.includes("ringan") || s.includes("cadangan")) {
    return "border-amber-500/35 bg-amber-500/15 text-amber-800 dark:text-amber-300"
  }
  if (s.includes("direkomendasikan")) {
    return "border-emerald-500/35 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
  }
  return "border-border bg-muted text-muted-foreground"
}

export default function DssScenarioPage() {
  const { scenarioCode } = useParams()
  const code = scenarioCode?.toUpperCase() as DssScenarioCode
  const { session, profile, can } = useAuth()
  const navigate = useNavigate()

  const [scenario, setScenario] = useState<DssScenario | null>(null)
  const [loadingPage, setLoadingPage] = useState(true)
  const [values, setValues] = useState<Record<string, string>>({})
  const [category, setCategory] = useState("")
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [loading, setLoading] = useState(false)
  const [run, setRun] = useState<DssRun | null>(null)

  // History Sheet state
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyRows, setHistoryRows] = useState<Array<Record<string, unknown>>>(
    []
  )
  const [loadingHistory, setLoadingHistory] = useState(false)

  const canRun =
    can("dss.run") && !(profile?.role === "staf_gudang" && code === "SUPPLIER")

  useEffect(() => {
    if (!session || !codes.has(code)) {
      setLoadingPage(false)
      return
    }
    setLoadingPage(true)
    void getDssScenarios(session.access_token)
      .then((items) => setScenario(items.find((item) => item.kode === code) ?? null))
      .catch((error) =>
        toast.error(
          error instanceof Error ? error.message : "Skenario gagal dimuat."
        )
      )
      .finally(() => setLoadingPage(false))
  }, [session, code])

  useEffect(() => {
    if (scenario) {
      setValues(
        Object.fromEntries(
          Object.entries(scenario.default_params).map(([key, value]) => [
            key,
            String(value),
          ])
        )
      )
    }
  }, [scenario])

  const loadHistory = useCallback(async () => {
    if (!session || !codes.has(code)) return
    setLoadingHistory(true)
    try {
      setHistoryRows(await getDssRuns(session.access_token, code))
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Riwayat run gagal dimuat."
      )
    } finally {
      setLoadingHistory(false)
    }
  }, [session, code])

  function openHistorySheet() {
    setHistoryOpen(true)
    void loadHistory()
  }

  const resultGroups = useMemo(() => {
    const groups = new Map<string, DssResult[]>()
    for (const result of run?.results ?? []) {
      const key = result.group_key ?? "Semua Alternatif"
      groups.set(key, [...(groups.get(key) ?? []), result])
    }
    return groups
  }, [run])

  const recommendationKeys = useMemo(
    () =>
      Array.from(
        new Set(
          (run?.results ?? []).flatMap((item) =>
            Object.keys(item.recommendation)
          )
        )
      ).sort(),
    [run]
  )

  async function execute(persist: boolean) {
    if (!session || !scenario || !canRun) return
    setLoading(true)
    try {
      const params = Object.fromEntries(
        Object.entries(values).map(([key, value]) => [key, Number(value)])
      )
      const response = await runDss(session.access_token, code, {
        scope: category ? { kategori: category } : {},
        params,
        persist,
      })
      setRun(response)
      toast.success(
        persist ? "Run DSS tersimpan." : "Simulasi DSS selesai."
      )
      if (persist && response.run_id) {
        navigate(`/internal/dss/runs/${response.run_id}`)
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Run DSS gagal."
      )
    } finally {
      setLoading(false)
    }
  }

  if (!codes.has(code)) {
    return (
      <main className="p-6">
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>Skenario DSS tidak ditemukan</EmptyTitle>
            <EmptyDescription>
              Pilih skenario yang tersedia dari halaman utama DSS.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </main>
    )
  }

  const info = parameterInfo[code]
  const primarySet = PRIMARY_PARAMS[code]
  const allEntries = Object.entries(values)
  const primaryEntries = allEntries.filter(([k]) => primarySet.has(k))
  const advancedEntries = allEntries.filter(([k]) => !primarySet.has(k))

  return (
    <main className="grid gap-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
            to="/internal/dss"
          >
            <ArrowLeftIcon className="size-4" /> Semua DSS
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">
            {labels[code]} DSS
          </h1>
          <p className="text-sm text-muted-foreground">
            {scenario?.deskripsi ?? "Memuat konfigurasi skenario..."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={openHistorySheet}>
            <HistoryIcon data-icon="inline-start" />
            Riwayat Run
          </Button>
          {can("dss.weights.manage") && (
            <Button
              variant="outline"
              render={<Link to={`/internal/dss/${code}/weights`} />}
            >
              <SlidersHorizontalIcon data-icon="inline-start" />
              Kelola Bobot
            </Button>
          )}
        </div>
      </div>

      {loadingPage ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Parameter Analisis</CardTitle>
            <p className="text-sm text-muted-foreground">
              Sesuaikan asumsi periode dan target sebelum menjalankan simulasi
              atau menyimpan hasil.
            </p>
          </CardHeader>
          <CardContent className="grid gap-5">
            {scenario?.alternative_type === "product" && (
              <div className="grid max-w-sm gap-2">
                <label className="text-sm font-medium">
                  Kategori Produk (opsional)
                </label>
                <Select
                  value={category || "__all__"}
                  onValueChange={(value) =>
                    setCategory(value === "__all__" ? "" : value ?? "")
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Semua kategori">
                      {category || "Semua kategori"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="__all__">Semua kategori</SelectItem>
                      {productCategories.map((item) => (
                        <SelectItem value={item} key={item}>
                          {item}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {primaryEntries.map(([key, value]) => {
                const item = info[key] ?? {
                  label: formatColumnLabel(key),
                  description: "Parameter analisis DSS.",
                  suffix: undefined,
                }
                return (
                  <label className="grid gap-1 text-sm" key={key}>
                    <span className="font-medium">
                      {item.label}
                      {item.suffix ? ` (${item.suffix})` : ""}
                    </span>
                    <span className="min-h-10 text-xs leading-relaxed text-muted-foreground">
                      {item.description}
                    </span>
                    <Input
                      type="number"
                      value={value}
                      aria-label={item.label}
                      onChange={(event) =>
                        setValues((current) => ({
                          ...current,
                          [key]: event.target.value,
                        }))
                      }
                    />
                  </label>
                )
              })}
            </div>

            {advancedEntries.length > 0 && (
              <div className="grid gap-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="w-fit px-2 text-muted-foreground"
                  onClick={() => setShowAdvanced((v) => !v)}
                >
                  <ChevronDownIcon
                    data-icon="inline-start"
                    className={cn(
                      "transition-transform",
                      showAdvanced && "rotate-180"
                    )}
                  />
                  {showAdvanced
                    ? "Sembunyikan Parameter Lanjutan"
                    : `Tampilkan Parameter Lanjutan (${advancedEntries.length})`}
                </Button>

                {showAdvanced && (
                  <div className="grid gap-4 rounded-xl border bg-muted/20 p-4 sm:grid-cols-2 lg:grid-cols-3">
                    {advancedEntries.map(([key, value]) => {
                      const item = info[key] ?? {
                        label: formatColumnLabel(key),
                        description: "Parameter lanjutan DSS.",
                        suffix: undefined,
                      }
                      return (
                        <label className="grid gap-1 text-sm" key={key}>
                          <span className="font-medium">
                            {item.label}
                            {item.suffix ? ` (${item.suffix})` : ""}
                          </span>
                          <span className="min-h-10 text-xs leading-relaxed text-muted-foreground">
                            {item.description}
                          </span>
                          <Input
                            type="number"
                            value={value}
                            aria-label={item.label}
                            onChange={(event) =>
                              setValues((current) => ({
                                ...current,
                                [key]: event.target.value,
                              }))
                            }
                          />
                        </label>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                onClick={() => void execute(false)}
                disabled={loading || !scenario?.active_weight_set || !canRun}
              >
                <PlayIcon data-icon="inline-start" />
                {loading ? "Memproses..." : "Simulasi"}
              </Button>
              <Button
                variant="outline"
                onClick={() => void execute(true)}
                disabled={loading || !scenario?.active_weight_set || !canRun}
              >
                <SaveIcon data-icon="inline-start" />
                Jalankan &amp; Simpan
              </Button>
              {!scenario?.active_weight_set && (
                <p className="text-sm text-destructive">
                  Aktifkan bobot AHP terlebih dahulu sebelum menjalankan DSS.
                </p>
              )}
              {!canRun && (
                <p className="text-sm text-muted-foreground">
                  Role Anda tidak dapat menjalankan skenario ini.
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {run && (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="tabular-nums">
              CR {Number(run.weight_set.cr).toFixed(4)}
            </Badge>
            <Badge variant={run.persisted ? "default" : "secondary"}>
              {run.persisted ? "Tersimpan" : "Simulasi"}
            </Badge>
            {run.workflow_request_id && (
              <Badge variant="destructive">Workflow dibuat</Badge>
            )}
          </div>

          {run.warnings.map((warning, index) => (
            <Alert
              key={index}
              className="border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200"
            >
              <AlertTriangleIcon className="size-4" />
              <AlertTitle>Peringatan Analisis</AlertTitle>
              <AlertDescription className="text-current/85">
                {String(warning.pesan ?? "Periksa kembali data sumber.")}
              </AlertDescription>
            </Alert>
          ))}

          {Array.from(resultGroups.entries()).map(([group, results]) => (
            <Card key={group}>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>{group}</CardTitle>
                <Badge variant="secondary" className="tabular-nums">
                  {results.length} alternatif
                </Badge>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-16">Rank</TableHead>
                      <TableHead>Alternatif</TableHead>
                      <TableHead className="text-right">Skor</TableHead>
                      <TableHead>Status</TableHead>
                      {recommendationKeys.map((key) => (
                        <TableHead key={key}>
                          {formatColumnLabel(key)}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {results.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-semibold tabular-nums">
                          #{item.ranking}
                        </TableCell>
                        <TableCell className="font-medium">
                          {item.label}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {Number(item.skor).toFixed(4)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={getDssStatusClass(item.status)}
                          >
                            {item.status}
                          </Badge>
                        </TableCell>
                        {recommendationKeys.map((key) => (
                          <TableCell
                            key={key}
                            className="text-xs text-muted-foreground tabular-nums"
                          >
                            {typeof item.recommendation[key] === "string"
                              ? formatEnumValue(item.recommendation[key])
                              : displayValue(item.recommendation[key])}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Right Sheet: Riwayat Run DSS */}
      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
        >
          <SheetHeader className="border-b px-6 py-4">
            <SheetTitle>Riwayat Run — {labels[code]}</SheetTitle>
            <SheetDescription>
              Daftar eksekusi DSS yang tersimpan untuk ditindaklanjuti.
            </SheetDescription>
          </SheetHeader>

          <ScrollArea className="min-h-0 flex-1">
            <div className="grid gap-3 px-6 py-5">
              {loadingHistory ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <Skeleton key={idx} className="h-20 w-full rounded-xl" />
                ))
              ) : historyRows.length === 0 ? (
                <Empty className="border">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <HistoryIcon />
                    </EmptyMedia>
                    <EmptyTitle>Belum ada riwayat run</EmptyTitle>
                    <EmptyDescription>
                      Klik &ldquo;Jalankan &amp; Simpan&rdquo; untuk menyimpan
                      hasil analisis.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                historyRows.map((row) => {
                  const runId = String(row.run_id ?? "")
                  const createdAt = row.created_at
                    ? new Date(String(row.created_at)).toLocaleString("id-ID")
                    : "-"
                  return (
                    <div
                      key={runId}
                      className="flex items-center justify-between gap-3 rounded-xl border p-3.5"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{createdAt}</p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {row.total_alternatives !== undefined
                            ? `${row.total_alternatives} alternatif`
                            : "Run tersimpan"}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        render={<Link to={`/internal/dss/runs/${runId}`} />}
                      >
                        Buka Detail
                      </Button>
                    </div>
                  )
                })
              )}
            </div>
          </ScrollArea>
        </SheetContent>
      </Sheet>
    </main>
  )
}
