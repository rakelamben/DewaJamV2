import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react"
import { Link, useParams } from "react-router"
import {
  ArrowLeftIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  SlidersHorizontalIcon,
  Trash2Icon,
  XIcon,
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
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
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
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "cn"
import {
  formatColumnLabel,
  formatStatusLabel,
  formatTableSourceLabel,
  getStatusBadgeClass,
} from "../../../../lib/formatters"
import { createEsRule, getEsDomainRules, updateEsRule } from "../../../../lib/es-api"
import type {
  EsDomainCode,
  EsDomainSummary,
  EsFactDefinition,
  EsKnowledgeReference,
  EsRuleClause,
  EsRuleRow,
} from "../../../../lib/es-types"
import { useAuth } from "../../../auth/AuthContext"

const operators: Array<EsRuleClause["op"]> = [
  "==",
  "!=",
  ">=",
  "<=",
  ">",
  "<",
  "in",
  "not_in",
]

export default function EsRulesPage() {
  const { domainCode } = useParams()
  const code = (domainCode?.toUpperCase() ?? "") as EsDomainCode
  const { session, can } = useAuth()
  const canManage = can("es.rules.manage")

  const [domain, setDomain] = useState<EsDomainSummary | null>(null)
  const [facts, setFacts] = useState<EsFactDefinition[]>([])
  const [rules, setRules] = useState<EsRuleRow[]>([])
  const [knowledgeRefs, setKnowledgeRefs] = useState<EsKnowledgeReference[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  // Filters & Sheet
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "draft" | "archived"
  >("all")
  const [search, setSearch] = useState("")
  const [sheetOpen, setSheetOpen] = useState(false)

  // Create rule form
  const [kode, setKode] = useState("")
  const [nama, setNama] = useState("")
  const [jenisKonklusi, setJenisKonklusi] = useState<
    "intermediate_fact" | "final_conclusion"
  >("final_conclusion")
  const [kesimpulanKode, setKesimpulanKode] = useState("")
  const [kesimpulanNilai, setKesimpulanNilai] = useState("")
  const [kesimpulanJudul, setKesimpulanJudul] = useState("")
  const [penjelasan, setPenjelasan] = useState("")
  const [cfPakar, setCfPakar] = useState("0.85")
  const [prioritas, setPrioritas] = useState("10")
  const [selectedKnowledgeKey, setSelectedKnowledgeKey] = useState("__none__")
  const [clauses, setClauses] = useState<
    Array<{ fact: string; op: EsRuleClause["op"]; value: string; weight: string }>
  >([{ fact: "", op: "==", value: "", weight: "1" }])

  const loadRules = useCallback(async () => {
    if (!session?.access_token || !code) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const data = await getEsDomainRules(session.access_token, code)
      setDomain(data.domain)
      setFacts(data.facts)
      setRules(data.rules)
      setKnowledgeRefs(data.knowledge_references)
      if (data.facts.length > 0 && !clauses[0]?.fact) {
        setClauses([
          { fact: data.facts[0].kode, op: "==", value: "", weight: "1" },
        ])
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal memuat basis aturan domain."
      setError(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }, [session?.access_token, code])

  useEffect(() => {
    void loadRules()
  }, [loadRules])

  const filteredRules = useMemo(() => {
    const q = search.toLowerCase().trim()
    return rules.filter((rule) => {
      if (statusFilter !== "all" && rule.status !== statusFilter) return false
      if (!q) return true
      return [
        rule.kode,
        rule.nama,
        rule.kesimpulan_judul,
        rule.penjelasan,
      ].some((f) => f?.toLowerCase().includes(q))
    })
  }, [rules, statusFilter, search])

  const selectedKnowledge = useMemo(() => {
    if (!selectedKnowledgeKey || selectedKnowledgeKey === "__none__") return null
    return (
      knowledgeRefs.find(
        (kr) => `${kr.table}:${kr.id}` === selectedKnowledgeKey
      ) ?? null
    )
  }, [knowledgeRefs, selectedKnowledgeKey])

  function addClauseRow() {
    const defaultFact = facts[0]?.kode ?? ""
    setClauses((prev) => [
      ...prev,
      { fact: defaultFact, op: "==", value: "", weight: "1" },
    ])
  }

  function removeClauseRow(idx: number) {
    setClauses((prev) =>
      prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev
    )
  }

  async function handleCreateRule(e: FormEvent) {
    e.preventDefault()
    if (!session?.access_token || !canManage) return
    if (
      !kode.trim() ||
      !nama.trim() ||
      !kesimpulanKode.trim() ||
      !kesimpulanJudul.trim() ||
      !penjelasan.trim()
    ) {
      toast.error(
        "Mohon lengkapi kode aturan, nama, kesimpulan, dan penjelasan diagnosis."
      )
      return
    }

    const parsedClauses: EsRuleClause[] = clauses
      .filter((cl) => cl.fact.trim() !== "")
      .map((cl) => {
        const factDef = facts.find((f) => f.kode === cl.fact)
        let parsedValue: unknown = cl.value
        if (cl.op === "in" || cl.op === "not_in") {
          parsedValue = cl.value
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        } else if (factDef?.tipe_nilai === "number") {
          parsedValue = Number(cl.value)
        } else if (factDef?.tipe_nilai === "boolean") {
          parsedValue = cl.value === "true"
        }
        return {
          fact: cl.fact,
          op: cl.op,
          value: parsedValue,
          weight: Number(cl.weight || 1),
        }
      })

    if (parsedClauses.length === 0) {
      toast.error("Minimal 1 klausa kondisi IF wajib diisi.")
      return
    }

    let knowledgeTable: string | null = null
    let knowledgeId: string | null = null
    if (selectedKnowledgeKey !== "__none__" && selectedKnowledgeKey.includes(":")) {
      const [tbl, kid] = selectedKnowledgeKey.split(":")
      knowledgeTable = tbl
      knowledgeId = kid
    }

    setSaving(true)
    try {
      await createEsRule(session.access_token, code, {
        kode: kode.trim().toUpperCase(),
        nama: nama.trim(),
        kondisi: parsedClauses,
        jenis_konklusi: jenisKonklusi,
        kesimpulan_kode: kesimpulanKode.trim(),
        kesimpulan_nilai:
          jenisKonklusi === "intermediate_fact" ? kesimpulanNilai.trim() : null,
        kesimpulan_judul: kesimpulanJudul.trim(),
        penjelasan: penjelasan.trim(),
        rekomendasi: {},
        cf_pakar: Number(cfPakar),
        prioritas: Number(prioritas || 10),
        knowledge_source_table: knowledgeTable,
        knowledge_source_id: knowledgeId,
        status: "active",
      })
      toast.success("Aturan pakar baru berhasil ditambahkan.")
      setKode("")
      setNama("")
      setKesimpulanKode("")
      setKesimpulanNilai("")
      setKesimpulanJudul("")
      setPenjelasan("")
      setSelectedKnowledgeKey("__none__")
      setSheetOpen(false)
      await loadRules()
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menyimpan aturan pakar."
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleStatusChange(
    ruleId: string,
    nextStatus: "draft" | "active" | "archived"
  ) {
    if (!session?.access_token || !canManage) return
    setSaving(true)
    try {
      await updateEsRule(session.access_token, ruleId, { status: nextStatus })
      toast.success(
        `Status aturan diperbarui menjadi ${formatStatusLabel(nextStatus)}.`
      )
      await loadRules()
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Gagal memperbarui status aturan."
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="flex flex-col gap-6 p-4 md:p-6">
      <div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-9 px-2.5 text-muted-foreground"
          render={<Link to={`/internal/es/${code}`} />}
        >
          <ArrowLeftIcon data-icon="inline-start" />
          Kembali ke Diagnosis {domain?.nama ?? ""}
        </Button>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Basis Aturan: {domain?.nama ?? code}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Kelola aturan kondisi dan tingkat keyakinan pakar tanpa mengubah kode
            sistem.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-10 px-4"
            onClick={() => void loadRules()}
            disabled={loading}
          >
            <RefreshCwIcon
              data-icon="inline-start"
              className={loading ? "animate-spin" : undefined}
            />
            Refresh
          </Button>
          {canManage && (
            <Button
              type="button"
              className="h-10 px-4"
              onClick={() => setSheetOpen(true)}
            >
              <PlusIcon data-icon="inline-start" />
              Tambah Aturan
            </Button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col gap-3">
          {[1, 2, 3].map((idx) => (
            <Skeleton key={idx} className="h-32 w-full rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <Alert variant="destructive">
          <AlertTitle>Basis Aturan Gagal Dimuat</AlertTitle>
          <AlertDescription className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadRules()}
            >
              Coba Lagi
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <Card>
          <CardHeader className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="flex items-center gap-2">
                <span>Daftar Aturan Terdaftar</span>
                <Badge variant="secondary" className="tabular-nums">
                  {filteredRules.length}
                </Badge>
              </CardTitle>

              <div className="w-full sm:w-80">
                <InputGroup className="h-10">
                  <InputGroupAddon align="inline-start">
                    <SearchIcon />
                  </InputGroupAddon>
                  <InputGroupInput
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Cari nama aturan atau kesimpulan..."
                    aria-label="Cari aturan"
                  />
                  {search && (
                    <InputGroupAddon align="inline-end">
                      <InputGroupButton
                        size="icon-sm"
                        aria-label="Bersihkan pencarian"
                        onClick={() => setSearch("")}
                      >
                        <XIcon />
                      </InputGroupButton>
                    </InputGroupAddon>
                  )}
                </InputGroup>
              </div>
            </div>

            <ToggleGroup
              value={[statusFilter]}
              onValueChange={(values) => {
                const next = values.find((v) => v !== statusFilter) ?? values[0]
                if (next) setStatusFilter(next as typeof statusFilter)
              }}
              variant="outline"
              className="flex flex-wrap gap-1.5"
            >
              <ToggleGroupItem value="all" className="h-9 px-3.5 text-sm">
                Semua
              </ToggleGroupItem>
              <ToggleGroupItem value="active" className="h-9 px-3.5 text-sm">
                Aktif
              </ToggleGroupItem>
              <ToggleGroupItem value="draft" className="h-9 px-3.5 text-sm">
                Draf
              </ToggleGroupItem>
              <ToggleGroupItem value="archived" className="h-9 px-3.5 text-sm">
                Diarsipkan
              </ToggleGroupItem>
            </ToggleGroup>
          </CardHeader>

          <CardContent className="flex flex-col gap-3">
            {filteredRules.length === 0 ? (
              <Empty className="border-0 py-10">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <SlidersHorizontalIcon />
                  </EmptyMedia>
                  <EmptyTitle>Belum ada aturan yang cocok</EmptyTitle>
                  <EmptyDescription>
                    {search || statusFilter !== "all"
                      ? "Coba ubah filter status atau kata kunci pencarian."
                      : "Klik tombol Tambah Aturan di kanan atas untuk membuat aturan baru."}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              filteredRules.map((rule) => (
                <article
                  key={rule.rule_id}
                  className="flex flex-col gap-3 rounded-xl border bg-card p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-muted-foreground">
                          {rule.kode}
                        </span>
                        <Badge
                          variant="outline"
                          className={cn(
                            "font-medium",
                            getStatusBadgeClass(rule.status)
                          )}
                        >
                          {formatStatusLabel(rule.status)}
                        </Badge>
                        <Badge variant="secondary">
                          {rule.jenis_konklusi === "intermediate_fact"
                            ? "Fakta Antara"
                            : "Konklusi Akhir"}
                        </Badge>
                      </div>
                      <h2 className="text-base font-semibold">{rule.nama}</h2>
                    </div>

                    <div className="text-right text-xs tabular-nums">
                      <p className="font-semibold">
                        Keyakinan {(Number(rule.cf_pakar) * 100).toFixed(0)}%
                      </p>
                      <p className="text-muted-foreground">
                        Prioritas #{rule.prioritas}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-lg border bg-muted/25 p-3 text-xs">
                    <p className="font-semibold text-muted-foreground">
                      Jika Kondisi Terpenuhi:
                    </p>
                    <ul className="mt-1 list-inside list-disc space-y-0.5">
                      {rule.kondisi.map((cl, idx) => (
                        <li key={idx}>
                          <span className="font-medium">
                            {formatColumnLabel(cl.fact)}
                          </span>{" "}
                          <span className="font-mono">{cl.op}</span>{" "}
                          {JSON.stringify(cl.value)}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-2 font-semibold text-muted-foreground">
                      Maka Kesimpulan:{" "}
                      <span className="text-foreground">
                        {rule.kesimpulan_judul}
                      </span>
                    </p>
                  </div>

                  <p className="text-sm text-muted-foreground">
                    {rule.penjelasan}
                  </p>

                  {canManage && (
                    <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-3">
                      {rule.status !== "active" && (
                        <Button
                          type="button"
                          size="sm"
                          className="h-9 px-3.5"
                          onClick={() =>
                            void handleStatusChange(rule.rule_id, "active")
                          }
                          disabled={saving}
                        >
                          Aktifkan
                        </Button>
                      )}
                      {rule.status !== "draft" && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-9 px-3.5"
                          onClick={() =>
                            void handleStatusChange(rule.rule_id, "draft")
                          }
                          disabled={saving}
                        >
                          Jadikan Draf
                        </Button>
                      )}
                      {rule.status !== "archived" && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-9 px-3.5"
                          onClick={() =>
                            void handleStatusChange(rule.rule_id, "archived")
                          }
                          disabled={saving}
                        >
                          Arsipkan
                        </Button>
                      )}
                    </div>
                  )}
                </article>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {/* Right-Side Create Rule Sheet */}
      {canManage && (
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent
            side="right"
            className="flex w-full flex-col gap-0 p-0 sm:max-w-xl"
          >
            <SheetHeader className="border-b px-6 py-4">
              <SheetTitle className="pr-8">Tambah Aturan Pakar Baru</SheetTitle>
              <SheetDescription>
                Susun kondisi premis dan kesimpulan diagnosis untuk domain{" "}
                {domain?.nama ?? code}.
              </SheetDescription>
            </SheetHeader>

            <form
              onSubmit={(e) => void handleCreateRule(e)}
              className="flex min-h-0 flex-1 flex-col"
            >
              <ScrollArea className="min-h-0 flex-1">
                <div className="flex flex-col gap-4 px-6 py-5">
                  <FieldGroup>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field>
                        <FieldLabel htmlFor="rule-kode">Kode aturan</FieldLabel>
                        <Input
                          id="rule-kode"
                          className="h-10"
                          placeholder="Misal: R_CUSTOM_01"
                          value={kode}
                          onChange={(e) => setKode(e.target.value)}
                          required
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="rule-nama">Nama aturan</FieldLabel>
                        <Input
                          id="rule-nama"
                          className="h-10"
                          placeholder="Deskripsi singkat aturan"
                          value={nama}
                          onChange={(e) => setNama(e.target.value)}
                          required
                        />
                      </Field>
                    </div>

                    <div className="flex flex-col gap-3 rounded-lg border bg-muted/20 p-3.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold">
                          Kondisi Premis (IF)
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8"
                          onClick={addClauseRow}
                        >
                          <PlusIcon data-icon="inline-start" />
                          Klausa
                        </Button>
                      </div>

                      {clauses.map((cl, idx) => {
                        const selectedFact = facts.find(
                          (f) => f.kode === cl.fact
                        )
                        return (
                          <div
                            key={idx}
                            className="flex flex-col gap-2 border-t pt-2.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs text-muted-foreground">
                                Kondisi #{idx + 1}
                              </span>
                              {clauses.length > 1 && (
                                <Button
                                  type="button"
                                  size="icon-xs"
                                  variant="ghost"
                                  className="text-destructive"
                                  onClick={() => removeClauseRow(idx)}
                                  aria-label={`Hapus kondisi ${idx + 1}`}
                                >
                                  <Trash2Icon />
                                </Button>
                              )}
                            </div>

                            <Select
                              value={cl.fact}
                              onValueChange={(val) =>
                                setClauses((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? { ...item, fact: val ?? "" }
                                      : item
                                  )
                                )
                              }
                            >
                              <SelectTrigger className="h-9 w-full text-xs">
                                <SelectValue placeholder="Pilih fakta...">
                                  {selectedFact
                                    ? `${selectedFact.nama} (${formatColumnLabel(selectedFact.kode)})`
                                    : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                <SelectGroup>
                                  {facts.map((f) => (
                                    <SelectItem key={f.kode} value={f.kode}>
                                      {f.nama} ({formatColumnLabel(f.kode)})
                                    </SelectItem>
                                  ))}
                                </SelectGroup>
                              </SelectContent>
                            </Select>

                            <div className="grid grid-cols-3 gap-2">
                              <Select
                                value={cl.op}
                                onValueChange={(val) =>
                                  setClauses((prev) =>
                                    prev.map((item, i) =>
                                      i === idx
                                        ? {
                                            ...item,
                                            op:
                                              (val as EsRuleClause["op"]) ??
                                              "==",
                                          }
                                        : item
                                    )
                                  )
                                }
                              >
                                <SelectTrigger className="h-9 w-full font-mono text-xs">
                                  <SelectValue>{cl.op}</SelectValue>
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectGroup>
                                    {operators.map((op) => (
                                      <SelectItem key={op} value={op}>
                                        {op}
                                      </SelectItem>
                                    ))}
                                  </SelectGroup>
                                </SelectContent>
                              </Select>

                              <Input
                                className="col-span-2 h-9 text-xs"
                                placeholder="Nilai pembanding..."
                                value={cl.value}
                                onChange={(e) =>
                                  setClauses((prev) =>
                                    prev.map((item, i) =>
                                      i === idx
                                        ? { ...item, value: e.target.value }
                                        : item
                                    )
                                  )
                                }
                              />
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    <Field>
                      <FieldLabel>Jenis kesimpulan</FieldLabel>
                      <Select
                        value={jenisKonklusi}
                        onValueChange={(val) =>
                          setJenisKonklusi(
                            (val as typeof jenisKonklusi) ?? "final_conclusion"
                          )
                        }
                      >
                        <SelectTrigger className="h-10 w-full">
                          <SelectValue>
                            {jenisKonklusi === "intermediate_fact"
                              ? "Fakta Antara"
                              : "Konklusi Akhir (Rekomendasi / Diagnosis)"}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="final_conclusion">
                              Konklusi Akhir (Rekomendasi / Diagnosis)
                            </SelectItem>
                            <SelectItem value="intermediate_fact">
                              Fakta Antara
                            </SelectItem>
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field>
                        <FieldLabel htmlFor="rule-kesimpulan-kode">
                          Kode kesimpulan
                        </FieldLabel>
                        <Input
                          id="rule-kesimpulan-kode"
                          className="h-10"
                          placeholder="Misal: QC_REJECT_SUPPLIER"
                          value={kesimpulanKode}
                          onChange={(e) => setKesimpulanKode(e.target.value)}
                          required
                        />
                      </Field>

                      <Field>
                        <FieldLabel htmlFor="rule-judul">
                          Judul kesimpulan
                        </FieldLabel>
                        <Input
                          id="rule-judul"
                          className="h-10"
                          placeholder="Judul hasil diagnosis"
                          value={kesimpulanJudul}
                          onChange={(e) => setKesimpulanJudul(e.target.value)}
                          required
                        />
                      </Field>
                    </div>

                    {jenisKonklusi === "intermediate_fact" && (
                      <Field>
                        <FieldLabel htmlFor="rule-kesimpulan-nilai">
                          Nilai fakta antara
                        </FieldLabel>
                        <Input
                          id="rule-kesimpulan-nilai"
                          className="h-10"
                          placeholder="Misal: active_water"
                          value={kesimpulanNilai}
                          onChange={(e) => setKesimpulanNilai(e.target.value)}
                          required
                        />
                      </Field>
                    )}

                    <Field>
                      <FieldLabel htmlFor="rule-penjelasan">
                        Penjelasan & alasan teknis
                      </FieldLabel>
                      <Textarea
                        id="rule-penjelasan"
                        rows={3}
                        value={penjelasan}
                        onChange={(e) => setPenjelasan(e.target.value)}
                        placeholder="Uraikan alasan pakar dan tindakan yang harus diambil..."
                        required
                      />
                    </Field>

                    <div className="grid grid-cols-2 gap-3">
                      <Field>
                        <FieldLabel htmlFor="rule-cf">
                          CF Pakar (-1.0 s.d 1.0)
                        </FieldLabel>
                        <Input
                          id="rule-cf"
                          type="number"
                          min="-1"
                          max="1"
                          step="0.05"
                          className="h-10 tabular-nums"
                          value={cfPakar}
                          onChange={(e) => setCfPakar(e.target.value)}
                          required
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="rule-prio">
                          Prioritas evaluasi
                        </FieldLabel>
                        <Input
                          id="rule-prio"
                          type="number"
                          min="1"
                          max="999"
                          className="h-10 tabular-nums"
                          value={prioritas}
                          onChange={(e) => setPrioritas(e.target.value)}
                          required
                        />
                      </Field>
                    </div>

                    {knowledgeRefs.length > 0 && (
                      <Field>
                        <FieldLabel>
                          Tautan referensi SOP / KMS (opsional)
                        </FieldLabel>
                        <Select
                          value={selectedKnowledgeKey}
                          onValueChange={(val) =>
                            setSelectedKnowledgeKey(val ?? "__none__")
                          }
                        >
                          <SelectTrigger className="h-10 w-full">
                            <SelectValue>
                              {selectedKnowledge
                                ? `${formatTableSourceLabel(selectedKnowledge.table)} — ${selectedKnowledge.label}`
                                : "Tanpa tautan dokumen KMS"}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectItem value="__none__">
                                Tanpa tautan dokumen KMS
                              </SelectItem>
                              {knowledgeRefs.map((kr) => (
                                <SelectItem
                                  key={`${kr.table}:${kr.id}`}
                                  value={`${kr.table}:${kr.id}`}
                                >
                                  {formatTableSourceLabel(kr.table)} — {kr.label}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </Field>
                    )}
                  </FieldGroup>
                </div>
              </ScrollArea>

              <SheetFooter className="flex flex-row justify-end gap-2 border-t px-6 py-4">
                <Button
                  type="button"
                  variant="outline"
                  className="h-10"
                  disabled={saving}
                  onClick={() => setSheetOpen(false)}
                >
                  Batal
                </Button>
                <Button type="submit" className="h-10 px-5" disabled={saving}>
                  {saving ? "Menyimpan..." : "Simpan Aturan"}
                </Button>
              </SheetFooter>
            </form>
          </SheetContent>
        </Sheet>
      )}
    </main>
  )
}
