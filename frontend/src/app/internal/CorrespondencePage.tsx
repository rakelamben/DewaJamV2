import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react"
import {
  ArchiveIcon,
  CheckCircle2Icon,
  MailIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  SendIcon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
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
import { Separator } from "@/components/ui/separator"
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
  formatPriorityLabel,
  formatRoleLabel,
  formatStatusLabel,
  formatTitleCase,
  getPriorityBadgeClass,
  getStatusBadgeClass,
} from "../../../lib/formatters"
import { useAuth } from "../../auth/AuthContext"
import {
  archiveCorrespondence,
  createCorrespondence,
  createDisposition,
  getCorrespondenceDetail,
  getCorrespondences,
  getInternalPersonnel,
  updateDisposition,
  type Correspondence,
  type CorrespondenceDisposition,
  type InternalPersonnel,
} from "../../../lib/api"

const DISPOSITION_STATUS_LABELS: Record<string, string> = {
  belum: "Belum Diproses",
  sedang_diproses: "Sedang Diproses",
  selesai: "Selesai",
  dibatalkan: "Dibatalkan",
}

export default function CorrespondencePage() {
  const { session, profile, can } = useAuth()
  const canCreate = can("oas.correspondence.create")
  const canManage = can("oas.correspondence.manage")
  const canDisposition = can("oas.correspondence.disposition")
  const canViewPersonnel = can("core.personnel.view")

  const [items, setItems] = useState<Correspondence[]>([])
  const [people, setPeople] = useState<InternalPersonnel[]>([])
  const [loading, setLoading] = useState(true)

  // Filters
  const [search, setSearch] = useState("")
  const [typeFilter, setTypeFilter] = useState<"all" | "masuk" | "keluar">("all")
  const [archiveFilter, setArchiveFilter] = useState<"active" | "diarsipkan" | "all">("active")

  // Create form
  const [type, setType] = useState<"masuk" | "keluar">("masuk")
  const [sifatSurat, setSifatSurat] = useState<"biasa" | "penting" | "segera" | "rahasia">("biasa")
  const [subject, setSubject] = useState("")
  const [origin, setOrigin] = useState("")
  const [summary, setSummary] = useState("")
  const [saving, setSaving] = useState(false)

  // Detail Sheet & Dispositions
  const [detailOpen, setDetailOpen] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [selected, setSelected] = useState<Correspondence | null>(null)
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false)
  const [archiving, setArchiving] = useState(false)

  // New disposition form
  const [dispTarget, setDispTarget] = useState("")
  const [dispInstruction, setDispInstruction] = useState("")
  const [dispPriority, setDispPriority] = useState<"normal" | "high" | "urgent">("normal")
  const [dispSaving, setDispSaving] = useState(false)

  // Complete disposition dialog
  const [completingDisp, setCompletingDisp] = useState<CorrespondenceDisposition | null>(null)
  const [completionNote, setCompletionNote] = useState("")
  const [completionTouched, setCompletionTouched] = useState(false)
  const [updatingDisp, setUpdatingDisp] = useState(false)

  const load = useCallback(async () => {
    if (!session?.access_token) return
    setLoading(true)
    try {
      const [correspondences, personnel] = await Promise.all([
        getCorrespondences(session.access_token),
        canViewPersonnel ? getInternalPersonnel(session.access_token) : Promise.resolve([]),
      ])
      setItems(correspondences)
      setPeople(personnel)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Surat gagal dimuat."
      )
    } finally {
      setLoading(false)
    }
  }, [session?.access_token, canViewPersonnel])

  useEffect(() => {
    void load()
  }, [load])

  const peopleMap = useMemo(() => {
    const map = new Map<string, InternalPersonnel>()
    for (const p of people) map.set(p.personnel_id, p)
    return map
  }, [people])

  const filteredItems = useMemo(() => {
    const q = search.toLowerCase().trim()
    return items.filter((item) => {
      if (typeFilter !== "all" && item.tipe !== typeFilter) return false
      if (archiveFilter === "active" && item.status === "diarsipkan") return false
      if (archiveFilter === "diarsipkan" && item.status !== "diarsipkan") return false
      if (!q) return true
      return [item.nomor_agenda, item.perihal, item.asal_tujuan, item.nomor_surat].some(
        (field) => field?.toLowerCase().includes(q)
      )
    })
  }, [items, typeFilter, archiveFilter, search])

  async function openDetail(item: Correspondence) {
    if (!session?.access_token) return
    setSelected(item)
    setDetailOpen(true)
    setDetailLoading(true)
    try {
      const full = await getCorrespondenceDetail(
        session.access_token,
        item.correspondence_id
      )
      setSelected(full)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Detail surat gagal dimuat."
      )
    } finally {
      setDetailLoading(false)
    }
  }

  async function submitCreate(event: FormEvent) {
    event.preventDefault()
    if (!session?.access_token || !canCreate) return
    setSaving(true)
    try {
      await createCorrespondence(session.access_token, {
        tipe: type,
        perihal: subject.trim(),
        asal_tujuan: origin.trim(),
        ringkasan: summary.trim() || undefined,
        sifat_surat: sifatSurat,
        status: type === "masuk" ? "dicatat" : "draft",
      })
      setSubject("")
      setOrigin("")
      setSummary("")
      setSifatSurat("biasa")
      await load()
      toast.success("Surat berhasil dicatat.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Surat gagal disimpan."
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleArchive() {
    if (!session?.access_token || !selected || !canManage) return
    setArchiving(true)
    try {
      const updated = await archiveCorrespondence(
        session.access_token,
        selected.correspondence_id
      )
      setSelected((prev) =>
        prev ? { ...prev, ...updated, dispositions: prev.dispositions } : prev
      )
      setArchiveConfirmOpen(false)
      await load()
      toast.success("Surat berhasil diarsipkan.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal mengarsipkan surat."
      )
    } finally {
      setArchiving(false)
    }
  }

  async function handleCreateDisposition(event: FormEvent) {
    event.preventDefault()
    if (!session?.access_token || !selected || !canManage) return
    if (!dispTarget || !dispInstruction.trim()) {
      toast.error("Pilih penerima dan isi instruksi disposisi.")
      return
    }
    setDispSaving(true)
    try {
      await createDisposition(session.access_token, selected.correspondence_id, {
        disposisi_ke: dispTarget,
        instruksi: dispInstruction.trim(),
        priority: dispPriority,
      })
      setDispTarget("")
      setDispInstruction("")
      setDispPriority("normal")
      const refreshed = await getCorrespondenceDetail(
        session.access_token,
        selected.correspondence_id
      )
      setSelected(refreshed)
      await load()
      toast.success("Disposisi surat berhasil dibuat.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal membuat disposisi."
      )
    } finally {
      setDispSaving(false)
    }
  }

  async function handleStartDisposition(disp: CorrespondenceDisposition) {
    if (!session?.access_token || !selected) return
    setUpdatingDisp(true)
    try {
      await updateDisposition(session.access_token, disp.disposition_id, {
        status: "sedang_diproses",
      })
      const refreshed = await getCorrespondenceDetail(
        session.access_token,
        selected.correspondence_id
      )
      setSelected(refreshed)
      toast.success("Disposisi ditandai sedang diproses.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal memperbarui disposisi."
      )
    } finally {
      setUpdatingDisp(false)
    }
  }

  async function handleCompleteDisposition(event: FormEvent) {
    event.preventDefault()
    setCompletionTouched(true)
    if (!session?.access_token || !selected || !completingDisp) return
    if (!completionNote.trim()) return

    setUpdatingDisp(true)
    try {
      await updateDisposition(session.access_token, completingDisp.disposition_id, {
        status: "selesai",
        completion_note: completionNote.trim(),
      })
      setCompletingDisp(null)
      setCompletionNote("")
      const refreshed = await getCorrespondenceDetail(
        session.access_token,
        selected.correspondence_id
      )
      setSelected(refreshed)
      toast.success("Disposisi diselesaikan.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal menyelesaikan disposisi."
      )
    } finally {
      setUpdatingDisp(false)
    }
  }

  const hasFilters =
    Boolean(search.trim()) || typeFilter !== "all" || archiveFilter !== "active"

  return (
    <main className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Persuratan</h1>
          <p className="text-sm text-muted-foreground">
            Kelola surat masuk, surat keluar, dan tindak lanjut disposisi.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-10 px-4"
          onClick={() => void load()}
          disabled={loading}
        >
          <RefreshCwIcon
            data-icon="inline-start"
            className={loading ? "animate-spin" : undefined}
          />
          Refresh
        </Button>
      </div>

      <div
        className={
          canCreate
            ? "grid items-start gap-6 lg:grid-cols-[1fr_360px]"
            : "grid gap-6"
        }
      >
        <Card>
          <CardHeader className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="flex items-center gap-2">
                <span>Daftar Surat</span>
                <Badge variant="secondary" className="tabular-nums">
                  {filteredItems.length}
                </Badge>
              </CardTitle>

              <div className="w-full sm:w-72">
                <InputGroup className="h-10">
                  <InputGroupAddon align="inline-start">
                    <SearchIcon />
                  </InputGroupAddon>
                  <InputGroupInput
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Cari agenda, perihal, asal..."
                    aria-label="Cari surat"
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

            <div className="flex flex-wrap items-center gap-3">
              <ToggleGroup
                value={[typeFilter]}
                onValueChange={(values) => {
                  const next = values.find((v) => v !== typeFilter) ?? values[0]
                  if (next) setTypeFilter(next as typeof typeFilter)
                }}
                variant="outline"
                className="flex flex-wrap gap-1.5"
              >
                <ToggleGroupItem value="all" className="h-9 px-3 text-sm">
                  Semua Tipe
                </ToggleGroupItem>
                <ToggleGroupItem value="masuk" className="h-9 px-3 text-sm">
                  Surat Masuk
                </ToggleGroupItem>
                <ToggleGroupItem value="keluar" className="h-9 px-3 text-sm">
                  Surat Keluar
                </ToggleGroupItem>
              </ToggleGroup>

              <ToggleGroup
                value={[archiveFilter]}
                onValueChange={(values) => {
                  const next = values.find((v) => v !== archiveFilter) ?? values[0]
                  if (next) setArchiveFilter(next as typeof archiveFilter)
                }}
                variant="outline"
                className="flex flex-wrap gap-1.5"
              >
                <ToggleGroupItem value="active" className="h-9 px-3 text-sm">
                  Aktif
                </ToggleGroupItem>
                <ToggleGroupItem value="diarsipkan" className="h-9 px-3 text-sm">
                  Diarsipkan
                </ToggleGroupItem>
                <ToggleGroupItem value="all" className="h-9 px-3 text-sm">
                  Semua
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
          </CardHeader>

          <CardContent className="flex flex-col gap-3">
            {loading ? (
              <div className="flex flex-col gap-3">
                {[1, 2, 3].map((idx) => (
                  <Skeleton key={idx} className="h-20 w-full" />
                ))}
              </div>
            ) : filteredItems.length === 0 ? (
              <Empty className="border-0 py-10">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <MailIcon />
                  </EmptyMedia>
                  <EmptyTitle>
                    {hasFilters
                      ? "Surat tidak ditemukan"
                      : "Belum ada surat"}
                  </EmptyTitle>
                  <EmptyDescription>
                    {hasFilters
                      ? "Coba ubah filter tipe, status arsip, atau kata kunci."
                      : "Surat masuk atau keluar yang dicatat akan muncul di sini."}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              filteredItems.map((item) => (
                <button
                  type="button"
                  key={item.correspondence_id}
                  onClick={() => void openDetail(item)}
                  className="flex flex-col gap-2 rounded-lg border bg-card p-4 text-left transition-colors hover:bg-accent/40"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">
                        {item.nomor_agenda}
                      </span>
                      <Badge
                        variant="outline"
                        className={cn(
                          "font-medium",
                          item.tipe === "masuk"
                            ? "border-sky-500/35 bg-sky-500/15 text-sky-800 dark:text-sky-300"
                            : "border-violet-500/35 bg-violet-500/15 text-violet-800 dark:text-violet-300"
                        )}
                      >
                        Surat {formatTitleCase(item.tipe)}
                      </Badge>
                      {item.sifat_surat && item.sifat_surat !== "biasa" && (
                        <Badge
                          variant="outline"
                          className={cn(
                            "font-medium",
                            getPriorityBadgeClass(item.sifat_surat)
                          )}
                        >
                          {formatTitleCase(item.sifat_surat)}
                        </Badge>
                      )}
                    </div>
                    <Badge
                      variant="outline"
                      className={cn("font-medium", getStatusBadgeClass(item.status))}
                    >
                      {formatStatusLabel(item.status)}
                    </Badge>
                  </div>
                  <p className="font-medium">{item.perihal}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>
                      {item.tipe === "masuk" ? "Dari:" : "Tujuan:"}{" "}
                      <strong className="font-medium text-foreground">
                        {item.asal_tujuan}
                      </strong>
                    </span>
                    <span className="tabular-nums">
                      {new Date(item.created_at).toLocaleDateString("id-ID")}
                    </span>
                  </div>
                </button>
              ))
            )}
          </CardContent>
        </Card>

        {canCreate && (
          <Card>
            <CardHeader>
              <CardTitle>Catat Surat Baru</CardTitle>
              <CardDescription>
                Nomor agenda dibuat otomatis berdasarkan tipe surat.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(event) => void submitCreate(event)}
                className="flex flex-col gap-4"
              >
                <FieldGroup>
                  <Field>
                    <FieldLabel>Tipe surat</FieldLabel>
                    <Select
                      value={type}
                      onValueChange={(val) =>
                        setType((val as "masuk" | "keluar") ?? "masuk")
                      }
                    >
                      <SelectTrigger className="h-10 w-full">
                        <SelectValue>
                          {type === "masuk" ? "Surat Masuk" : "Surat Keluar"}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="masuk">Surat Masuk</SelectItem>
                          <SelectItem value="keluar">Surat Keluar</SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field>
                    <FieldLabel>Sifat surat</FieldLabel>
                    <Select
                      value={sifatSurat}
                      onValueChange={(val) =>
                        setSifatSurat(
                          (val as typeof sifatSurat) ?? "biasa"
                        )
                      }
                    >
                      <SelectTrigger className="h-10 w-full">
                        <SelectValue>{formatTitleCase(sifatSurat)}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="biasa">Biasa</SelectItem>
                          <SelectItem value="penting">Penting</SelectItem>
                          <SelectItem value="segera">Segera</SelectItem>
                          <SelectItem value="rahasia">Rahasia</SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="corr-perihal">Perihal</FieldLabel>
                    <Input
                      id="corr-perihal"
                      className="h-10"
                      value={subject}
                      onChange={(event) => setSubject(event.target.value)}
                      placeholder="Contoh: Penawaran Kerjasama Distributor"
                      required
                    />
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="corr-asal">
                      {type === "masuk" ? "Asal surat" : "Tujuan surat"}
                    </FieldLabel>
                    <Input
                      id="corr-asal"
                      className="h-10"
                      value={origin}
                      onChange={(event) => setOrigin(event.target.value)}
                      placeholder="Nama instansi atau pihak eksternal"
                      required
                    />
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="corr-ringkasan">
                      Ringkasan (opsional)
                    </FieldLabel>
                    <Textarea
                      id="corr-ringkasan"
                      rows={3}
                      value={summary}
                      onChange={(event) => setSummary(event.target.value)}
                      placeholder="Poin inti isi surat..."
                    />
                  </Field>
                </FieldGroup>

                <Button type="submit" className="h-11 w-full" disabled={saving}>
                  <PlusIcon data-icon="inline-start" />
                  {saving ? "Menyimpan..." : "Simpan Surat"}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Right-Side Detail & Dispositions Sheet */}
      <Sheet open={detailOpen} onOpenChange={setDetailOpen}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-lg"
        >
          <SheetHeader className="border-b px-6 py-4">
            <div className="flex flex-wrap items-center gap-2 pr-8">
              <SheetTitle className="font-mono text-base">
                {selected?.nomor_agenda ?? "Detail Surat"}
              </SheetTitle>
              {selected && (
                <Badge
                  variant="outline"
                  className={cn(
                    "font-medium",
                    getStatusBadgeClass(selected.status)
                  )}
                >
                  {formatStatusLabel(selected.status)}
                </Badge>
              )}
            </div>
            <SheetDescription>
              {selected ? selected.perihal : "Memuat detail surat..."}
            </SheetDescription>
          </SheetHeader>

          <ScrollArea className="min-h-0 flex-1">
            {detailLoading && !selected?.dispositions ? (
              <div className="flex flex-col gap-3 px-6 py-5">
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-28 w-full" />
              </div>
            ) : selected ? (
              <div className="flex flex-col gap-5 px-6 py-5">
                <div className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/30 p-3.5 text-sm">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs text-muted-foreground">Tipe</span>
                    <span className="capitalize font-medium">
                      Surat {selected.tipe}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs text-muted-foreground">Sifat</span>
                    <span className="capitalize font-medium">
                      {selected.sifat_surat || "Biasa"}
                    </span>
                  </div>
                  <div className="col-span-2 flex flex-col gap-0.5">
                    <span className="text-xs text-muted-foreground">
                      {selected.tipe === "masuk" ? "Asal Surat" : "Tujuan Surat"}
                    </span>
                    <span className="font-medium">{selected.asal_tujuan}</span>
                  </div>
                  {selected.ringkasan && (
                    <div className="col-span-2 flex flex-col gap-0.5">
                      <span className="text-xs text-muted-foreground">
                        Ringkasan
                      </span>
                      <p className="leading-relaxed">{selected.ringkasan}</p>
                    </div>
                  )}
                </div>

                <Separator />

                {/* Dispositions Section */}
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold">Disposisi Surat</h2>
                    <Badge variant="outline" className="tabular-nums">
                      {selected.dispositions?.length ?? 0}
                    </Badge>
                  </div>

                  {!selected.dispositions?.length ? (
                    <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
                      Belum ada disposisi untuk surat ini.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {selected.dispositions.map((disp) => {
                        const assignee = peopleMap.get(disp.disposisi_ke)
                        const isMine = disp.disposisi_ke === profile?.entity_id
                        const canAct =
                          canDisposition && (canManage || isMine)
                        return (
                          <div
                            key={disp.disposition_id}
                            className="flex flex-col gap-2.5 rounded-lg border p-3.5 text-sm"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-medium">
                                {assignee
                                  ? `${assignee.nama} — ${formatRoleLabel(assignee.role || assignee.personnel_type)}`
                                  : isMine
                                    ? profile?.name || "Anda"
                                    : disp.disposisi_ke}
                              </span>
                              <div className="flex items-center gap-1.5">
                                {disp.priority && disp.priority !== "normal" && (
                                  <Badge
                                    variant="outline"
                                    className={cn(
                                      "font-medium",
                                      getPriorityBadgeClass(disp.priority)
                                    )}
                                  >
                                    {formatPriorityLabel(disp.priority)}
                                  </Badge>
                                )}
                                <Badge
                                  variant="outline"
                                  className={cn(
                                    "font-medium",
                                    getStatusBadgeClass(disp.status)
                                  )}
                                >
                                  {DISPOSITION_STATUS_LABELS[disp.status] ??
                                    disp.status}
                                </Badge>
                              </div>
                            </div>

                            <p className="text-muted-foreground">
                              {disp.instruksi}
                            </p>

                            {(disp.completion_note || disp.catatan) && (
                              <p className="rounded bg-muted/50 px-2.5 py-1.5 text-xs">
                                Catatan:{" "}
                                {disp.completion_note || disp.catatan}
                              </p>
                            )}

                            {canAct &&
                              disp.status !== "selesai" &&
                              disp.status !== "dibatalkan" && (
                                <div className="flex flex-wrap gap-2 pt-1">
                                  {disp.status === "belum" && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      className="h-9"
                                      disabled={updatingDisp}
                                      onClick={() =>
                                        void handleStartDisposition(disp)
                                      }
                                    >
                                      Proses Disposisi
                                    </Button>
                                  )}
                                  <Button
                                    type="button"
                                    size="sm"
                                    className="h-9"
                                    disabled={updatingDisp}
                                    onClick={() => {
                                      setCompletingDisp(disp)
                                      setCompletionNote("")
                                      setCompletionTouched(false)
                                    }}
                                  >
                                    <CheckCircle2Icon data-icon="inline-start" />
                                    Tandai Selesai
                                  </Button>
                                </div>
                              )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>

                {/* Add Disposition Form (Manager/Executive/Admin) */}
                {canManage && selected.status !== "diarsipkan" && (
                  <>
                    <Separator />
                    <form
                      onSubmit={(event) => void handleCreateDisposition(event)}
                      className="flex flex-col gap-3"
                    >
                      <h3 className="text-sm font-semibold">
                        Tambah Disposisi Baru
                      </h3>
                      <FieldGroup>
                        <Field>
                          <FieldLabel>Disposisikan ke</FieldLabel>
                          <Select
                            value={dispTarget}
                            onValueChange={(val) => setDispTarget(val ?? "")}
                            disabled={people.length === 0}
                          >
                            <SelectTrigger className="h-10 w-full">
                              <SelectValue placeholder="Pilih personel...">
                                {dispTarget
                                  ? (() => {
                                      const person = peopleMap.get(dispTarget)
                                      return person
                                        ? `${person.nama} — ${formatRoleLabel(person.role || person.personnel_type)}`
                                        : undefined
                                    })()
                                  : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                {people.map((p) => (
                                  <SelectItem
                                    key={p.personnel_id}
                                    value={p.personnel_id}
                                  >
                                    {p.nama} — {formatRoleLabel(p.role || p.personnel_type)}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                        </Field>

                        <Field>
                          <FieldLabel>Prioritas</FieldLabel>
                          <Select
                            value={dispPriority}
                            onValueChange={(val) =>
                              setDispPriority(
                                (val as typeof dispPriority) ?? "normal"
                              )
                            }
                          >
                            <SelectTrigger className="h-10 w-full">
                              <SelectValue>
                                {formatPriorityLabel(dispPriority)}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                <SelectItem value="normal">Normal</SelectItem>
                                <SelectItem value="high">Tinggi</SelectItem>
                                <SelectItem value="urgent">Segera</SelectItem>
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                        </Field>

                        <Field>
                          <FieldLabel htmlFor="disp-instruksi">
                            Instruksi
                          </FieldLabel>
                          <Textarea
                            id="disp-instruksi"
                            rows={2}
                            value={dispInstruction}
                            onChange={(event) =>
                              setDispInstruction(event.target.value)
                            }
                            placeholder="Tuliskan arahan tindak lanjut..."
                            required
                          />
                        </Field>
                      </FieldGroup>

                      <Button
                        type="submit"
                        className="h-10 w-full"
                        disabled={dispSaving || !dispTarget}
                      >
                        <SendIcon data-icon="inline-start" />
                        {dispSaving ? "Mengirim..." : "Kirim Disposisi"}
                      </Button>
                    </form>
                  </>
                )}
              </div>
            ) : null}
          </ScrollArea>

          {selected && canManage && selected.status !== "diarsipkan" && (
            <SheetFooter className="border-t px-6 py-4">
              <Button
                type="button"
                variant="outline"
                className="h-10 w-full"
                onClick={() => setArchiveConfirmOpen(true)}
              >
                <ArchiveIcon data-icon="inline-start" />
                Arsipkan Surat
              </Button>
            </SheetFooter>
          )}
        </SheetContent>
      </Sheet>

      {/* Archive Confirmation Dialog */}
      <Dialog open={archiveConfirmOpen} onOpenChange={setArchiveConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Arsipkan {selected?.nomor_agenda}?</DialogTitle>
            <DialogDescription>
              Surat akan dipindahkan ke daftar arsip dan tidak lagi menerima
              disposisi baru.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-10"
              disabled={archiving}
              onClick={() => setArchiveConfirmOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              className="h-10"
              disabled={archiving}
              onClick={() => void handleArchive()}
            >
              <ArchiveIcon data-icon="inline-start" />
              {archiving ? "Mengarsipkan..." : "Ya, Arsipkan Surat"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Complete Disposition Dialog (completion_note required by backend) */}
      <Dialog
        open={Boolean(completingDisp)}
        onOpenChange={(open) => {
          if (!open && !updatingDisp) setCompletingDisp(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Selesaikan Disposisi</DialogTitle>
            <DialogDescription>
              Catat hasil tindak lanjut sebelum menandai disposisi selesai.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => void handleCompleteDisposition(event)}
            className="flex flex-col gap-4"
          >
            <FieldGroup>
              <Field
                data-invalid={
                  completionTouched && !completionNote.trim() ? true : undefined
                }
              >
                <FieldLabel htmlFor="disp-completion-note">
                  Catatan penyelesaian
                </FieldLabel>
                <Textarea
                  id="disp-completion-note"
                  rows={3}
                  value={completionNote}
                  onChange={(event) => setCompletionNote(event.target.value)}
                  onBlur={() => setCompletionTouched(true)}
                  aria-invalid={
                    completionTouched && !completionNote.trim()
                      ? true
                      : undefined
                  }
                  placeholder="Contoh: Barang sudah dicek dan surat balasan dikirim."
                  required
                />
                {completionTouched && !completionNote.trim() && (
                  <FieldDescription className="text-destructive">
                    Catatan penyelesaian wajib diisi.
                  </FieldDescription>
                )}
              </Field>
            </FieldGroup>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-10"
                disabled={updatingDisp}
                onClick={() => setCompletingDisp(null)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                className="h-10"
                disabled={updatingDisp || !completionNote.trim()}
              >
                <CheckCircle2Icon data-icon="inline-start" />
                {updatingDisp ? "Menyimpan..." : "Simpan & Selesaikan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  )
}
