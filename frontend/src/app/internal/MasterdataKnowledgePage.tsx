import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react"
import { Link } from "react-router"
import {
  ArchiveIcon,
  ArrowLeftIcon,
  BookOpenIcon,
  CheckIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  SearchIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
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
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "cn"
import {
  formatKnowledgeTypeLabel,
  formatStatusLabel,
  getKnowledgeTypeBadgeClass,
  getStatusBadgeClass,
} from "../../../lib/formatters"
import {
  archiveKnowledgeItem,
  createKnowledgeItem,
  deleteKnowledgeItem,
  getKnowledgeCategories,
  getManagedKnowledge,
  publishKnowledgeItem,
  restoreKnowledgeItem,
  type KnowledgeCategory,
  type KnowledgeItem,
  type KnowledgeType,
} from "../../../lib/api"
import { useAuth } from "../../auth/AuthContext"

const TYPES: Array<{ value: KnowledgeType; label: string }> = [
  { value: "policy", label: "Policy / SOP" },
  { value: "faq", label: "FAQ" },
  { value: "article", label: "Artikel" },
  { value: "video", label: "Video" },
  { value: "case_study", label: "Studi Kasus" },
]

function idOf(item: KnowledgeItem): string {
  return (
    item.policy_id ||
    item.faq_id ||
    item.article_id ||
    item.video_id ||
    item.case_study_id ||
    ""
  )
}

function labelOf(item: KnowledgeItem): string {
  return item.judul || item.pertanyaan || "Konten Knowledge"
}

const EMPTY_FORM = {
  type: "policy" as KnowledgeType,
  title: "",
  summary: "",
  content: "",
  analisis: "",
  solusi: "",
  pelajaran: "",
  category_id: "__none__",
  tags: "",
  priority: "2",
}

export default function MasterdataKnowledgePage() {
  const { session } = useAuth()
  const [items, setItems] = useState<KnowledgeItem[]>([])
  const [categories, setCategories] = useState<KnowledgeCategory[]>([])
  const [loading, setLoading] = useState(true)

  // Filters
  const [statusFilter, setStatusFilter] = useState("all")
  const [typeFilter, setTypeFilter] = useState<KnowledgeType | "all">("all")
  const [searchInput, setSearchInput] = useState("")
  const [appliedSearch, setAppliedSearch] = useState("")

  // Create Sheet
  const [sheetOpen, setSheetOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)

  // Archive & Delete Dialogs
  const [archiveTarget, setArchiveTarget] = useState<KnowledgeItem | null>(null)
  const [archiveReason, setArchiveReason] = useState("")
  const [archiveTouched, setArchiveTouched] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<KnowledgeItem | null>(null)
  const [actionBusy, setActionBusy] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAppliedSearch(searchInput.trim())
    }, 300)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const load = useCallback(async () => {
    if (!session?.access_token) return
    setLoading(true)
    try {
      const [nextItems, nextCategories] = await Promise.all([
        getManagedKnowledge(session.access_token, {
          status: statusFilter === "all" ? undefined : statusFilter,
          knowledge_type: typeFilter === "all" ? undefined : typeFilter,
          search: appliedSearch || undefined,
        }),
        getKnowledgeCategories(session.access_token),
      ])
      setItems(nextItems)
      setCategories(nextCategories)
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Data knowledge gagal dimuat."
      )
    } finally {
      setLoading(false)
    }
  }, [session?.access_token, statusFilter, typeFilter, appliedSearch])

  useEffect(() => {
    void load()
  }, [load])

  const selectedFormCategory = useMemo(
    () => categories.find((c) => c.category_id === form.category_id) ?? null,
    [categories, form.category_id]
  )

  function openCreate() {
    setForm(EMPTY_FORM)
    setSheetOpen(true)
  }

  async function submitCreate(event: FormEvent) {
    event.preventDefault()
    if (!session?.access_token) return
    setSaving(true)
    try {
      const payload: Record<string, unknown> = {
        category_id:
          form.category_id && form.category_id !== "__none__"
            ? form.category_id
            : null,
        nomor_versi: "v1.0",
        tags: form.tags
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean),
        prioritas: Number(form.priority),
        is_published: false,
      }

      if (form.type === "faq") {
        Object.assign(payload, {
          pertanyaan: form.title.trim(),
          jawaban: form.content.trim(),
        })
      } else if (form.type === "video") {
        Object.assign(payload, {
          judul: form.title.trim(),
          deskripsi: form.summary.trim(),
          video_url: form.content.trim(),
        })
      } else if (form.type === "case_study") {
        Object.assign(payload, {
          judul: form.title.trim(),
          ringkasan: form.summary.trim(),
          kronologi: form.content.trim(),
          analisis: form.analisis.trim(),
          solusi: form.solusi.trim(),
          pelajaran: form.pelajaran.trim(),
        })
      } else {
        Object.assign(payload, {
          judul: form.title.trim(),
          ringkasan: form.summary.trim(),
          konten: form.content.trim(),
        })
      }

      await createKnowledgeItem(session.access_token, form.type, payload)
      setSheetOpen(false)
      await load()
      toast.success("Konten berhasil disimpan sebagai draf.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Konten gagal disimpan."
      )
    } finally {
      setSaving(false)
    }
  }

  async function handlePublish(item: KnowledgeItem) {
    if (!session?.access_token) return
    setActionBusy(true)
    try {
      await publishKnowledgeItem(
        session.access_token,
        item.knowledge_type,
        idOf(item),
        { catatan_perubahan: "Dipublikasikan dari Kelola Knowledge." }
      )
      await load()
      toast.success("Konten diterbitkan.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Konten gagal diterbitkan."
      )
    } finally {
      setActionBusy(false)
    }
  }

  async function handleRestore(item: KnowledgeItem) {
    if (!session?.access_token) return
    setActionBusy(true)
    try {
      await restoreKnowledgeItem(
        session.access_token,
        item.knowledge_type,
        idOf(item)
      )
      await load()
      toast.success("Konten dipulihkan sebagai draf.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Konten gagal dipulihkan."
      )
    } finally {
      setActionBusy(false)
    }
  }

  async function confirmArchive(event: FormEvent) {
    event.preventDefault()
    setArchiveTouched(true)
    if (!session?.access_token || !archiveTarget || !archiveReason.trim()) return
    setActionBusy(true)
    try {
      await archiveKnowledgeItem(
        session.access_token,
        archiveTarget.knowledge_type,
        idOf(archiveTarget),
        archiveReason.trim()
      )
      setArchiveTarget(null)
      setArchiveReason("")
      await load()
      toast.success("Konten diarsipkan.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Konten gagal diarsipkan."
      )
    } finally {
      setActionBusy(false)
    }
  }

  async function confirmDelete() {
    if (!session?.access_token || !deleteTarget) return
    setActionBusy(true)
    try {
      await deleteKnowledgeItem(
        session.access_token,
        deleteTarget.knowledge_type,
        idOf(deleteTarget)
      )
      setDeleteTarget(null)
      await load()
      toast.success("Konten berhasil dihapus.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Konten gagal dihapus."
      )
    } finally {
      setActionBusy(false)
    }
  }

  const hasFilters =
    Boolean(searchInput.trim()) ||
    statusFilter !== "all" ||
    typeFilter !== "all"

  return (
    <main className="flex flex-col gap-6 p-4 md:p-6">
      <div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-9 px-2.5 text-muted-foreground"
          render={<Link to="/internal/kms" />}
        >
          <ArrowLeftIcon data-icon="inline-start" />
          Kembali ke Knowledge Base
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Kelola Knowledge
          </h1>
          <p className="text-sm text-muted-foreground">
            Buat, terbitkan, arsipkan, dan perbarui pustaka pengetahuan internal.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
          <Button type="button" className="h-10 px-4" onClick={openCreate}>
            <PlusIcon data-icon="inline-start" />
            Tambah Knowledge
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2">
              <span>Daftar Materi Knowledge</span>
              <Badge variant="secondary" className="tabular-nums">
                {items.length}
              </Badge>
            </CardTitle>

            <div className="w-full sm:w-80">
              <InputGroup className="h-10">
                <InputGroupAddon align="inline-start">
                  <SearchIcon />
                </InputGroupAddon>
                <InputGroupInput
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Cari judul materi..."
                  aria-label="Cari materi knowledge"
                />
                {searchInput && (
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton
                      size="icon-sm"
                      aria-label="Bersihkan pencarian"
                      onClick={() => setSearchInput("")}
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
              value={[statusFilter]}
              onValueChange={(values) => {
                const next = values.find((v) => v !== statusFilter) ?? values[0]
                if (next) setStatusFilter(next)
              }}
              variant="outline"
              className="flex flex-wrap gap-1.5"
            >
              <ToggleGroupItem value="all" className="h-9 px-3 text-sm">
                Semua Status
              </ToggleGroupItem>
              <ToggleGroupItem value="draft" className="h-9 px-3 text-sm">
                Draf
              </ToggleGroupItem>
              <ToggleGroupItem value="published" className="h-9 px-3 text-sm">
                Dipublikasikan
              </ToggleGroupItem>
              <ToggleGroupItem value="archived" className="h-9 px-3 text-sm">
                Diarsipkan
              </ToggleGroupItem>
            </ToggleGroup>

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
              {TYPES.map((option) => (
                <ToggleGroupItem
                  key={option.value}
                  value={option.value}
                  className="h-9 px-3 text-sm"
                >
                  {option.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>

            {hasFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9 px-3"
                onClick={() => {
                  setSearchInput("")
                  setAppliedSearch("")
                  setStatusFilter("all")
                  setTypeFilter("all")
                }}
              >
                Reset Filter
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="flex flex-col gap-3">
              {[1, 2, 3, 4].map((idx) => (
                <Skeleton key={idx} className="h-12 w-full" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <Empty className="border-0 py-12">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <BookOpenIcon />
                </EmptyMedia>
                <EmptyTitle>
                  {hasFilters
                    ? "Materi tidak ditemukan"
                    : "Belum ada konten knowledge"}
                </EmptyTitle>
                <EmptyDescription>
                  {hasFilters
                    ? "Coba ubah filter status, tipe, atau kata kunci pencarian."
                    : "Klik tombol Tambah Knowledge di kanan atas untuk membuat materi baru."}
                </EmptyDescription>
              </EmptyHeader>
              {!hasFilters && (
                <Button
                  type="button"
                  className="h-10 px-4"
                  onClick={openCreate}
                >
                  <PlusIcon data-icon="inline-start" />
                  Tambah Knowledge
                </Button>
              )}
            </Empty>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Judul Materi</TableHead>
                    <TableHead>Tipe</TableHead>
                    <TableHead>Kategori</TableHead>
                    <TableHead>Versi</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => {
                    const id = idOf(item)
                    const effectiveStatus =
                      item.status || (item.is_published ? "published" : "draft")
                    return (
                      <TableRow key={`${item.knowledge_type}-${id}`}>
                        <TableCell className="max-w-sm">
                          <Link
                            to={`/internal/kms/${item.knowledge_type}/${id}`}
                            className="font-medium hover:underline"
                          >
                            {labelOf(item)}
                          </Link>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={cn(
                              "font-medium",
                              getKnowledgeTypeBadgeClass(item.knowledge_type)
                            )}
                          >
                            {formatKnowledgeTypeLabel(item.knowledge_type)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {item.category?.nama_kategori || "Tanpa kategori"}
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums">
                          v{String(item.nomor_versi || "1.0").replace(/^v/, "")}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={cn(
                              "font-medium",
                              getStatusBadgeClass(effectiveStatus)
                            )}
                          >
                            {formatStatusLabel(effectiveStatus)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-9 px-3"
                              render={
                                <Link
                                  to={`/internal/kms/${item.knowledge_type}/${id}`}
                                />
                              }
                            >
                              <PencilIcon data-icon="inline-start" />
                              Kelola
                            </Button>

                            {effectiveStatus === "draft" && (
                              <Button
                                type="button"
                                size="sm"
                                className="h-9 px-3"
                                disabled={actionBusy}
                                onClick={() => void handlePublish(item)}
                              >
                                <CheckIcon data-icon="inline-start" />
                                Publish
                              </Button>
                            )}

                            {effectiveStatus === "published" && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-9 px-3"
                                disabled={actionBusy}
                                onClick={() => {
                                  setArchiveTarget(item)
                                  setArchiveReason("")
                                  setArchiveTouched(false)
                                }}
                              >
                                <ArchiveIcon data-icon="inline-start" />
                                Arsipkan
                              </Button>
                            )}

                            {effectiveStatus === "archived" && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-9 px-3"
                                disabled={actionBusy}
                                onClick={() => void handleRestore(item)}
                              >
                                <RotateCcwIcon data-icon="inline-start" />
                                Pulihkan
                              </Button>
                            )}

                            <Button
                              type="button"
                              variant="ghost"
                              className="size-9 text-destructive hover:text-destructive"
                              aria-label={`Hapus ${labelOf(item)}`}
                              disabled={actionBusy}
                              onClick={() => setDeleteTarget(item)}
                            >
                              <Trash2Icon />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Right-Side Create Knowledge Sheet */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-xl"
        >
          <SheetHeader className="border-b px-6 py-4">
            <SheetTitle className="pr-8">Tambah Materi Knowledge</SheetTitle>
            <SheetDescription>
              Materi baru otomatis disimpan sebagai draf sebelum dipublikasikan.
            </SheetDescription>
          </SheetHeader>

          <form
            onSubmit={(event) => void submitCreate(event)}
            className="flex min-h-0 flex-1 flex-col"
          >
            <ScrollArea className="min-h-0 flex-1">
              <div className="flex flex-col gap-4 px-6 py-5">
                <FieldGroup>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field>
                      <FieldLabel>Tipe konten</FieldLabel>
                      <Select
                        value={form.type}
                        onValueChange={(val) =>
                          setForm((current) => ({
                            ...current,
                            type: (val as KnowledgeType) ?? "policy",
                          }))
                        }
                      >
                        <SelectTrigger className="h-10 w-full">
                          <SelectValue>
                            {formatKnowledgeTypeLabel(form.type)}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            {TYPES.map((option) => (
                              <SelectItem
                                key={option.value}
                                value={option.value}
                              >
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>

                    <Field>
                      <FieldLabel>Kategori</FieldLabel>
                      <Select
                        value={form.category_id}
                        onValueChange={(val) =>
                          setForm((current) => ({
                            ...current,
                            category_id: val ?? "__none__",
                          }))
                        }
                      >
                        <SelectTrigger className="h-10 w-full">
                          <SelectValue>
                            {form.category_id === "__none__"
                              ? "Tanpa Kategori"
                              : selectedFormCategory?.nama_kategori ??
                                "Pilih kategori"}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="__none__">
                              Tanpa Kategori
                            </SelectItem>
                            {categories.map((category) => (
                              <SelectItem
                                key={category.category_id}
                                value={category.category_id}
                              >
                                {category.nama_kategori}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>
                  </div>

                  <Field>
                    <FieldLabel htmlFor="kms-new-title">
                      {form.type === "faq" ? "Pertanyaan FAQ" : "Judul materi"}
                    </FieldLabel>
                    <Input
                      id="kms-new-title"
                      className="h-10"
                      value={form.title}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          title: event.target.value,
                        }))
                      }
                      placeholder={
                        form.type === "faq"
                          ? "Contoh: Bagaimana prosedur garansi mesin jam?"
                          : "Contoh: SOP Penerimaan Barang Gudang"
                      }
                      required
                    />
                  </Field>

                  {form.type !== "faq" && (
                    <Field>
                      <FieldLabel htmlFor="kms-new-summary">
                        {form.type === "video"
                          ? "Deskripsi video"
                          : "Ringkasan singkat"}
                      </FieldLabel>
                      <Textarea
                        id="kms-new-summary"
                        rows={2}
                        value={form.summary}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            summary: event.target.value,
                          }))
                        }
                        placeholder="Gambaran singkat materi..."
                        required
                      />
                    </Field>
                  )}

                  <Field>
                    <FieldLabel htmlFor="kms-new-content">
                      {form.type === "faq"
                        ? "Jawaban lengkap"
                        : form.type === "video"
                          ? "URL Video"
                          : form.type === "case_study"
                            ? "1. Kronologi Kejadian"
                            : "Isi materi"}
                    </FieldLabel>
                    {form.type === "video" ? (
                      <Input
                        id="kms-new-content"
                        type="url"
                        className="h-10"
                        value={form.content}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            content: event.target.value,
                          }))
                        }
                        placeholder="https://..."
                        required
                      />
                    ) : (
                      <Textarea
                        id="kms-new-content"
                        rows={form.type === "case_study" ? 3 : 7}
                        value={form.content}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            content: event.target.value,
                          }))
                        }
                        placeholder="Tuliskan isi materi secara jelas..."
                        required
                      />
                    )}
                  </Field>

                  {form.type === "case_study" && (
                    <>
                      <Field>
                        <FieldLabel htmlFor="kms-new-analisis">
                          2. Analisis Masalah
                        </FieldLabel>
                        <Textarea
                          id="kms-new-analisis"
                          rows={3}
                          value={form.analisis}
                          onChange={(event) =>
                            setForm((current) => ({
                              ...current,
                              analisis: event.target.value,
                            }))
                          }
                          placeholder="Akar penyebab masalah yang ditemukan..."
                          required
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="kms-new-solusi">
                          3. Solusi & Tindakan
                        </FieldLabel>
                        <Textarea
                          id="kms-new-solusi"
                          rows={3}
                          value={form.solusi}
                          onChange={(event) =>
                            setForm((current) => ({
                              ...current,
                              solusi: event.target.value,
                            }))
                          }
                          placeholder="Langkah penyelesaian yang diterapkan..."
                          required
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="kms-new-pelajaran">
                          4. Pelajaran (Lessons Learned)
                        </FieldLabel>
                        <Textarea
                          id="kms-new-pelajaran"
                          rows={2}
                          value={form.pelajaran}
                          onChange={(event) =>
                            setForm((current) => ({
                              ...current,
                              pelajaran: event.target.value,
                            }))
                          }
                          placeholder="Poin pencegahan agar tidak terulang..."
                          required
                        />
                      </Field>
                    </>
                  )}

                  <Field>
                    <FieldLabel htmlFor="kms-new-tags">
                      Tags (pisahkan dengan koma)
                    </FieldLabel>
                    <Input
                      id="kms-new-tags"
                      className="h-10"
                      placeholder="Contoh: sop, kasir, garansi"
                      value={form.tags}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          tags: event.target.value,
                        }))
                      }
                    />
                  </Field>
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
                {saving ? "Menyimpan..." : "Simpan sebagai Draf"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Archive Dialog */}
      <Dialog
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => {
          if (!open && !actionBusy) setArchiveTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Arsipkan "{archiveTarget ? labelOf(archiveTarget) : ""}"?
            </DialogTitle>
            <DialogDescription>
              Materi ini akan disembunyikan dari daftar bacaan aktif staf.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => void confirmArchive(event)}
            className="flex flex-col gap-4"
          >
            <FieldGroup>
              <Field
                data-invalid={
                  archiveTouched && !archiveReason.trim() ? true : undefined
                }
              >
                <FieldLabel htmlFor="kms-mgr-archive-reason">
                  Alasan pengarsipan
                </FieldLabel>
                <Textarea
                  id="kms-mgr-archive-reason"
                  rows={3}
                  value={archiveReason}
                  onChange={(event) => setArchiveReason(event.target.value)}
                  onBlur={() => setArchiveTouched(true)}
                  aria-invalid={
                    archiveTouched && !archiveReason.trim() ? true : undefined
                  }
                  placeholder="Contoh: Prosedur sudah diperbarui ke dokumen baru."
                  required
                />
                {archiveTouched && !archiveReason.trim() && (
                  <FieldDescription className="text-destructive">
                    Alasan pengarsipan wajib diisi.
                  </FieldDescription>
                )}
              </Field>
            </FieldGroup>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-10"
                disabled={actionBusy}
                onClick={() => setArchiveTarget(null)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                className="h-10 px-5"
                disabled={actionBusy || !archiveReason.trim()}
              >
                <ArchiveIcon data-icon="inline-start" />
                {actionBusy ? "Mengarsipkan..." : "Ya, Arsipkan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !actionBusy) setDeleteTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Hapus "{deleteTarget ? labelOf(deleteTarget) : ""}"?
            </DialogTitle>
            <DialogDescription>
              Penghapusan bersifat permanen dan tidak dapat dibatalkan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-10"
              disabled={actionBusy}
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="h-10 px-5"
              disabled={actionBusy}
              onClick={() => void confirmDelete()}
            >
              <Trash2Icon data-icon="inline-start" />
              {actionBusy ? "Menghapus..." : "Ya, Hapus Permanen"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  )
}
