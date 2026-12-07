import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react"
import { Link, useNavigate, useParams } from "react-router"
import {
  ArchiveIcon,
  ArrowLeftIcon,
  BookmarkIcon,
  BookOpenIcon,
  CheckIcon,
  DownloadIcon,
  ExternalLinkIcon,
  EyeIcon,
  PencilIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  SearchIcon,
  SettingsIcon,
  StarIcon,
  Trash2Icon,
  UploadIcon,
  VideoIcon,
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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "cn"
import {
  formatKnowledgeTypeLabel,
  formatStatusLabel,
  formatVersionChangeTypeLabel,
  getKnowledgeTypeBadgeClass,
  getStatusBadgeClass,
} from "../../../lib/formatters"
import {
  addKnowledgeBookmark,
  archiveKnowledgeItem,
  createKnowledgeAttachment,
  deleteKnowledgeItem,
  getKnowledgeAttachmentDownloadUrl,
  getKnowledgeAttachments,
  getKnowledgeBookmarks,
  getKnowledgeCategories,
  getKnowledgeItem,
  getKnowledgeItems,
  getKnowledgeUploadPath,
  getKnowledgeVersions,
  publishKnowledgeItem,
  removeKnowledgeBookmark,
  restoreKnowledgeItem,
  restoreKnowledgeVersion,
  searchKnowledge,
  updateKnowledgeItem,
  type KnowledgeAttachment,
  type KnowledgeBookmark,
  type KnowledgeCategory,
  type KnowledgeItem,
  type KnowledgeType,
  type KnowledgeVersion,
} from "../../../lib/api"
import { getSupabaseClient } from "../../../lib/supabase"
import { useAuth } from "../../auth/AuthContext"

const TYPES: Array<{ value: KnowledgeType; label: string }> = [
  { value: "policy", label: "Policy / SOP" },
  { value: "faq", label: "FAQ" },
  { value: "article", label: "Artikel" },
  { value: "video", label: "Video" },
  { value: "case_study", label: "Studi Kasus" },
]

function resolveKnowledgeType(
  item: KnowledgeItem,
  sourceTable?: string
): KnowledgeType {
  if (item.knowledge_type) return item.knowledge_type
  const table = (sourceTable ?? "").toLowerCase()
  if (table.includes("faq")) return "faq"
  if (table.includes("article")) return "article"
  if (table.includes("video")) return "video"
  if (table.includes("case")) return "case_study"
  return "policy"
}

function itemId(item: KnowledgeItem): string {
  return (
    item.policy_id ||
    item.faq_id ||
    item.article_id ||
    item.video_id ||
    item.case_study_id ||
    ""
  )
}

function itemTitle(item: KnowledgeItem): string {
  return item.judul || item.pertanyaan || "Konten Knowledge"
}

function itemPreview(item: KnowledgeItem): string {
  return (
    item.ringkasan ||
    item.jawaban ||
    item.deskripsi ||
    item.kronologi ||
    item.konten ||
    ""
  )
}

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return ""
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export default function KnowledgePage() {
  const { session, can } = useAuth()
  const canManage = can("kms.manage")
  const canBookmark = can("kms.bookmark")

  const [items, setItems] = useState<KnowledgeItem[]>([])
  const [bookmarks, setBookmarks] = useState<KnowledgeBookmark[]>([])
  const [categories, setCategories] = useState<KnowledgeCategory[]>([])
  const [viewMode, setViewMode] = useState<"all" | "bookmarks">("all")
  const [searchInput, setSearchInput] = useState("")
  const [appliedQuery, setAppliedQuery] = useState("")
  const [typeFilter, setTypeFilter] = useState<KnowledgeType | "all">("all")
  const [categoryId, setCategoryId] = useState("all")
  const [loading, setLoading] = useState(true)

  // Debounce searchInput -> appliedQuery (300ms)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAppliedQuery(searchInput.trim())
    }, 300)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const load = useCallback(async () => {
    if (!session?.access_token) return
    setLoading(true)
    try {
      const targetType = typeFilter === "all" ? undefined : typeFilter
      const targetCat = categoryId === "all" ? undefined : categoryId

      const [categoryRows, resultRows, bookmarkRows] = await Promise.all([
        getKnowledgeCategories(session.access_token),
        appliedQuery
          ? searchKnowledge(session.access_token, appliedQuery, {
              knowledge_type: targetType,
              category_id: targetCat,
            })
          : targetType
            ? getKnowledgeItems(session.access_token, targetType, {
                category_id: targetCat,
              })
            : Promise.all(
                TYPES.map((option) =>
                  getKnowledgeItems(session.access_token, option.value, {
                    category_id: targetCat,
                  })
                )
              ).then((groups) => groups.flat()),
        canBookmark
          ? getKnowledgeBookmarks(session.access_token)
          : Promise.resolve([]),
      ])
      setCategories(categoryRows)
      setItems(resultRows)
      setBookmarks(bookmarkRows)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Knowledge gagal dimuat."
      )
    } finally {
      setLoading(false)
    }
  }, [session?.access_token, appliedQuery, typeFilter, categoryId, canBookmark])

  useEffect(() => {
    void load()
  }, [load])

  const selectedCategory = useMemo(
    () => categories.find((c) => c.category_id === categoryId) ?? null,
    [categories, categoryId]
  )

  const bookmarkedItems = useMemo(() => {
    const q = appliedQuery.toLowerCase()
    return bookmarks
      .map((entry) => ({
        ...entry.item,
        knowledge_type: resolveKnowledgeType(
          entry.item,
          entry.bookmark.source_table
        ),
      }))
      .filter((item) => {
        if (typeFilter !== "all" && item.knowledge_type !== typeFilter) {
          return false
        }
        if (categoryId !== "all" && item.category_id !== categoryId) {
          return false
        }
        if (!q) return true
        return [itemTitle(item), itemPreview(item)].some((f) =>
          f.toLowerCase().includes(q)
        )
      })
  }, [bookmarks, typeFilter, categoryId, appliedQuery])

  const displayedItems = viewMode === "bookmarks" ? bookmarkedItems : items
  const hasFilters =
    Boolean(searchInput.trim()) || typeFilter !== "all" || categoryId !== "all"

  return (
    <main className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Knowledge Base
          </h1>
          <p className="text-sm text-muted-foreground">
            Pusat SOP, FAQ, artikel panduan, video pelatihan, dan studi kasus
            internal.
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
          {canManage && (
            <Button
              type="button"
              className="h-10 px-4"
              render={<Link to="/internal/kms/manage" />}
            >
              <SettingsIcon data-icon="inline-start" />
              Kelola Knowledge
            </Button>
          )}
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {canBookmark ? (
              <ToggleGroup
                value={[viewMode]}
                onValueChange={(values) => {
                  const next = values.find((v) => v !== viewMode) ?? values[0]
                  if (next) setViewMode(next as typeof viewMode)
                }}
                variant="outline"
                className="flex flex-wrap gap-1.5"
              >
                <ToggleGroupItem value="all" className="h-10 gap-2 px-3.5 text-sm">
                  <BookOpenIcon data-icon="inline-start" />
                  Semua Konten
                </ToggleGroupItem>
                <ToggleGroupItem
                  value="bookmarks"
                  className="h-10 gap-2 px-3.5 text-sm"
                >
                  <BookmarkIcon data-icon="inline-start" />
                  Bookmark Saya ({bookmarks.length})
                </ToggleGroupItem>
              </ToggleGroup>
            ) : (
              <CardTitle>Pustaka Knowledge</CardTitle>
            )}

            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <div className="w-full sm:w-72">
                <InputGroup className="h-10">
                  <InputGroupAddon align="inline-start">
                    <SearchIcon />
                  </InputGroupAddon>
                  <InputGroupInput
                    value={searchInput}
                    onChange={(event) => setSearchInput(event.target.value)}
                    placeholder="Cari SOP, FAQ, panduan..."
                    aria-label="Cari knowledge"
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

              <Select
                value={categoryId}
                onValueChange={(val) => setCategoryId(val ?? "all")}
              >
                <SelectTrigger className="h-10 w-full sm:w-48">
                  <SelectValue>
                    {categoryId === "all"
                      ? "Semua Kategori"
                      : selectedCategory?.nama_kategori ?? "Kategori"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="all">Semua Kategori</SelectItem>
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
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ToggleGroup
              value={[typeFilter]}
              onValueChange={(values) => {
                const next = values.find((v) => v !== typeFilter) ?? values[0]
                if (next) setTypeFilter(next as typeof typeFilter)
              }}
              variant="outline"
              className="flex flex-wrap gap-1.5"
            >
              <ToggleGroupItem value="all" className="h-9 px-3.5 text-sm">
                Semua Tipe
              </ToggleGroupItem>
              {TYPES.map((option) => (
                <ToggleGroupItem
                  key={option.value}
                  value={option.value}
                  className="h-9 px-3.5 text-sm"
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
                  setAppliedQuery("")
                  setTypeFilter("all")
                  setCategoryId("all")
                }}
              >
                Reset Filter
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="grid gap-4 md:grid-cols-2">
              {[1, 2, 3, 4].map((idx) => (
                <Skeleton key={idx} className="h-36 w-full" />
              ))}
            </div>
          ) : displayedItems.length === 0 ? (
            <Empty className="border-0 py-12">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  {viewMode === "bookmarks" ? <BookmarkIcon /> : <BookOpenIcon />}
                </EmptyMedia>
                <EmptyTitle>
                  {viewMode === "bookmarks"
                    ? "Belum ada bookmark tersimpan"
                    : hasFilters
                      ? "Konten tidak ditemukan"
                      : "Belum ada konten knowledge"}
                </EmptyTitle>
                <EmptyDescription>
                  {viewMode === "bookmarks"
                    ? "Klik tombol Bookmark pada halaman detail materi untuk menyimpannya di sini."
                    : "Coba ubah filter tipe, kategori, atau kata kunci pencarian."}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {displayedItems.map((item) => {
                const id = itemId(item)
                const kType = resolveKnowledgeType(item)
                const versionText = `v${String(item.nomor_versi || "1.0").replace(/^v/, "")}`
                return (
                  <Link
                    key={`${kType}-${id}`}
                    to={`/internal/kms/${kType}/${id}`}
                    className="group flex flex-col justify-between gap-3 rounded-xl border bg-card p-4 transition-colors hover:bg-accent/35"
                  >
                    <div className="flex flex-col gap-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant="outline"
                            className={cn(
                              "font-medium",
                              getKnowledgeTypeBadgeClass(kType)
                            )}
                          >
                            {formatKnowledgeTypeLabel(kType)}
                          </Badge>
                          {item.category?.nama_kategori && (
                            <Badge variant="secondary">
                              {item.category.nama_kategori}
                            </Badge>
                          )}
                        </div>
                        <span className="font-mono text-xs text-muted-foreground">
                          {versionText}
                        </span>
                      </div>

                      <h2 className="text-base font-semibold leading-snug group-hover:underline">
                        {itemTitle(item)}
                      </h2>
                      <p className="line-clamp-2 text-sm text-muted-foreground">
                        {itemPreview(item)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-xs text-muted-foreground">
                      <div className="flex flex-wrap gap-1.5">
                        {(item.tags ?? []).slice(0, 3).map((tag) => (
                          <span
                            key={tag}
                            className="rounded bg-muted px-2 py-0.5 text-[11px]"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <EyeIcon className="size-3.5" />
                        {item.view_count || 0} dibaca
                      </span>
                    </div>
                  </Link>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </main>
  )
}

export function KnowledgeDetailPage() {
  const { session, can } = useAuth()
  const params = useParams<{ knowledgeType: KnowledgeType; itemId: string }>()
  const navigate = useNavigate()
  const canManage = can("kms.manage")
  const canBookmark = can("kms.bookmark")

  const [item, setItem] = useState<KnowledgeItem | null>(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)

  // Editable fields per type
  const [editSummary, setEditSummary] = useState("")
  const [editContent, setEditContent] = useState("")
  const [editAnalisis, setEditAnalisis] = useState("")
  const [editSolusi, setEditSolusi] = useState("")
  const [editPelajaran, setEditPelajaran] = useState("")

  const [bookmarked, setBookmarked] = useState(false)
  const [attachments, setAttachments] = useState<KnowledgeAttachment[]>([])
  const [versions, setVersions] = useState<KnowledgeVersion[]>([])
  const [uploading, setUploading] = useState(false)

  // Dialogs (replacing window.prompt / window.confirm)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [archiveReason, setArchiveReason] = useState("")
  const [archiveTouched, setArchiveTouched] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [restoreVersionTarget, setRestoreVersionTarget] =
    useState<KnowledgeVersion | null>(null)
  const [dialogBusy, setDialogBusy] = useState(false)

  const populateEditDrafts = (data: KnowledgeItem, kType: KnowledgeType) => {
    setEditSummary(data.ringkasan || data.deskripsi || "")
    if (kType === "faq") {
      setEditContent(data.jawaban || "")
    } else if (kType === "video") {
      setEditContent(data.video_url || "")
    } else if (kType === "case_study") {
      setEditContent(data.kronologi || "")
      setEditAnalisis(data.analisis || "")
      setEditSolusi(data.solusi || "")
      setEditPelajaran(data.pelajaran || "")
    } else {
      setEditContent(data.konten || "")
    }
  }

  const load = useCallback(async () => {
    if (!session?.access_token || !params.knowledgeType || !params.itemId) return
    setLoading(true)
    try {
      const [result, bookmarkRows, nextAttachments] = await Promise.all([
        getKnowledgeItem(
          session.access_token,
          params.knowledgeType,
          params.itemId
        ),
        canBookmark
          ? getKnowledgeBookmarks(session.access_token)
          : Promise.resolve([]),
        getKnowledgeAttachments(
          session.access_token,
          params.knowledgeType,
          params.itemId
        ),
      ])
      setItem(result)
      populateEditDrafts(result, params.knowledgeType)
      setBookmarked(
        bookmarkRows.some((entry) => entry.bookmark.source_id === params.itemId)
      )
      setAttachments(nextAttachments)
      if (canManage) {
        setVersions(
          await getKnowledgeVersions(
            session.access_token,
            params.knowledgeType,
            params.itemId
          )
        )
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Detail knowledge gagal dimuat."
      )
    } finally {
      setLoading(false)
    }
  }, [session?.access_token, params.knowledgeType, params.itemId, canManage, canBookmark])

  useEffect(() => {
    void load()
  }, [load])

  async function handleSaveEdit(event: FormEvent) {
    event.preventDefault()
    if (!session?.access_token || !item || !params.knowledgeType || !params.itemId)
      return
    setSaving(true)
    try {
      let payload: Record<string, unknown> = {}
      if (params.knowledgeType === "faq") {
        payload = { jawaban: editContent.trim() }
      } else if (params.knowledgeType === "video") {
        payload = {
          deskripsi: editSummary.trim(),
          video_url: editContent.trim(),
        }
      } else if (params.knowledgeType === "case_study") {
        payload = {
          ringkasan: editSummary.trim(),
          kronologi: editContent.trim(),
          analisis: editAnalisis.trim(),
          solusi: editSolusi.trim(),
          pelajaran: editPelajaran.trim(),
        }
      } else {
        payload = {
          ringkasan: editSummary.trim(),
          konten: editContent.trim(),
        }
      }
      await updateKnowledgeItem(
        session.access_token,
        params.knowledgeType,
        params.itemId,
        payload
      )
      setEditing(false)
      await load()
      toast.success("Konten berhasil diperbarui.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Konten gagal diperbarui."
      )
    } finally {
      setSaving(false)
    }
  }

  async function toggleBookmark() {
    if (!session?.access_token || !item || !params.knowledgeType || !params.itemId)
      return
    try {
      if (bookmarked) {
        await removeKnowledgeBookmark(
          session.access_token,
          params.knowledgeType,
          params.itemId
        )
        setBookmarked(false)
        toast.success("Bookmark dihapus.")
      } else {
        await addKnowledgeBookmark(
          session.access_token,
          params.knowledgeType,
          params.itemId
        )
        setBookmarked(true)
        toast.success("Disimpan ke Bookmark Saya.")
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Bookmark gagal diperbarui."
      )
    }
  }

  async function handlePublishOrRestore(action: "publish" | "restore") {
    if (!session?.access_token || !params.knowledgeType || !params.itemId) return
    setDialogBusy(true)
    try {
      if (action === "publish") {
        await publishKnowledgeItem(
          session.access_token,
          params.knowledgeType,
          params.itemId,
          { catatan_perubahan: "Dipublikasikan dari halaman detail." }
        )
        toast.success("Konten berhasil dipublikasikan.")
      } else {
        await restoreKnowledgeItem(
          session.access_token,
          params.knowledgeType,
          params.itemId
        )
        toast.success("Konten dipulihkan sebagai draf.")
      }
      await load()
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Status knowledge gagal diperbarui."
      )
    } finally {
      setDialogBusy(false)
    }
  }

  async function handleConfirmArchive(event: FormEvent) {
    event.preventDefault()
    setArchiveTouched(true)
    if (
      !session?.access_token ||
      !params.knowledgeType ||
      !params.itemId ||
      !archiveReason.trim()
    ) {
      return
    }
    setDialogBusy(true)
    try {
      await archiveKnowledgeItem(
        session.access_token,
        params.knowledgeType,
        params.itemId,
        archiveReason.trim()
      )
      setArchiveOpen(false)
      setArchiveReason("")
      await load()
      toast.success("Konten diarsipkan.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Konten gagal diarsipkan."
      )
    } finally {
      setDialogBusy(false)
    }
  }

  async function handleConfirmDelete() {
    if (!session?.access_token || !params.knowledgeType || !params.itemId) return
    setDialogBusy(true)
    try {
      await deleteKnowledgeItem(
        session.access_token,
        params.knowledgeType,
        params.itemId
      )
      toast.success("Konten berhasil dihapus.")
      navigate("/internal/kms")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Konten gagal dihapus."
      )
    } finally {
      setDialogBusy(false)
    }
  }

  async function handleConfirmRestoreVersion() {
    if (
      !session?.access_token ||
      !params.knowledgeType ||
      !params.itemId ||
      !restoreVersionTarget
    ) {
      return
    }
    setDialogBusy(true)
    try {
      await restoreKnowledgeVersion(
        session.access_token,
        params.knowledgeType,
        params.itemId,
        restoreVersionTarget.version_id
      )
      setRestoreVersionTarget(null)
      await load()
      toast.success("Versi berhasil dipulihkan sebagai draf.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Versi gagal dipulihkan."
      )
    } finally {
      setDialogBusy(false)
    }
  }

  async function uploadAttachment(file: File) {
    if (!session?.access_token || !params.knowledgeType || !params.itemId) return
    setUploading(true)
    let path = ""
    let bucket = ""
    try {
      const upload = await getKnowledgeUploadPath(
        session.access_token,
        params.knowledgeType,
        params.itemId,
        file
      )
      path = upload.path
      bucket = upload.bucket
      const result = await getSupabaseClient()
        .storage.from(bucket)
        .upload(path, file, { contentType: file.type, upsert: false })
      if (result.error) throw result.error
      await createKnowledgeAttachment(
        session.access_token,
        params.knowledgeType,
        params.itemId,
        {
          storage_bucket: bucket,
          storage_path: path,
          file_name: upload.file_name,
          mime_type: file.type || upload.mime_type,
          file_size: file.size,
        }
      )
      await load()
      toast.success("Lampiran berhasil diunggah.")
    } catch (error) {
      if (path && bucket) {
        await getSupabaseClient().storage.from(bucket).remove([path])
      }
      toast.error(
        error instanceof Error ? error.message : "Lampiran gagal diunggah."
      )
    } finally {
      setUploading(false)
    }
  }

  async function downloadAttachment(attachment: KnowledgeAttachment) {
    if (!session?.access_token) return
    try {
      const result = await getKnowledgeAttachmentDownloadUrl(
        session.access_token,
        attachment.attachment_id
      )
      window.open(result.url, "_blank", "noopener,noreferrer")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Lampiran gagal dibuka."
      )
    }
  }

  if (loading && !item) {
    return (
      <main className="flex flex-col gap-6 p-4 md:p-6">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-72 w-full" />
      </main>
    )
  }

  if (!item || !params.knowledgeType) {
    return (
      <main className="p-6">
        <Empty className="border bg-card py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BookOpenIcon />
            </EmptyMedia>
            <EmptyTitle>Konten tidak ditemukan</EmptyTitle>
            <EmptyDescription>
              Materi yang Anda cari mungkin telah dihapus atau dipindahkan.
            </EmptyDescription>
          </EmptyHeader>
          <Button variant="outline" render={<Link to="/internal/kms" />}>
            Kembali ke Knowledge Base
          </Button>
        </Empty>
      </main>
    )
  }

  const effectiveStatus = item.status || (item.is_published ? "published" : "draft")
  const kType = params.knowledgeType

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

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex max-w-3xl flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className={cn("font-medium", getKnowledgeTypeBadgeClass(kType))}
            >
              {formatKnowledgeTypeLabel(kType)}
            </Badge>
            {item.category?.nama_kategori && (
              <Badge variant="secondary">{item.category.nama_kategori}</Badge>
            )}
            <Badge
              variant="outline"
              className={cn("font-medium", getStatusBadgeClass(effectiveStatus))}
            >
              {formatStatusLabel(effectiveStatus)}
            </Badge>
          </div>

          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
            {itemTitle(item)}
          </h1>

          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground tabular-nums">
            <span>
              Versi v{String(item.nomor_versi || "1.0").replace(/^v/, "")}
            </span>
            <span>·</span>
            <span>{item.view_count || 0} kali dibaca</span>
            {(item.tags ?? []).length > 0 && (
              <>
                <span>·</span>
                <div className="flex flex-wrap gap-1.5">
                  {item.tags?.map((tag) => (
                    <span
                      key={tag}
                      className="rounded bg-muted px-2 py-0.5 text-[11px]"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canBookmark && (
            <Button
              type="button"
              variant={bookmarked ? "default" : "outline"}
              className="h-10 px-4"
              onClick={() => void toggleBookmark()}
            >
              <StarIcon
                data-icon="inline-start"
                className={bookmarked ? "fill-current" : undefined}
              />
              {bookmarked ? "Tersimpan" : "Bookmark"}
            </Button>
          )}
          {canManage && (
            <>
              <Button
                type="button"
                variant="outline"
                className="h-10 px-4"
                onClick={() => {
                  populateEditDrafts(item, kType)
                  setEditing((val) => !val)
                }}
              >
                <PencilIcon data-icon="inline-start" />
                {editing ? "Batal Edit" : "Edit"}
              </Button>
              {effectiveStatus === "draft" && (
                <Button
                  type="button"
                  className="h-10 px-4"
                  disabled={dialogBusy}
                  onClick={() => void handlePublishOrRestore("publish")}
                >
                  <CheckIcon data-icon="inline-start" />
                  Publikasikan
                </Button>
              )}
              {effectiveStatus === "published" && (
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 px-4"
                  disabled={dialogBusy}
                  onClick={() => {
                    setArchiveReason("")
                    setArchiveTouched(false)
                    setArchiveOpen(true)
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
                  className="h-10 px-4"
                  disabled={dialogBusy}
                  onClick={() => void handlePublishOrRestore("restore")}
                >
                  <RotateCcwIcon data-icon="inline-start" />
                  Pulihkan Draf
                </Button>
              )}
              <Button
                type="button"
                variant="destructive"
                className="h-10 px-4"
                disabled={dialogBusy}
                onClick={() => setDeleteOpen(true)}
              >
                <Trash2Icon data-icon="inline-start" />
                Hapus
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Main Content Card (No duplicate rendering!) */}
      <Card>
        <CardContent className="p-6">
          {editing ? (
            <form
              onSubmit={(event) => void handleSaveEdit(event)}
              className="flex flex-col gap-4"
            >
              <FieldGroup>
                {kType !== "faq" && (
                  <Field>
                    <FieldLabel htmlFor="kms-edit-summary">
                      {kType === "video" ? "Deskripsi video" : "Ringkasan"}
                    </FieldLabel>
                    <Textarea
                      id="kms-edit-summary"
                      rows={3}
                      value={editSummary}
                      onChange={(event) => setEditSummary(event.target.value)}
                    />
                  </Field>
                )}

                <Field>
                  <FieldLabel htmlFor="kms-edit-content">
                    {kType === "faq"
                      ? "Jawaban FAQ"
                      : kType === "video"
                        ? "URL Video"
                        : kType === "case_study"
                          ? "1. Kronologi Kejadian"
                          : "Isi Konten"}
                  </FieldLabel>
                  {kType === "video" ? (
                    <Input
                      id="kms-edit-content"
                      type="url"
                      className="h-10"
                      value={editContent}
                      onChange={(event) => setEditContent(event.target.value)}
                      required
                    />
                  ) : (
                    <Textarea
                      id="kms-edit-content"
                      rows={kType === "case_study" ? 4 : 10}
                      value={editContent}
                      onChange={(event) => setEditContent(event.target.value)}
                      required
                    />
                  )}
                </Field>

                {kType === "case_study" && (
                  <>
                    <Field>
                      <FieldLabel htmlFor="kms-edit-analisis">
                        2. Analisis Masalah
                      </FieldLabel>
                      <Textarea
                        id="kms-edit-analisis"
                        rows={4}
                        value={editAnalisis}
                        onChange={(event) =>
                          setEditAnalisis(event.target.value)
                        }
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="kms-edit-solusi">
                        3. Solusi & Tindakan
                      </FieldLabel>
                      <Textarea
                        id="kms-edit-solusi"
                        rows={4}
                        value={editSolusi}
                        onChange={(event) => setEditSolusi(event.target.value)}
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="kms-edit-pelajaran">
                        4. Pelajaran (Lessons Learned)
                      </FieldLabel>
                      <Textarea
                        id="kms-edit-pelajaran"
                        rows={3}
                        value={editPelajaran}
                        onChange={(event) =>
                          setEditPelajaran(event.target.value)
                        }
                      />
                    </Field>
                  </>
                )}
              </FieldGroup>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="h-10"
                  onClick={() => setEditing(false)}
                >
                  Batal
                </Button>
                <Button type="submit" className="h-10 px-5" disabled={saving}>
                  {saving ? "Menyimpan..." : "Simpan Perubahan"}
                </Button>
              </div>
            </form>
          ) : kType === "faq" ? (
            <div className="flex flex-col gap-3">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Jawaban
              </p>
              <div className="whitespace-pre-wrap text-sm leading-relaxed">
                {item.jawaban || "Belum ada jawaban."}
              </div>
            </div>
          ) : kType === "video" ? (
            <div className="flex flex-col gap-5">
              {item.deskripsi && (
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                  {item.deskripsi}
                </p>
              )}
              {item.video_url ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/30 p-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                      <VideoIcon className="size-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium">Materi Video</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {item.video_url}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    className="h-10 shrink-0 px-4"
                    onClick={() =>
                      window.open(item.video_url!, "_blank", "noopener,noreferrer")
                    }
                  >
                    Buka Video
                    <ExternalLinkIcon data-icon="inline-end" />
                  </Button>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Tautan video belum tersedia.
                </p>
              )}
            </div>
          ) : kType === "case_study" ? (
            <div className="flex flex-col gap-5">
              {item.ringkasan && (
                <div className="rounded-lg border bg-muted/30 p-4 text-sm leading-relaxed">
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Ringkasan Kasus
                  </p>
                  <p className="whitespace-pre-wrap">{item.ringkasan}</p>
                </div>
              )}
              <div className="grid gap-4 md:grid-cols-2">
                <CaseSection title="1. Kronologi" text={item.kronologi} />
                <CaseSection title="2. Analisis" text={item.analisis} />
                <CaseSection title="3. Solusi" text={item.solusi} />
                <CaseSection title="4. Pelajaran" text={item.pelajaran} />
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              {item.ringkasan && (
                <>
                  <div className="rounded-lg border bg-muted/30 p-4 text-sm leading-relaxed">
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Ringkasan
                    </p>
                    <p className="whitespace-pre-wrap">{item.ringkasan}</p>
                  </div>
                  <Separator />
                </>
              )}
              <div className="whitespace-pre-wrap text-sm leading-relaxed">
                {item.konten || "Belum ada isi konten."}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Attachments & Version History */}
      <div
        className={
          canManage ? "grid gap-6 lg:grid-cols-2" : "grid gap-6"
        }
      >
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">Lampiran Pendukung</CardTitle>
              <CardDescription>
                Dokumen atau gambar referensi tambahan ({attachments.length}).
              </CardDescription>
            </div>
            {canManage && (
              <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border bg-background px-3 text-sm font-medium transition-colors hover:bg-muted">
                <UploadIcon className="size-4" />
                {uploading ? "Mengunggah..." : "Tambah"}
                <input
                  className="hidden"
                  type="file"
                  disabled={uploading}
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    if (file) void uploadAttachment(file)
                    event.currentTarget.value = ""
                  }}
                />
              </label>
            )}
          </CardHeader>
          <CardContent className="flex flex-col gap-2.5">
            {attachments.length === 0 ? (
              <p className="rounded-lg border border-dashed p-5 text-center text-xs text-muted-foreground">
                Belum ada file lampiran untuk materi ini.
              </p>
            ) : (
              attachments.map((attachment) => {
                const sizeText = formatFileSize(
                  attachment.file_size ?? attachment.ukuran_bytes
                )
                return (
                  <div
                    className="flex items-center justify-between gap-3 rounded-lg border p-3"
                    key={attachment.attachment_id}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {attachment.file_name ||
                          attachment.nama_file ||
                          "Lampiran"}
                      </p>
                      {sizeText && (
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {sizeText}
                        </p>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-9 shrink-0 px-3"
                      onClick={() => void downloadAttachment(attachment)}
                    >
                      <DownloadIcon data-icon="inline-start" />
                      Buka
                    </Button>
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>

        {canManage && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Riwayat Versi</CardTitle>
              <CardDescription>
                Jejak revisi dan publikasi materi ({versions.length}).
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2.5">
              {versions.length === 0 ? (
                <p className="rounded-lg border border-dashed p-5 text-center text-xs text-muted-foreground">
                  Belum ada riwayat versi tercatat.
                </p>
              ) : (
                versions.map((version) => (
                  <div
                    className="flex items-center justify-between gap-3 rounded-lg border p-3"
                    key={version.version_id}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold">
                          v{String(version.nomor_versi).replace(/^v/, "")}
                        </span>
                        <Badge variant="outline">
                          {formatVersionChangeTypeLabel(version.change_type)}
                        </Badge>
                      </div>
                      <p className="mt-1 truncate text-xs text-muted-foreground">
                        {version.catatan_perubahan || "Tanpa catatan perubahan"}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-9 shrink-0 px-3"
                      onClick={() => setRestoreVersionTarget(version)}
                    >
                      <RotateCcwIcon data-icon="inline-start" />
                      Pulihkan
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Archive Dialog */}
      <Dialog
        open={archiveOpen}
        onOpenChange={(open) => {
          if (!open && !dialogBusy) setArchiveOpen(false)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Arsipkan Konten Knowledge?</DialogTitle>
            <DialogDescription>
              Konten yang diarsipkan tidak lagi tampil di pencarian staf sampai
              dipulihkan kembali.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => void handleConfirmArchive(event)}
            className="flex flex-col gap-4"
          >
            <FieldGroup>
              <Field
                data-invalid={
                  archiveTouched && !archiveReason.trim() ? true : undefined
                }
              >
                <FieldLabel htmlFor="kms-archive-reason">
                  Alasan pengarsipan
                </FieldLabel>
                <Textarea
                  id="kms-archive-reason"
                  rows={3}
                  value={archiveReason}
                  onChange={(event) => setArchiveReason(event.target.value)}
                  onBlur={() => setArchiveTouched(true)}
                  aria-invalid={
                    archiveTouched && !archiveReason.trim() ? true : undefined
                  }
                  placeholder="Contoh: SOP digantikan oleh kebijakan versi terbaru."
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
                disabled={dialogBusy}
                onClick={() => setArchiveOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                className="h-10 px-5"
                disabled={dialogBusy || !archiveReason.trim()}
              >
                <ArchiveIcon data-icon="inline-start" />
                {dialogBusy ? "Mengarsipkan..." : "Ya, Arsipkan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={deleteOpen}
        onOpenChange={(open) => {
          if (!open && !dialogBusy) setDeleteOpen(false)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus "{itemTitle(item)}"?</DialogTitle>
            <DialogDescription>
              Tindakan ini menghapus konten knowledge secara permanen dan tidak
              dapat dibatalkan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-10"
              disabled={dialogBusy}
              onClick={() => setDeleteOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="h-10 px-5"
              disabled={dialogBusy}
              onClick={() => void handleConfirmDelete()}
            >
              <Trash2Icon data-icon="inline-start" />
              {dialogBusy ? "Menghapus..." : "Ya, Hapus Permanen"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Restore Version Confirmation Dialog */}
      <Dialog
        open={Boolean(restoreVersionTarget)}
        onOpenChange={(open) => {
          if (!open && !dialogBusy) setRestoreVersionTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Pulihkan Versi {restoreVersionTarget?.nomor_versi}?
            </DialogTitle>
            <DialogDescription>
              Isi konten dari versi ini akan disalin kembali sebagai draf untuk
              Anda tinjau sebelum dipublikasikan ulang.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-10"
              disabled={dialogBusy}
              onClick={() => setRestoreVersionTarget(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              className="h-10 px-5"
              disabled={dialogBusy}
              onClick={() => void handleConfirmRestoreVersion()}
            >
              <RotateCcwIcon data-icon="inline-start" />
              {dialogBusy ? "Memulihkan..." : "Ya, Pulihkan Versi"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  )
}

function CaseSection({
  title,
  text,
}: {
  title: string
  text?: string | null
}) {
  return (
    <div className="flex flex-col gap-1.5 rounded-xl border bg-card p-4">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </h3>
      <p className="whitespace-pre-wrap text-sm leading-relaxed">
        {text || "-"}
      </p>
    </div>
  )
}
