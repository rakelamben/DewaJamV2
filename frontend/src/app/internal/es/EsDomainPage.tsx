import { useCallback, useEffect, useMemo, useState } from "react"
import { Link, useParams, useSearchParams } from "react-router"
import {
  ArrowLeftIcon,
  CheckIcon,
  ChevronDownIcon,
  HistoryIcon,
  PlayIcon,
  RefreshCwIcon,
  SaveIcon,
  SlidersHorizontalIcon,
  XIcon,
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
import { Checkbox } from "@/components/ui/checkbox"
import {
  Empty,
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
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "cn"
import {
  formatColumnLabel,
  formatEnumValue,
  formatStatusLabel,
  getStatusBadgeClass,
} from "../../../../lib/formatters"
import {
  decideEsResult,
  getEsConsultationDetail,
  getEsConsultations,
  getEsDomainContext,
  runEsConsultation,
} from "../../../../lib/es-api"
import type {
  EsConsultationOutput,
  EsConsultationResult,
  EsDomainCode,
  EsDomainContext,
  EsFactDefinition,
} from "../../../../lib/es-types"
import { useAuth } from "../../../auth/AuthContext"

const currency = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
})

const userCfOptions = [
  { value: "1", label: "Sangat Yakin (100%)" },
  { value: "0.85", label: "Yakin (85%)" },
  { value: "0.7", label: "Cukup Yakin (70%)" },
  { value: "0.5", label: "Ragu-ragu (50%)" },
]

function formatFactValue(val: unknown): string {
  if (val === null || val === undefined || val === "") return "-"
  if (typeof val === "boolean") return val ? "Ya" : "Tidak"
  if (typeof val === "number") {
    return Number.isInteger(val) ? String(val) : val.toFixed(2)
  }
  if (Array.isArray(val)) {
    return val
      .map((entry) =>
        typeof entry === "string" ? formatEnumValue(entry) : formatFactValue(entry)
      )
      .join(", ")
  }
  if (typeof val === "object") {
    return Object.entries(val as Record<string, unknown>)
      .map(
        ([k, v]) => `${formatColumnLabel(k)}: ${formatFactValue(v)}`
      )
      .join(" · ")
  }
  return String(val)
}

export default function EsDomainPage() {
  const { domainCode } = useParams()
  const [searchParams] = useSearchParams()
  const requestedRefId = searchParams.get("ref")
  const code = (domainCode?.toUpperCase() ?? "") as EsDomainCode
  const { session, can } = useAuth()
  const canManageRules = can("es.rules.manage")
  const canDecide = can("es.decide")

  const [context, setContext] = useState<EsDomainContext | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const [referenceId, setReferenceId] = useState<string>("__none__")
  const [factValues, setFactValues] = useState<Record<string, unknown>>({})
  const [cfInputs, setCfInputs] = useState<Record<string, string>>({})
  const [showCfControls, setShowCfControls] = useState(false)
  const [createWorkflow, setCreateWorkflow] = useState(false)

  const [consultation, setConsultation] = useState<EsConsultationOutput | null>(
    null
  )
  const [history, setHistory] = useState<Array<Record<string, unknown>>>([])
  const [historyOpen, setHistoryOpen] = useState(false)
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({})

  const loadAll = useCallback(async () => {
    if (!session?.access_token || !code) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const [ctx, hist] = await Promise.all([
        getEsDomainContext(session.access_token, code),
        getEsConsultations(session.access_token, code),
      ])
      setContext(ctx)
      setHistory(hist)

      const initialFacts: Record<string, unknown> = {}
      const initialCfs: Record<string, string> = {}
      for (const fact of ctx.user_facts) {
        if (fact.tipe_nilai === "enum" && fact.opsi_nilai.length > 0) {
          initialFacts[fact.kode] = fact.opsi_nilai[0].value
        } else if (fact.tipe_nilai === "boolean") {
          initialFacts[fact.kode] = false
        } else if (fact.tipe_nilai === "number") {
          initialFacts[fact.kode] = 0
        } else {
          initialFacts[fact.kode] = ""
        }
        initialCfs[fact.kode] = "1"
      }
      setFactValues(initialFacts)
      setCfInputs(initialCfs)
      const matchingRef = requestedRefId
        ? ctx.reference_options.find((opt) => opt.id === requestedRefId)
        : undefined
      setReferenceId(
        matchingRef
          ? matchingRef.id
          : ctx.reference_options.length > 0
          ? ctx.reference_options[0].id
          : "__none__"
      )
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Gagal memuat konteks domain Sistem Pakar."
      setError(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }, [session?.access_token, code, requestedRefId])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const selectedRefOption = useMemo(
    () =>
      context?.reference_options.find((opt) => opt.id === referenceId) ?? null,
    [context?.reference_options, referenceId]
  )

  async function handleRun(persist: boolean) {
    if (!session?.access_token || !context) return
    setSubmitting(true)
    try {
      const parsedFacts: Record<string, unknown> = {}
      for (const fact of context.user_facts) {
        const raw = factValues[fact.kode]
        if (fact.tipe_nilai === "number") {
          parsedFacts[fact.kode] = Number(raw ?? 0)
        } else if (fact.tipe_nilai === "boolean") {
          parsedFacts[fact.kode] = Boolean(raw)
        } else {
          parsedFacts[fact.kode] = raw
        }
      }
      const parsedCfs: Record<string, number> = {}
      for (const [k, v] of Object.entries(cfInputs)) {
        parsedCfs[k] = showCfControls ? Number(v || 1) : 1
      }

      const output = await runEsConsultation(session.access_token, code, {
        reference_id:
          referenceId && referenceId !== "__none__" ? referenceId : null,
        facts: parsedFacts,
        cf_inputs: parsedCfs,
        persist,
        create_workflow: persist && createWorkflow,
      })
      setConsultation(output)
      toast.success(
        persist
          ? "Analisis berhasil disimpan ke riwayat."
          : "Analisis pakar selesai."
      )
      if (persist) {
        setHistory(await getEsConsultations(session.access_token, code))
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menjalankan analisis pakar."
      )
    } finally {
      setSubmitting(false)
    }
  }

  async function handleLoadConsultation(consultationId: string) {
    if (!session?.access_token) return
    setSubmitting(true)
    setHistoryOpen(false)
    try {
      const detail = await getEsConsultationDetail(
        session.access_token,
        consultationId
      )
      const rawResults =
        (detail.results as Array<Record<string, unknown>> | undefined) ?? []
      const mappedResults: EsConsultationResult[] = rawResults.map((row) => ({
        result_id: String(row.result_id ?? ""),
        urutan: Number(row.ranking ?? 1),
        conclusion_code: String(row.kesimpulan_kode ?? ""),
        conclusion_title: String(row.kesimpulan_judul ?? ""),
        explanation: String(row.ringkasan_diagnosis ?? ""),
        cf_combined: Number(row.cf_kombinasi ?? 0),
        confidence_level:
          (row.tingkat_keyakinan as EsConsultationResult["confidence_level"]) ??
          "Sedang",
        recommendation: (row.rekomendasi as Record<string, unknown>) ?? {},
        fired_rules:
          (row.matched_rules as EsConsultationResult["fired_rules"]) ?? [],
        matched_products:
          (row.matched_products as EsConsultationResult["matched_products"]) ??
          [],
        decision: (row.decision as EsConsultationResult["decision"]) ?? "pending",
        decision_note: (row.decision_note as string | null) ?? null,
        decided_at: (row.decided_at as string | null) ?? null,
      }))
      setConsultation({
        consultation_id: String(detail.consultation_id),
        domain: code,
        domain_name: context?.domain.nama ?? code,
        actor_type:
          (detail.actor_type as "personnel" | "customer" | "guest") ??
          "personnel",
        reference_table: (detail.reference_table as string | null) ?? null,
        reference_id: (detail.reference_id as string | null) ?? null,
        user_facts: (detail.user_facts as Record<string, unknown>) ?? {},
        db_facts: (detail.db_facts as Record<string, unknown>) ?? {},
        inferred_facts:
          (detail.inferred_facts as Record<
            string,
            { value: unknown; cf: number }
          >) ?? {},
        warnings:
          (detail.warnings as Array<{ code: string; message: string }>) ?? [],
        results: mappedResults,
        persisted: true,
        workflow_request_id:
          (detail.workflow_request_id as string | null) ?? null,
      })
      toast.success("Riwayat sesi dimuat.")
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Gagal memuat detail riwayat konsultasi."
      )
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDecide(
    resultId: string,
    decision: "accepted" | "rejected"
  ) {
    if (!session?.access_token) return
    const note = (decisionNotes[resultId] ?? "").trim()
    if (decision === "rejected" && !note) {
      toast.error("Alasan penolakan wajib diisi.")
      return
    }
    try {
      await decideEsResult(session.access_token, resultId, decision, note || null)
      toast.success(
        decision === "accepted"
          ? "Rekomendasi diterima."
          : "Rekomendasi ditolak dengan catatan."
      )
      if (consultation?.consultation_id) {
        await handleLoadConsultation(consultation.consultation_id)
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menyimpan keputusan."
      )
    }
  }

  function renderFactInput(fact: EsFactDefinition) {
    const inputId = `fact-input-${fact.kode}`
    const currentVal = factValues[fact.kode]
    const currentCf = cfInputs[fact.kode] ?? "1"
    const selectedEnumOpt = fact.opsi_nilai.find(
      (opt) => opt.value === String(currentVal ?? "")
    )
    const selectedCfOpt = userCfOptions.find((opt) => opt.value === currentCf)

    return (
      <div
        key={fact.kode}
        className="flex flex-col gap-3 rounded-lg border bg-card p-4"
      >
        <label htmlFor={inputId} className="text-sm font-medium leading-snug">
          {fact.pertanyaan || fact.nama}
        </label>

        <div
          className={cn(
            "grid gap-3",
            showCfControls ? "md:grid-cols-3" : "grid-cols-1"
          )}
        >
          <div className={showCfControls ? "md:col-span-2" : undefined}>
            {fact.tipe_nilai === "enum" ? (
              <Select
                value={String(currentVal ?? "")}
                onValueChange={(val) =>
                  setFactValues((prev) => ({
                    ...prev,
                    [fact.kode]: val ?? "",
                  }))
                }
              >
                <SelectTrigger id={inputId} className="h-10 w-full">
                  <SelectValue placeholder="Pilih jawaban...">
                    {selectedEnumOpt?.label}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {fact.opsi_nilai.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            ) : fact.tipe_nilai === "boolean" ? (
              <ToggleGroup
                value={[currentVal ? "true" : "false"]}
                onValueChange={(values) => {
                  const next = values.find(
                    (v) => v !== (currentVal ? "true" : "false")
                  )
                  if (next) {
                    setFactValues((prev) => ({
                      ...prev,
                      [fact.kode]: next === "true",
                    }))
                  }
                }}
                variant="outline"
                className="flex w-fit gap-2"
              >
                <ToggleGroupItem value="true" className="h-10 px-5 text-sm">
                  Ya
                </ToggleGroupItem>
                <ToggleGroupItem value="false" className="h-10 px-5 text-sm">
                  Tidak
                </ToggleGroupItem>
              </ToggleGroup>
            ) : fact.tipe_nilai === "number" ? (
              <Input
                id={inputId}
                type="number"
                step="any"
                className="h-10 tabular-nums"
                value={String(currentVal ?? 0)}
                onChange={(e) =>
                  setFactValues((prev) => ({
                    ...prev,
                    [fact.kode]: e.target.value,
                  }))
                }
              />
            ) : (
              <Input
                id={inputId}
                type="text"
                className="h-10"
                value={String(currentVal ?? "")}
                onChange={(e) =>
                  setFactValues((prev) => ({
                    ...prev,
                    [fact.kode]: e.target.value,
                  }))
                }
              />
            )}
          </div>

          {showCfControls && (
            <div>
              <Select
                value={currentCf}
                onValueChange={(val) =>
                  setCfInputs((prev) => ({
                    ...prev,
                    [fact.kode]: val ?? "1",
                  }))
                }
              >
                <SelectTrigger className="h-10 w-full">
                  <SelectValue>{selectedCfOpt?.label}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {userCfOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <main className="flex flex-col gap-6 p-4 md:p-6">
      <div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-9 px-2.5 text-muted-foreground"
          render={<Link to="/internal/es" />}
        >
          <ArrowLeftIcon data-icon="inline-start" />
          Kembali ke Sistem Pakar
        </Button>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-tight">
            {context?.domain.nama ?? "Memuat Domain..."}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {context?.domain.deskripsi ??
              "Lengkapi kondisi di lapangan untuk mendapatkan diagnosis dan rekomendasi tindakan."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-10 px-4"
            onClick={() => void loadAll()}
            disabled={loading || submitting}
          >
            <RefreshCwIcon
              data-icon="inline-start"
              className={loading ? "animate-spin" : undefined}
            />
            Refresh
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-10 px-4"
            onClick={() => setHistoryOpen(true)}
          >
            <HistoryIcon data-icon="inline-start" />
            Riwayat ({history.length})
          </Button>
          {canManageRules && (
            <Button
              type="button"
              variant="secondary"
              className="h-10 px-4"
              render={<Link to={`/internal/es/${code}/rules`} />}
            >
              <SlidersHorizontalIcon data-icon="inline-start" />
              Kelola Aturan ({context?.rules.length ?? 0})
            </Button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-44 w-full rounded-xl" />
          <Skeleton className="h-44 w-full rounded-xl" />
        </div>
      ) : error || !context ? (
        <Alert variant="destructive">
          <AlertTitle>Domain Sistem Pakar Tidak Dapat Dimuat</AlertTitle>
          <AlertDescription className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <span>{error ?? "Domain tidak ditemukan."}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadAll()}
            >
              Coba Lagi
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <div className="flex flex-col gap-6">
          {/* Consultation Form Card */}
          <Card>
            <CardHeader className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle>Observasi Kondisi Lapangan</CardTitle>
                <CardDescription>
                  Pilih objek terkait (bila ada) dan jawab pertanyaan sesuai
                  kondisi aktual.
                </CardDescription>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                <Checkbox
                  checked={showCfControls}
                  onCheckedChange={(checked) =>
                    setShowCfControls(Boolean(checked))
                  }
                />
                <span>Atur tingkat keyakinan (opsional)</span>
              </label>
            </CardHeader>

            <CardContent className="flex flex-col gap-4">
              {context.reference_options.length > 0 && (
                <FieldGroup>
                  <Field>
                    <FieldLabel>Objek yang diperiksa</FieldLabel>
                    <Select
                      value={referenceId}
                      onValueChange={(val) => setReferenceId(val ?? "__none__")}
                    >
                      <SelectTrigger className="h-10 w-full">
                        <SelectValue placeholder="Pilih objek...">
                          {referenceId === "__none__"
                            ? "Tanpa objek spesifik (evaluasi manual)"
                            : selectedRefOption
                              ? `${selectedRefOption.label}${selectedRefOption.sublabel ? ` (${selectedRefOption.sublabel})` : ""}`
                              : undefined}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="__none__">
                            Tanpa objek spesifik (evaluasi manual)
                          </SelectItem>
                          {context.reference_options.map((opt) => (
                            <SelectItem key={opt.id} value={opt.id}>
                              {opt.label}{" "}
                              {opt.sublabel ? `(${opt.sublabel})` : ""}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                </FieldGroup>
              )}

              {context.user_facts.length === 0 ? (
                <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">
                  Domain ini tidak memerlukan input pertanyaan manual — analisis
                  berjalan langsung dari data sistem.
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  {context.user_facts.map((fact) => renderFactInput(fact))}
                </div>
              )}

              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border bg-muted/20 p-3.5 text-sm">
                <Checkbox
                  checked={createWorkflow}
                  onCheckedChange={(checked) =>
                    setCreateWorkflow(Boolean(checked))
                  }
                  className="mt-0.5"
                />
                <span>
                  <span className="font-medium">
                    Ajukan eskalasi ke Workflow Approval saat disimpan
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    Otomatis membuat tiket persetujuan untuk Manajer jika
                    diagnosis membutuhkan tindak lanjut.
                  </span>
                </span>
              </label>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button
                  type="button"
                  className="h-11 px-5"
                  onClick={() => void handleRun(false)}
                  disabled={submitting}
                >
                  <PlayIcon data-icon="inline-start" />
                  {submitting ? "Menganalisis..." : "Jalankan Analisis"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 px-5"
                  onClick={() => void handleRun(true)}
                  disabled={submitting}
                >
                  <SaveIcon data-icon="inline-start" />
                  Analisis & Simpan ke Riwayat
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Diagnosis Results (Conclusion-First) */}
          {consultation && (
            <section aria-live="polite" className="flex flex-col gap-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-semibold tracking-tight">
                  Hasil Diagnosis & Rekomendasi
                </h2>
                <div className="flex flex-wrap gap-2">
                  <Badge
                    variant={consultation.persisted ? "secondary" : "outline"}
                  >
                    {consultation.persisted
                      ? "Tersimpan di Riwayat"
                      : "Hasil Simulasi"}
                  </Badge>
                  {consultation.workflow_request_id && (
                    <Badge variant="destructive">Tiket Workflow Dibuat</Badge>
                  )}
                </div>
              </div>

              {consultation.warnings.length > 0 && (
                <div className="flex flex-col gap-2">
                  {consultation.warnings.map((w, idx) => (
                    <Alert key={idx}>
                      <AlertTitle>Catatan Analisis</AlertTitle>
                      <AlertDescription>{w.message}</AlertDescription>
                    </Alert>
                  ))}
                </div>
              )}

              {consultation.results.length === 0 ? (
                <Empty className="border bg-card py-10">
                  <EmptyHeader>
                    <EmptyTitle>Belum Ada Kesimpulan yang Cocok</EmptyTitle>
                    <EmptyDescription>
                      Kombinasi kondisi saat ini belum memenuhi aturan aktif.
                      Coba ubah jawaban observasi di atas lalu jalankan ulang.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <div className="flex flex-col gap-4">
                  {consultation.results.map((res) => (
                    <Card key={res.conclusion_code}>
                      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 border-b pb-4">
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-2">
                            <Badge variant="secondary">
                              Prioritas #{res.urutan}
                            </Badge>
                            {res.result_id && (
                              <Badge
                                variant="outline"
                                className={cn(
                                  "font-medium",
                                  getStatusBadgeClass(res.decision ?? "pending")
                                )}
                              >
                                {formatStatusLabel(res.decision ?? "pending")}
                              </Badge>
                            )}
                          </div>
                          <CardTitle className="mt-1 text-lg">
                            {res.conclusion_title}
                          </CardTitle>
                        </div>

                        <div className="text-right">
                          <p className="text-2xl font-bold tabular-nums">
                            {(res.cf_combined * 100).toFixed(0)}%
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Keyakinan {res.confidence_level}
                          </p>
                        </div>
                      </CardHeader>

                      <CardContent className="flex flex-col gap-4 pt-5">
                        <p className="text-sm leading-relaxed">
                          {res.explanation}
                        </p>

                        {Object.entries(res.recommendation).filter(
                          ([rk]) => rk !== "product_filter"
                        ).length > 0 && (
                          <div className="rounded-lg border bg-muted/25 p-4 text-sm">
                            <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                              Saran Tindakan
                            </p>
                            <dl className="grid gap-3 sm:grid-cols-2">
                              {Object.entries(res.recommendation)
                                .filter(([rk]) => rk !== "product_filter")
                                .map(([rk, rv]) => (
                                  <div key={rk}>
                                    <dt className="text-xs text-muted-foreground">
                                      {formatColumnLabel(rk)}
                                    </dt>
                                    <dd className="mt-0.5 font-medium">
                                      {Array.isArray(rv)
                                        ? rv
                                            .map((entry) =>
                                              typeof entry === "string"
                                                ? formatEnumValue(entry)
                                                : String(entry)
                                            )
                                            .join(", ")
                                        : typeof rv === "string"
                                          ? formatEnumValue(rv)
                                          : formatFactValue(rv)}
                                    </dd>
                                  </div>
                                )
                              )}
                            </dl>
                          </div>
                        )}

                        {res.matched_products.length > 0 && (
                          <div className="flex flex-col gap-2.5">
                            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                              Produk Kompatibel di Stok Aktif (
                              {res.matched_products.length})
                            </p>
                            <div className="grid gap-2.5 sm:grid-cols-2">
                              {res.matched_products.map((prod) => (
                                <div
                                  key={prod.product_id}
                                  className="flex flex-col justify-between gap-2 rounded-lg border p-3 text-sm"
                                >
                                  <div>
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-medium">
                                        {prod.nama}
                                      </span>
                                      <Badge
                                        variant="secondary"
                                        className="shrink-0 tabular-nums"
                                      >
                                        Stok {prod.stok}
                                      </Badge>
                                    </div>
                                    <p className="mt-1 text-xs text-muted-foreground">
                                      {prod.match_reasons.join(" · ")}
                                    </p>
                                  </div>
                                  <p className="font-semibold tabular-nums">
                                    {currency.format(prod.harga)}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {res.result_id && canDecide && (
                          <>
                            <Separator />
                            {res.decision === "pending" ? (
                              <div className="flex flex-col gap-2 sm:flex-row">
                                <Input
                                  className="h-10 flex-1"
                                  placeholder="Catatan tindakan atau alasan penolakan..."
                                  value={decisionNotes[res.result_id] ?? ""}
                                  onChange={(e) =>
                                    setDecisionNotes((prev) => ({
                                      ...prev,
                                      [res.result_id!]: e.target.value,
                                    }))
                                  }
                                />
                                <div className="flex gap-2">
                                  <Button
                                    type="button"
                                    variant="destructive"
                                    className="h-10 px-4"
                                    onClick={() =>
                                      void handleDecide(
                                        res.result_id!,
                                        "rejected"
                                      )
                                    }
                                  >
                                    <XIcon data-icon="inline-start" />
                                    Tolak
                                  </Button>
                                  <Button
                                    type="button"
                                    className="h-10 px-4"
                                    onClick={() =>
                                      void handleDecide(
                                        res.result_id!,
                                        "accepted"
                                      )
                                    }
                                  >
                                    <CheckIcon data-icon="inline-start" />
                                    Terima
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              res.decision_note && (
                                <p className="text-xs text-muted-foreground">
                                  <strong className="text-foreground">
                                    Catatan keputusan:
                                  </strong>{" "}
                                  {res.decision_note}
                                </p>
                              )
                            )}
                          </>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}

              {/* Progressive Disclosure: Technical Trace & Derived Facts */}
              <details className="rounded-xl border bg-card p-4 text-sm">
                <summary className="flex cursor-pointer items-center justify-between font-medium">
                  <span>Lihat Detail Analisis & Jejak Aturan</span>
                  <ChevronDownIcon className="size-4 text-muted-foreground" />
                </summary>

                <div className="mt-4 flex flex-col gap-4 border-t pt-4">
                  {Object.keys(consultation.db_facts).length > 0 && (
                    <div className="flex flex-col gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Data Otomatis dari Sistem
                      </p>
                      <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                        {Object.entries(consultation.db_facts).map(([k, v]) => (
                          <div key={k} className="rounded-lg border p-2.5">
                            <dt className="text-muted-foreground">
                              {formatColumnLabel(k)}
                            </dt>
                            <dd className="mt-0.5 font-medium">
                              {typeof v === "string"
                                ? formatEnumValue(v)
                                : formatFactValue(v)}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}

                  {Object.keys(consultation.inferred_facts).length > 0 && (
                    <div className="flex flex-col gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Kesimpulan Antara
                      </p>
                      <dl className="grid gap-2 text-xs sm:grid-cols-2">
                        {Object.entries(consultation.inferred_facts).map(
                          ([k, info]) => (
                            <div key={k} className="rounded-lg border p-2.5">
                              <dt className="text-muted-foreground">
                                {formatColumnLabel(k)}
                              </dt>
                              <dd className="mt-0.5 font-semibold">
                                {typeof info.value === "string"
                                  ? formatEnumValue(info.value)
                                  : formatFactValue(info.value)}{" "}
                                <span className="font-normal text-muted-foreground tabular-nums">
                                  ({(info.cf * 100).toFixed(0)}%)
                                </span>
                              </dd>
                            </div>
                          )
                        )}
                      </dl>
                    </div>
                  )}

                  {consultation.results.some(
                    (r) => r.fired_rules.length > 0
                  ) && (
                    <div className="flex flex-col gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Aturan yang Terpenuhi
                      </p>
                      {consultation.results.flatMap((res) =>
                        res.fired_rules.map((tr) => (
                          <div
                            key={`${res.conclusion_code}-${tr.rule_code}`}
                            className="rounded-lg border bg-muted/20 p-3 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-medium">{tr.rule_name}</span>
                              <span className="text-muted-foreground tabular-nums">
                                Bobot {(tr.cf_rule * 100).toFixed(0)}%
                              </span>
                            </div>
                            <ul className="mt-1.5 list-inside list-disc space-y-0.5 text-muted-foreground">
                              {tr.matched_clauses.map((cl, cIdx) => (
                                <li key={cIdx}>
                                  {formatColumnLabel(cl.fact)} {cl.op}{" "}
                                  {formatFactValue(cl.expected)} (aktual:{" "}
                                  {formatFactValue(cl.actual)})
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </details>
            </section>
          )}
        </div>
      )}

      {/* Right-Side History Sheet */}
      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
        >
          <SheetHeader className="border-b px-6 py-4">
            <SheetTitle className="pr-8">Riwayat Sesi Konsultasi</SheetTitle>
            <SheetDescription>
              Pilih sesi tersimpan untuk meninjau ulang hasil dan keputusan.
            </SheetDescription>
          </SheetHeader>

          <ScrollArea className="min-h-0 flex-1">
            <div className="flex flex-col gap-2.5 px-6 py-5">
              {history.length === 0 ? (
                <Empty className="border-0 py-10">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <HistoryIcon />
                    </EmptyMedia>
                    <EmptyTitle>Belum ada riwayat</EmptyTitle>
                    <EmptyDescription>
                      Gunakan tombol "Analisis & Simpan ke Riwayat" untuk
                      menyimpan hasil diagnosis.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                history.map((item) => {
                  const cid = String(item.consultation_id ?? "")
                  const topResult = item.top_result as Record<
                    string,
                    unknown
                  > | null
                  const createdAt = item.created_at
                    ? new Date(String(item.created_at)).toLocaleString("id-ID")
                    : "-"
                  const decStatus = String(topResult?.decision ?? "pending")
                  return (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => void handleLoadConsultation(cid)}
                      className="flex flex-col gap-1.5 rounded-lg border bg-card p-3.5 text-left text-xs transition-colors hover:bg-accent/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground tabular-nums">
                          {createdAt}
                        </span>
                        {topResult && (
                          <Badge
                            variant="outline"
                            className={cn(
                              "font-medium",
                              getStatusBadgeClass(decStatus)
                            )}
                          >
                            {formatStatusLabel(decStatus)}
                          </Badge>
                        )}
                      </div>
                      <p className="text-sm font-medium text-foreground">
                        {topResult
                          ? String(
                              topResult.kesimpulan_judul ??
                                topResult.kesimpulan_kode
                            )
                          : "Tidak ada kesimpulan"}
                      </p>
                      {topResult && (
                        <p className="text-muted-foreground tabular-nums">
                          Keyakinan{" "}
                          {(Number(topResult.cf_kombinasi ?? 0) * 100).toFixed(
                            0
                          )}
                          % · {String(item.results_count ?? 0)} rekomendasi
                        </p>
                      )}
                    </button>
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
