import { useCallback, useEffect, useState } from "react"
import { useSearchParams } from "react-router"
import {
  AlertTriangleIcon,
  ClipboardCheckIcon,
  FileTextIcon,
  PrinterIcon,
  SaveIcon,
  SparklesIcon,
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
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "cn"
import {
  formatPriorityLabel,
  formatStatusLabel,
  getPriorityBadgeClass,
  getStatusBadgeClass,
} from "../../../../lib/formatters"
import {
  createEisBriefing,
  createEisDecision,
  getEisBriefings,
  getEisDecisions,
  updateEisBriefingStatus,
  updateEisDecision,
} from "../../../../lib/eis-api"
import type { EisBriefing, EisDecisionLog } from "../../../../lib/eis-types"
import { useAuth } from "../../../auth/AuthContext"

const isoDate = (d: Date) => d.toISOString().slice(0, 10)
const today = new Date()
const startMonth = new Date(today.getFullYear(), today.getMonth(), 1)

const BRIEFING_TYPE_LABELS: Record<string, string> = {
  weekly: "Mingguan",
  monthly: "Bulanan",
  quarterly: "Kuartalan",
  yearly: "Tahunan",
}

export default function EisDecisionsPage() {
  const { session, can } = useAuth()
  const canManageDecisions = can("eis.decision.manage")
  const [searchParams] = useSearchParams()
  const [tab, setTab] = useState<"decisions" | "briefings">("decisions")
  const [decisions, setDecisions] = useState<EisDecisionLog[]>([])
  const [briefings, setBriefings] = useState<EisBriefing[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [judul, setJudul] = useState(searchParams.get("title") ?? "")
  const [keputusan, setKeputusan] = useState("")
  const [alasan, setAlasan] = useState("")
  const [prioritas, setPrioritas] = useState<"low" | "normal" | "high" | "critical">("high")
  const [tindakLanjut, setTindakLanjut] = useState("")
  const [dueDate, setDueDate] = useState("")

  const [brJudul, setBrJudul] = useState("")
  const [brTipe, setBrTipe] = useState<"weekly" | "monthly" | "quarterly" | "yearly">("monthly")
  const [brFrom, setBrFrom] = useState(isoDate(startMonth))
  const [brTo, setBrTo] = useState(isoDate(today))

  const load = useCallback(async () => {
    if (!session) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const [dec, br] = await Promise.all([
        getEisDecisions(session.access_token),
        getEisBriefings(session.access_token),
      ])
      setDecisions(dec)
      setBriefings(br)
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal memuat Decision Log & Briefings."
      setError(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }, [session])

  useEffect(() => {
    void load()
  }, [load])

  async function handleCreateDecision(e: React.FormEvent) {
    e.preventDefault()
    if (!session || !judul.trim() || !keputusan.trim()) {
      toast.error("Judul dan uraian keputusan wajib diisi.")
      return
    }
    setSaving(true)
    try {
      await createEisDecision(session.access_token, {
        judul: judul.trim(),
        keputusan: keputusan.trim(),
        alasan: alasan.trim() || undefined,
        prioritas,
        tindak_lanjut: tindakLanjut.trim() || undefined,
        due_date: dueDate || undefined,
        reference_table: searchParams.get("ref_table") || undefined,
        reference_id: searchParams.get("ref_id") || undefined,
      })
      toast.success("Executive Decision Log berhasil dicatat.")
      setJudul("")
      setKeputusan("")
      setAlasan("")
      setTindakLanjut("")
      setDueDate("")
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mencatat keputusan.")
    } finally {
      setSaving(false)
    }
  }

  async function handleDecisionStatus(
    id: string,
    status: "in_progress" | "completed" | "cancelled"
  ) {
    if (!session) return
    try {
      await updateEisDecision(session.access_token, id, { status })
      toast.success(`Status keputusan diperbarui menjadi ${formatStatusLabel(status)}.`)
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui status keputusan.")
    }
  }

  async function handleCreateBriefing(e: React.FormEvent) {
    e.preventDefault()
    if (!session || !brJudul.trim()) {
      toast.error("Judul Executive Briefing wajib diisi.")
      return
    }
    setSaving(true)
    try {
      await createEisBriefing(session.access_token, {
        judul: brJudul.trim(),
        periode_mulai: brFrom,
        periode_selesai: brTo,
        tipe_periode: brTipe,
        auto_populate: true,
      })
      toast.success("Draft Executive Briefing otomatis berhasil disusun.")
      setBrJudul("")
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyusun Executive Briefing.")
    } finally {
      setSaving(false)
    }
  }

  async function handleBriefingStatus(id: string, status: "published" | "archived") {
    if (!session) return
    try {
      await updateEisBriefingStatus(session.access_token, id, status)
      toast.success(`Status briefing diperbarui menjadi ${formatStatusLabel(status)}.`)
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui status briefing.")
    }
  }

  return (
    <main className="grid gap-6 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-5 print:hidden">
        <div className="max-w-2xl space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">
            Executive Decision Log &amp; Executive Briefings
          </h1>
          <p className="text-sm text-muted-foreground">
            Dokumentasikan keputusan strategis beserta tindak lanjutnya, dan susun ringkasan
            eksekutif berkala secara otomatis dari KPI serta Exception aktif.
          </p>
        </div>
      </header>

      <div className="print:hidden">
        <ToggleGroup
          value={[tab]}
          onValueChange={(vals) => {
            const picked = vals[0] as "decisions" | "briefings" | undefined
            if (picked) setTab(picked)
          }}
        >
          <ToggleGroupItem value="decisions">Executive Decision Log ({decisions.length})</ToggleGroupItem>
          <ToggleGroupItem value="briefings">Executive Briefings ({briefings.length})</ToggleGroupItem>
        </ToggleGroup>
      </div>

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
          <AlertTitle>Gagal Memuat Data</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-4">
            <span>{error}</span>
            <Button type="button" size="sm" variant="outline" onClick={() => void load()}>
              Coba Lagi
            </Button>
          </AlertDescription>
        </Alert>
      ) : tab === "decisions" ? (
        <div className="grid gap-6 lg:grid-cols-3">
          {canManageDecisions && (
            <Card className="print:hidden">
              <CardHeader>
                <CardTitle className="text-base">Catat Keputusan Eksekutif Baru</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={(e) => void handleCreateDecision(e)} className="grid gap-4">
                  <FieldGroup>
                    <Field>
                      <FieldLabel htmlFor="dec-judul">Judul Keputusan</FieldLabel>
                      <Input
                        id="dec-judul"
                        placeholder="Contoh: Tambah PO Seiko Diver 20 Unit"
                        value={judul}
                        onChange={(e) => setJudul(e.target.value)}
                        required
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="dec-isi">Uraian Keputusan</FieldLabel>
                      <Textarea
                        id="dec-isi"
                        rows={3}
                        placeholder="Tuliskan keputusan final pimpinan..."
                        value={keputusan}
                        onChange={(e) => setKeputusan(e.target.value)}
                        required
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="dec-alasan">Alasan / Dasar Data (Opsional)</FieldLabel>
                      <Input
                        id="dec-alasan"
                        placeholder="Misal: Exception stok rendah & DSS Restock"
                        value={alasan}
                        onChange={(e) => setAlasan(e.target.value)}
                      />
                    </Field>
                    <div className="grid grid-cols-2 gap-3">
                      <Field>
                        <FieldLabel>Prioritas</FieldLabel>
                        <Select
                          value={prioritas}
                          onValueChange={(v) => v && setPrioritas(v as typeof prioritas)}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue>{formatPriorityLabel(prioritas)}</SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectItem value="low">Rendah</SelectItem>
                              <SelectItem value="normal">Normal</SelectItem>
                              <SelectItem value="high">Tinggi</SelectItem>
                              <SelectItem value="critical">Kritis</SelectItem>
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="dec-due">Tenggat Waktu</FieldLabel>
                        <Input
                          id="dec-due"
                          type="date"
                          value={dueDate}
                          onChange={(e) => setDueDate(e.target.value)}
                        />
                      </Field>
                    </div>
                    <Field>
                      <FieldLabel htmlFor="dec-tl">Rencana Tindak Lanjut</FieldLabel>
                      <Input
                        id="dec-tl"
                        placeholder="Langkah operasional yang ditugaskan..."
                        value={tindakLanjut}
                        onChange={(e) => setTindakLanjut(e.target.value)}
                      />
                    </Field>
                  </FieldGroup>
                  <Button type="submit" disabled={saving} className="w-full">
                    <SaveIcon data-icon="inline-start" />
                    {saving ? "Menyimpan..." : "Simpan Decision Log"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <section
            className={
              canManageDecisions
                ? "grid content-start gap-3 lg:col-span-2"
                : "grid content-start gap-3 lg:col-span-3"
            }
            aria-label="Daftar decision log"
          >
            {decisions.length === 0 ? (
              <Empty className="border py-10">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <ClipboardCheckIcon />
                  </EmptyMedia>
                  <EmptyTitle>Belum Ada Decision Log</EmptyTitle>
                  <EmptyDescription>
                    Catat keputusan strategis untuk melacak status eksekusi dan akuntabilitasnya.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              decisions.map((dec) => (
                <Card key={dec.decision_id}>
                  <CardHeader className="pb-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            variant="outline"
                            className={cn("font-medium", getPriorityBadgeClass(dec.prioritas))}
                          >
                            {formatPriorityLabel(dec.prioritas)}
                          </Badge>
                          <Badge
                            variant="outline"
                            className={cn("font-medium", getStatusBadgeClass(dec.status))}
                          >
                            {formatStatusLabel(dec.status)}
                          </Badge>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {dec.tanggal_keputusan}
                          </span>
                        </div>
                        <CardTitle className="text-base">{dec.judul}</CardTitle>
                      </div>
                      {dec.due_date && (
                        <span className="text-xs text-muted-foreground tabular-nums">
                          Tenggat: {dec.due_date}
                        </span>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="grid gap-2.5">
                    <p className="text-sm">{dec.keputusan}</p>
                    {dec.alasan && (
                      <p className="text-xs text-muted-foreground">Dasar: {dec.alasan}</p>
                    )}
                    {dec.tindak_lanjut && (
                      <p className="text-xs text-muted-foreground">
                        Tindak Lanjut: {dec.tindak_lanjut}
                      </p>
                    )}
                    {canManageDecisions && (
                      <div className="flex flex-wrap justify-end gap-2 border-t pt-2.5 print:hidden">
                        {dec.status === "open" && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void handleDecisionStatus(dec.decision_id, "in_progress")}
                          >
                            Mulai Kerjakan
                          </Button>
                        )}
                        {dec.status !== "completed" && dec.status !== "cancelled" && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => void handleDecisionStatus(dec.decision_id, "completed")}
                          >
                            Tandai Selesai
                          </Button>
                        )}
                        {dec.status !== "cancelled" && dec.status !== "completed" && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => void handleDecisionStatus(dec.decision_id, "cancelled")}
                          >
                            Batalkan
                          </Button>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))
            )}
          </section>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {canManageDecisions && (
            <Card className="print:hidden">
              <CardHeader>
                <CardTitle className="text-base">Susun Executive Briefing Otomatis</CardTitle>
                <CardDescription>
                  Menarik highlight keuangan, risiko exception aktif, dan rekomendasi lintas modul
                  secara otomatis.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={(e) => void handleCreateBriefing(e)} className="grid gap-4">
                  <FieldGroup>
                    <Field>
                      <FieldLabel htmlFor="br-judul">Judul Briefing</FieldLabel>
                      <Input
                        id="br-judul"
                        placeholder="Misal: Executive Briefing Desember 2026"
                        value={brJudul}
                        onChange={(e) => setBrJudul(e.target.value)}
                        required
                      />
                    </Field>
                    <Field>
                      <FieldLabel>Tipe Periode</FieldLabel>
                      <Select value={brTipe} onValueChange={(v) => v && setBrTipe(v as typeof brTipe)}>
                        <SelectTrigger className="w-full">
                          <SelectValue>{BRIEFING_TYPE_LABELS[brTipe]}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="weekly">Mingguan</SelectItem>
                            <SelectItem value="monthly">Bulanan</SelectItem>
                            <SelectItem value="quarterly">Kuartalan</SelectItem>
                            <SelectItem value="yearly">Tahunan</SelectItem>
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>
                    <div className="grid grid-cols-2 gap-3">
                      <Field>
                        <FieldLabel htmlFor="br-from">Mulai</FieldLabel>
                        <Input
                          id="br-from"
                          type="date"
                          value={brFrom}
                          onChange={(e) => setBrFrom(e.target.value)}
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="br-to">Sampai</FieldLabel>
                        <Input
                          id="br-to"
                          type="date"
                          value={brTo}
                          onChange={(e) => setBrTo(e.target.value)}
                        />
                      </Field>
                    </div>
                  </FieldGroup>
                  <Button type="submit" disabled={saving} className="w-full">
                    <SparklesIcon data-icon="inline-start" />
                    {saving ? "Menyusun..." : "Generate Draft Briefing"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <section
            className={
              canManageDecisions
                ? "grid content-start gap-4 lg:col-span-2 print:lg:col-span-3"
                : "grid content-start gap-4 lg:col-span-3"
            }
            aria-label="Daftar executive briefings"
          >
            {briefings.length === 0 ? (
              <Empty className="border py-10">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <FileTextIcon />
                  </EmptyMedia>
                  <EmptyTitle>Belum Ada Executive Briefing</EmptyTitle>
                  <EmptyDescription>
                    Susun ringkasan eksekutif otomatis dari performa keuangan dan exception periode ini.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              briefings.map((br) => (
                <Card key={br.briefing_id}>
                  <CardHeader className="pb-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {BRIEFING_TYPE_LABELS[br.tipe_periode] ?? br.tipe_periode} · {br.periode_mulai} s.d.{" "}
                        {br.periode_selesai}
                      </span>
                      <Badge
                        variant="outline"
                        className={cn("font-medium", getStatusBadgeClass(br.status))}
                      >
                        {formatStatusLabel(br.status)}
                      </Badge>
                    </div>
                    <CardTitle className="text-base">{br.judul}</CardTitle>
                  </CardHeader>
                  <CardContent className="grid gap-3 text-sm">
                    {br.ringkasan && <p className="leading-relaxed">{br.ringkasan}</p>}
                    <div className="grid gap-3 rounded-md border bg-muted/20 p-3 text-xs sm:grid-cols-3">
                      <div>
                        <p className="font-semibold uppercase text-muted-foreground">Highlights</p>
                        <ul className="mt-1 list-inside list-disc space-y-1">
                          {(br.highlights ?? []).map((h, i) => (
                            <li key={i}>{String(h)}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="font-semibold uppercase text-muted-foreground">Risiko Aktif</p>
                        <ul className="mt-1 list-inside list-disc space-y-1">
                          {(br.risks ?? []).map((r, i) => (
                            <li key={i}>{String(r)}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="font-semibold uppercase text-muted-foreground">Rekomendasi</p>
                        <ul className="mt-1 list-inside list-disc space-y-1">
                          {(br.recommendations ?? []).map((rec, i) => (
                            <li key={i}>{String(rec)}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                    <div className="flex flex-wrap justify-end gap-2 print:hidden">
                      <Button type="button" size="sm" variant="outline" onClick={() => window.print()}>
                        <PrinterIcon data-icon="inline-start" />
                        Cetak / Simpan PDF
                      </Button>
                      {canManageDecisions && br.status !== "published" && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => void handleBriefingStatus(br.briefing_id, "published")}
                        >
                          Publikasikan
                        </Button>
                      )}
                      {canManageDecisions && br.status !== "archived" && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => void handleBriefingStatus(br.briefing_id, "archived")}
                        >
                          Arsipkan
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </section>
        </div>
      )}
    </main>
  )
}
