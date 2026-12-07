import { useCallback, useEffect, useState } from "react"
import { useSearchParams } from "react-router"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { useAuth } from "../../../auth/AuthContext"
import {
  createEisBriefing,
  createEisDecision,
  getEisBriefings,
  getEisDecisions,
  updateEisBriefingStatus,
  updateEisDecision,
} from "../../../../lib/eis-api"
import type { EisBriefing, EisDecisionLog } from "../../../../lib/eis-types"
import { formatPriorityLabel, formatStatusLabel, formatTitleCase } from "../../../../lib/formatters"
import { toast } from "sonner"

const isoDate = (d: Date) => d.toISOString().slice(0, 10)
const today = new Date()
const startMonth = new Date(today.getFullYear(), today.getMonth(), 1)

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

  // Decision form
  const [judul, setJudul] = useState(searchParams.get("title") ?? "")
  const [keputusan, setKeputusan] = useState("")
  const [alasan, setAlasan] = useState("")
  const [prioritas, setPrioritas] = useState<"low" | "normal" | "high" | "critical">("high")
  const [tindakLanjut, setTindakLanjut] = useState("")
  const [dueDate, setDueDate] = useState("")

  // Briefing form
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
      toast.success(`Status keputusan diperbarui menjadi ${status}.`)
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
      toast.success(`Status briefing diperbarui menjadi ${status}.`)
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui status briefing.")
    }
  }

  return (
    <main className="grid gap-6 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-5">
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
            EIS / Tata Kelola Keputusan & Pelaporan Pimpinan
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            Executive Decision Log & Executive Briefings
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Dokumentasikan keputusan strategis beserta tindak lanjutnya, dan susun ringkasan eksekutif
            berkala secara otomatis dari KPI dan Exception aktif.
          </p>
        </div>
      </header>

      <div role="tablist" aria-label="Menu tata kelola eksekutif" className="flex flex-wrap gap-2 border-b pb-3">
        <Button
          type="button"
          role="tab"
          aria-selected={tab === "decisions"}
          variant={tab === "decisions" ? "default" : "outline"}
          onClick={() => setTab("decisions")}
          className="min-h-10"
        >
          Executive Decision Log ({decisions.length})
        </Button>
        <Button
          type="button"
          role="tab"
          aria-selected={tab === "briefings"}
          variant={tab === "briefings" ? "default" : "outline"}
          onClick={() => setTab("briefings")}
          className="min-h-10"
        >
          Executive Briefings ({briefings.length})
        </Button>
      </div>

      {loading ? (
        <Card>
          <CardContent className="h-56 animate-pulse bg-muted/40" />
        </Card>
      ) : error ? (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardHeader>
            <CardTitle className="text-base text-destructive">Gagal Memuat Data</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between gap-4 text-sm">
            <p className="text-muted-foreground">{error}</p>
            <Button type="button" variant="outline" onClick={() => void load()}>
              Coba Lagi
            </Button>
          </CardContent>
        </Card>
      ) : tab === "decisions" ? (
        <div className="grid gap-6 lg:grid-cols-3">
          {canManageDecisions && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Catat Keputusan Eksekutif Baru</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void handleCreateDecision(e)} className="grid gap-3 text-sm">
                <div>
                  <label htmlFor="dec-judul" className="mb-1 block text-xs font-medium">
                    Judul Keputusan
                  </label>
                  <Input
                    id="dec-judul"
                    placeholder="Contoh: Tambah PO Seiko Diver 20 Unit"
                    value={judul}
                    onChange={(e) => setJudul(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="dec-isi" className="mb-1 block text-xs font-medium">
                    Uraian Keputusan
                  </label>
                  <textarea
                    id="dec-isi"
                    rows={3}
                    className="w-full rounded-md border bg-background p-2.5 text-xs"
                    placeholder="Tuliskan keputusan final pimpinan..."
                    value={keputusan}
                    onChange={(e) => setKeputusan(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="dec-alasan" className="mb-1 block text-xs font-medium">
                    Alasan / Dasar Data (Opsional)
                  </label>
                  <Input
                    id="dec-alasan"
                    placeholder="Misal: Exception LOW_STOCK & DSS Restock Rank #1"
                    value={alasan}
                    onChange={(e) => setAlasan(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="dec-prio" className="mb-1 block text-xs font-medium">
                      Prioritas
                    </label>
                    <select
                      id="dec-prio"
                      className="h-10 w-full rounded-md border bg-background px-2.5 text-xs"
                      value={prioritas}
                      onChange={(e) => setPrioritas(e.target.value as typeof prioritas)}
                    >
                      <option value="low">Low</option>
                      <option value="normal">Normal</option>
                      <option value="high">High</option>
                      <option value="critical">Critical</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="dec-due" className="mb-1 block text-xs font-medium">
                      Tenggat Waktu
                    </label>
                    <Input id="dec-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                  </div>
                </div>
                <div>
                  <label htmlFor="dec-tl" className="mb-1 block text-xs font-medium">
                    Rencana Tindak Lanjut
                  </label>
                  <Input
                    id="dec-tl"
                    placeholder="Langkah operasional yang ditugaskan..."
                    value={tindakLanjut}
                    onChange={(e) => setTindakLanjut(e.target.value)}
                  />
                </div>
                <Button type="submit" disabled={saving} className="min-h-10 w-full">
                  {saving ? "Menyimpan..." : "Simpan Decision Log"}
                </Button>
              </form>
            </CardContent>
          </Card>
          )}

          <section
            className={canManageDecisions ? "grid content-start gap-3 lg:col-span-2" : "grid content-start gap-3 lg:col-span-3"}
            aria-label="Daftar decision log"
          >
            {decisions.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center text-sm text-muted-foreground">
                  Belum ada catatan keputusan eksekutif.
                </CardContent>
              </Card>
            ) : (
              decisions.map((dec) => (
                <Card key={dec.decision_id}>
                  <CardContent className="grid gap-3 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={dec.prioritas === "critical" ? "destructive" : "secondary"}>
                            {formatPriorityLabel(dec.prioritas)}
                          </Badge>
                          <Badge variant={dec.status === "completed" ? "default" : "outline"}>
                            {formatStatusLabel(dec.status)}
                          </Badge>
                          <span className="font-mono text-xs text-muted-foreground">
                            {dec.tanggal_keputusan}
                          </span>
                        </div>
                        <h2 className="mt-1.5 text-base font-semibold">{dec.judul}</h2>
                      </div>
                      {dec.due_date && (
                        <span className="font-mono text-xs text-muted-foreground">
                          Tenggat: {dec.due_date}
                        </span>
                      )}
                    </div>
                    <p className="text-sm">{dec.keputusan}</p>
                    {dec.alasan && (
                      <p className="text-xs text-muted-foreground">Dasar: {dec.alasan}</p>
                    )}
                    {dec.tindak_lanjut && (
                      <p className="text-xs text-muted-foreground">Tindak Lanjut: {dec.tindak_lanjut}</p>
                    )}
                    {canManageDecisions && (
                      <div className="flex flex-wrap justify-end gap-2 border-t pt-2.5">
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
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Susun Executive Briefing Otomatis</CardTitle>
              <p className="text-xs text-muted-foreground">
                Menarik highlight keuangan, risiko exception aktif, dan rekomendasi lintas modul secara otomatis.
              </p>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void handleCreateBriefing(e)} className="grid gap-3 text-sm">
                <div>
                  <label htmlFor="br-judul" className="mb-1 block text-xs font-medium">
                    Judul Briefing
                  </label>
                  <Input
                    id="br-judul"
                    placeholder="Misal: Executive Briefing November 2026"
                    value={brJudul}
                    onChange={(e) => setBrJudul(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="br-tipe" className="mb-1 block text-xs font-medium">
                    Tipe Periode
                  </label>
                  <select
                    id="br-tipe"
                    className="h-10 w-full rounded-md border bg-background px-2.5 text-xs"
                    value={brTipe}
                    onChange={(e) => setBrTipe(e.target.value as typeof brTipe)}
                  >
                    <option value="weekly">Mingguan (Weekly)</option>
                    <option value="monthly">Bulanan (Monthly)</option>
                    <option value="quarterly">Kuartalan (Quarterly)</option>
                    <option value="yearly">Tahunan (Yearly)</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="br-from" className="mb-1 block text-xs font-medium">
                      Mulai
                    </label>
                    <Input id="br-from" type="date" value={brFrom} onChange={(e) => setBrFrom(e.target.value)} />
                  </div>
                  <div>
                    <label htmlFor="br-to" className="mb-1 block text-xs font-medium">
                      Sampai
                    </label>
                    <Input id="br-to" type="date" value={brTo} onChange={(e) => setBrTo(e.target.value)} />
                  </div>
                </div>
                <Button type="submit" disabled={saving} className="min-h-10 w-full">
                  {saving ? "Menyusun..." : "Generate Draft Briefing"}
                </Button>
              </form>
            </CardContent>
          </Card>
          )}

          <section
            className={canManageDecisions ? "grid content-start gap-4 lg:col-span-2" : "grid content-start gap-4 lg:col-span-3"}
            aria-label="Daftar executive briefings"
          >
            {briefings.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center text-sm text-muted-foreground">
                  Belum ada Executive Briefing yang dibuat.
                </CardContent>
              </Card>
            ) : (
              briefings.map((br) => (
                <Card key={br.briefing_id}>
                  <CardHeader className="pb-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-muted-foreground">
                        {formatTitleCase(br.tipe_periode)} | {br.periode_mulai} s.d. {br.periode_selesai}
                      </span>
                      <Badge variant={br.status === "published" ? "default" : "outline"}>{formatStatusLabel(br.status)}</Badge>
                    </div>
                    <CardTitle className="text-base">{br.judul}</CardTitle>
                  </CardHeader>
                  <CardContent className="grid gap-3 text-sm">
                    {br.ringkasan && <p className="leading-relaxed">{br.ringkasan}</p>}
                    <div className="grid gap-3 rounded-md border bg-muted/20 p-3 text-xs sm:grid-cols-3">
                      <div>
                        <p className="font-mono font-semibold uppercase text-muted-foreground">Highlights</p>
                        <ul className="mt-1 list-inside list-disc space-y-1">
                          {(br.highlights ?? []).map((h, i) => (
                            <li key={i}>{String(h)}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="font-mono font-semibold uppercase text-muted-foreground">Risks</p>
                        <ul className="mt-1 list-inside list-disc space-y-1">
                          {(br.risks ?? []).map((r, i) => (
                            <li key={i}>{String(r)}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="font-mono font-semibold uppercase text-muted-foreground">Rekomendasi</p>
                        <ul className="mt-1 list-inside list-disc space-y-1">
                          {(br.recommendations ?? []).map((rec, i) => (
                            <li key={i}>{String(rec)}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button type="button" size="sm" variant="outline" onClick={() => window.print()}>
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
