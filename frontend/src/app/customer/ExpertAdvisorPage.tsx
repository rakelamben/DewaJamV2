import { useCallback, useEffect, useMemo, useState } from "react"
import { Link } from "react-router"
import {
  AlertCircleIcon,
  ArrowRightIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  RotateCcwIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  WatchIcon,
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "cn"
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
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { MarketplaceFooter, MarketplaceHeader } from "@/components/marketplace-header"
import { useCustomerAuth } from "../../auth/CustomerAuthContext"
import {
  getCustomerWatchAdvisorSchema,
  runCustomerWatchAdvisor,
} from "../../../lib/es-api"
import type {
  EsConsultationOutput,
  EsFactDefinition,
} from "../../../lib/es-types"

const currency = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
})

const FLEXIBILITY_CHOICES = [
  { value: "1", label: "Pasti" },
  { value: "0.7", label: "Cukup Yakin" },
  { value: "0.5", label: "Fleksibel" },
]

const INFERRED_FACT_LABELS: Record<string, string> = {
  I_WATER_NEED: "Ketahanan Air",
  I_SIZE_FIT: "Proporsi Case",
}

const INFERRED_VALUE_LABELS: Record<string, string> = {
  high_10atm: "Minimal 10 ATM (tahan air tinggi)",
  compact_34_38: "Ramping 34–38 mm",
}

export default function ExpertAdvisorPage() {
  const { session } = useCustomerAuth()
  const [questions, setQuestions] = useState<EsFactDefinition[]>([])
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [cfInputs, setCfInputs] = useState<Record<string, string>>({})
  const [showFlexibility, setShowFlexibility] = useState(false)
  const [showAnalysisDetail, setShowAnalysisDetail] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [evaluating, setEvaluating] = useState(false)
  const [result, setResult] = useState<EsConsultationOutput | null>(null)

  const loadSchema = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await getCustomerWatchAdvisorSchema(session?.access_token ?? null)
      setQuestions(data.questions)
      const defaultAnswers: Record<string, string> = {}
      const defaultCfs: Record<string, string> = {}
      for (const q of data.questions) {
        defaultAnswers[q.kode] = q.opsi_nilai[0]?.value ?? ""
        defaultCfs[q.kode] = "1"
      }
      setAnswers(defaultAnswers)
      setCfInputs(defaultCfs)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat pertanyaan konsultasi."
      )
    } finally {
      setLoading(false)
    }
  }, [session?.access_token])

  useEffect(() => {
    void loadSchema()
  }, [loadSchema])

  const answeredCount = useMemo(
    () => questions.filter((q) => Boolean(answers[q.kode])).length,
    [questions, answers]
  )

  const progressPct =
    questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0

  function handleReset() {
    const resetAnswers: Record<string, string> = {}
    const resetCfs: Record<string, string> = {}
    for (const q of questions) {
      resetAnswers[q.kode] = q.opsi_nilai[0]?.value ?? ""
      resetCfs[q.kode] = "1"
    }
    setAnswers(resetAnswers)
    setCfInputs(resetCfs)
    setResult(null)
    setShowAnalysisDetail(false)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (questions.length === 0) return
    setEvaluating(true)
    try {
      const parsedCfs: Record<string, number> = {}
      for (const [k, v] of Object.entries(cfInputs)) {
        parsedCfs[k] = Number(v || 1)
      }
      const output = await runCustomerWatchAdvisor(session?.access_token ?? null, {
        facts: answers,
        cf_inputs: parsedCfs,
        persist: true,
      })
      setResult(output)
      setShowAnalysisDetail(false)
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Gagal mencari rekomendasi jam tangan."
      )
    } finally {
      setEvaluating(false)
    }
  }

  return (
    <>
      <MarketplaceHeader />
      <main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-8 md:py-12">
        {/* Clean Header (No eyebrows, no technical jargon) */}
        <header className="flex flex-col gap-2 border-b pb-6">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Konsultan Jam Tangan
          </h1>
          <p className="max-w-xl text-sm text-muted-foreground sm:text-base">
            Jawab beberapa pertanyaan singkat untuk menemukan jam tangan yang paling sesuai
            dengan aktivitas dan gayamu.
          </p>
        </header>

        {loading ? (
          <div className="grid gap-8 lg:grid-cols-12">
            <div className="flex flex-col gap-4 lg:col-span-7">
              {[1, 2, 3].map((item) => (
                <Card key={item}>
                  <CardHeader>
                    <Skeleton className="h-5 w-3/4" />
                  </CardHeader>
                  <CardContent className="grid gap-2.5 sm:grid-cols-2">
                    <Skeleton className="h-11 w-full" />
                    <Skeleton className="h-11 w-full" />
                  </CardContent>
                </Card>
              ))}
            </div>
            <div className="lg:col-span-5">
              <Skeleton className="h-72 w-full rounded-xl" />
            </div>
          </div>
        ) : error ? (
          <Alert variant="destructive">
            <AlertCircleIcon />
            <AlertTitle>Pertanyaan gagal dimuat</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center justify-between gap-4">
              <span>{error}</span>
              <Button type="button" variant="outline" size="sm" onClick={() => void loadSchema()}>
                Coba Lagi
              </Button>
            </AlertDescription>
          </Alert>
        ) : questions.length === 0 ? (
          <Card>
            <CardContent className="p-8">
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <WatchIcon />
                  </EmptyMedia>
                  <EmptyTitle>Konsultasi belum tersedia</EmptyTitle>
                  <EmptyDescription>
                    Daftar pertanyaan belum siap saat ini. Silakan kembali ke katalog produk.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-8 lg:grid-cols-12">
            {/* Questionnaire Column */}
            <section className="flex flex-col gap-5 lg:col-span-7" aria-label="Pertanyaan preferensi">
              {/* Progress Bar */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Progres preferensi</span>
                  <span className="font-medium text-foreground tabular-nums">
                    {answeredCount} / {questions.length} terjawab
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-[width] duration-200"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
                {questions.map((q, index) => {
                  const selectedVal = answers[q.kode] ?? ""
                  return (
                    <Card key={q.kode}>
                      <CardHeader className="pb-3">
                        <div className="flex items-start gap-3">
                          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold tabular-nums">
                            {index + 1}
                          </span>
                          <CardTitle className="text-base font-medium leading-snug">
                            {q.pertanyaan || q.nama}
                          </CardTitle>
                        </div>
                      </CardHeader>
                      <CardContent>
                        <RadioGroup
                          value={selectedVal}
                          onValueChange={(value) =>
                            setAnswers((prev) => ({ ...prev, [q.kode]: String(value) }))
                          }
                          className="grid gap-2.5 sm:grid-cols-2"
                        >
                          {q.opsi_nilai.map((opt) => {
                            const optionId = `q-${q.kode}-${opt.value}`
                            const isSelected = selectedVal === opt.value
                            return (
                              <label
                                key={opt.value}
                                htmlFor={optionId}
                                className={cn(
                                  "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm transition-colors",
                                  isSelected
                                    ? "border-primary bg-primary/5 font-medium text-foreground"
                                    : "border-border bg-background text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                                )}
                              >
                                <RadioGroupItem value={opt.value} id={optionId} />
                                <span className="leading-snug">{opt.label}</span>
                              </label>
                            )
                          })}
                        </RadioGroup>
                      </CardContent>
                    </Card>
                  )
                })}

                {/* Progressive Disclosure (#16): Optional Flexibility / CF Controls */}
                <Card className="bg-muted/20">
                  <CardContent className="flex flex-col gap-3 p-4">
                    <button
                      type="button"
                      onClick={() => setShowFlexibility((current) => !current)}
                      className="flex w-full items-center justify-between text-left text-sm font-medium"
                    >
                      <span className="inline-flex items-center gap-2">
                        <SlidersHorizontalIcon className="size-4 text-muted-foreground" />
                        Atur fleksibilitas preferensi (opsional)
                      </span>
                      {showFlexibility ? (
                        <ChevronUpIcon className="size-4 text-muted-foreground" />
                      ) : (
                        <ChevronDownIcon className="size-4 text-muted-foreground" />
                      )}
                    </button>

                    {showFlexibility && (
                      <div className="flex flex-col gap-3 border-t pt-3">
                        <p className="text-xs text-muted-foreground">
                          Tandai preferensi yang masih boleh ditawar agar rekomendasi lebih luas.
                        </p>
                        {questions.map((q) => (
                          <div
                            key={q.kode}
                            className="flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <Label className="text-muted-foreground">{q.nama}</Label>
                            <ToggleGroup
                              value={[cfInputs[q.kode] ?? "1"]}
                              onValueChange={(values) => {
                                const next = values[0]
                                if (next) {
                                  setCfInputs((prev) => ({ ...prev, [q.kode]: next }))
                                }
                              }}
                              variant="outline"
                              size="sm"
                            >
                              {FLEXIBILITY_CHOICES.map((ch) => (
                                <ToggleGroupItem key={ch.value} value={ch.value}>
                                  {ch.label}
                                </ToggleGroupItem>
                              ))}
                            </ToggleGroup>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Primary CTA Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  {result ? (
                    <Button type="button" variant="ghost" onClick={handleReset}>
                      <RotateCcwIcon data-icon="inline-start" />
                      Ulangi
                    </Button>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      Hasil langsung dicocokkan dengan stok tersedia.
                    </span>
                  )}
                  <Button type="submit" size="lg" disabled={evaluating}>
                    <SparklesIcon data-icon="inline-start" />
                    {evaluating ? "Mencari rekomendasi..." : "Cari Rekomendasi"}
                  </Button>
                </div>
              </form>
            </section>

            {/* Results Column */}
            <aside className="lg:col-span-5" aria-label="Rekomendasi jam tangan">
              {!result ? (
                <Card className="sticky top-20">
                  <CardContent className="p-8">
                    <Empty>
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <SparklesIcon />
                        </EmptyMedia>
                        <EmptyTitle>Siap mencocokkan jam tanganmu</EmptyTitle>
                        <EmptyDescription>
                          Pilih jawaban di sebelah kiri, lalu tekan{" "}
                          <strong className="text-foreground">Cari Rekomendasi</strong> untuk
                          melihat pilihan yang paling pas.
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  </CardContent>
                </Card>
              ) : (
                <div className="flex flex-col gap-4 lg:sticky lg:top-20" aria-live="polite">
                  {result.results.map((res) => (
                    <Card key={res.conclusion_code}>
                      <CardHeader>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Badge variant={res.urutan === 1 ? "default" : "secondary"}>
                            {res.urutan === 1 ? "Paling Sesuai" : `Alternatif #${res.urutan}`}
                          </Badge>
                          <Badge variant="outline" className="tabular-nums">
                            Cocok {Math.round(res.cf_combined * 100)}%
                          </Badge>
                        </div>
                        <CardTitle className="mt-2 text-xl">{res.conclusion_title}</CardTitle>
                        <CardDescription className="leading-relaxed">
                          {res.explanation}
                        </CardDescription>
                      </CardHeader>

                      <CardContent className="flex flex-col gap-4">
                        <Separator />
                        <div className="flex flex-col gap-2.5">
                          <p className="text-xs font-semibold text-muted-foreground">
                            Pilihan di Katalog ({res.matched_products.length})
                          </p>
                          {res.matched_products.length === 0 ? (
                            <p className="text-sm text-muted-foreground">
                              Belum ada stok yang cocok untuk kategori ini saat ini.
                            </p>
                          ) : (
                            res.matched_products.map((prod) => (
                              <div
                                key={prod.product_id}
                                className="flex items-center justify-between gap-3 rounded-xl border bg-muted/20 p-3.5"
                              >
                                <div className="flex min-w-0 flex-col gap-0.5">
                                  <p className="truncate text-sm font-semibold">{prod.nama}</p>
                                  <p className="text-xs text-muted-foreground tabular-nums">
                                    {currency.format(prod.harga)} · Stok {prod.stok}
                                  </p>
                                </div>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  render={<Link to={`/product/${prod.product_id}`} />}
                                >
                                  Lihat Jam
                                  <ArrowRightIcon data-icon="inline-end" />
                                </Button>
                              </div>
                            ))
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))}

                  {/* Progressive Disclosure: Optional Technical Breakdown */}
                  {(Object.keys(result.inferred_facts).length > 0 ||
                    result.results.some((r) => r.fired_rules.length > 0)) && (
                    <Card className="bg-muted/20">
                      <CardContent className="flex flex-col gap-3 p-4">
                        <button
                          type="button"
                          onClick={() => setShowAnalysisDetail((current) => !current)}
                          className="flex w-full items-center justify-between text-left text-xs font-medium text-muted-foreground hover:text-foreground"
                        >
                          <span>Lihat detail analisis</span>
                          {showAnalysisDetail ? (
                            <ChevronUpIcon className="size-4" />
                          ) : (
                            <ChevronDownIcon className="size-4" />
                          )}
                        </button>

                        {showAnalysisDetail && (
                          <div className="flex flex-col gap-3 border-t pt-3 text-xs">
                            {Object.entries(result.inferred_facts).map(([k, info]) => (
                              <div
                                key={k}
                                className="flex items-center justify-between gap-2"
                              >
                                <span className="text-muted-foreground">
                                  {INFERRED_FACT_LABELS[k] ?? k}
                                </span>
                                <span className="font-medium">
                                  {INFERRED_VALUE_LABELS[String(info.value)] ?? String(info.value)}
                                </span>
                              </div>
                            ))}
                            {result.results[0]?.fired_rules.length ? (
                              <div className="flex flex-col gap-1 border-t pt-2 text-muted-foreground">
                                <span className="font-medium text-foreground">
                                  Dasar pertimbangan ({result.results[0].fired_rules.length} aturan):
                                </span>
                                {result.results[0].fired_rules.map((tr) => (
                                  <span key={tr.rule_code}>• {tr.rule_name}</span>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  )}
                </div>
              )}
            </aside>
          </div>
        )}
      </main>
      <MarketplaceFooter />
    </>
  )
}
