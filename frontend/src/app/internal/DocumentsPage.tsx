import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react"
import {
  ExternalLinkIcon,
  FileTextIcon,
  RefreshCwIcon,
  SearchIcon,
  UploadIcon,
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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "cn"
import {
  formatDocumentTypeLabel,
  formatStatusLabel,
  getDocumentTypeBadgeClass,
  getStatusBadgeClass,
} from "../../../lib/formatters"
import {
  createInternalDocument,
  getDocumentDownloadUrl,
  getDocumentUploadPath,
  getInternalDocuments,
  type InternalDocument,
} from "../../../lib/api"
import { getSupabaseClient } from "../../../lib/supabase"
import { useAuth } from "../../auth/AuthContext"

const DOCUMENT_TYPES = [
  "laporan_stok",
  "memo_internal",
  "sop",
  "berita_acara",
  "bukti_mutasi",
  "lainnya",
] as const

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return "-"
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export default function DocumentsPage() {
  const { session, can } = useAuth()
  const canManage = can("oas.documents.manage")

  const [documents, setDocuments] = useState<InternalDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [typeFilter, setTypeFilter] = useState("all")

  // Upload form
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState("")
  const [type, setType] = useState("lainnya")
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    if (!session?.access_token) return
    setLoading(true)
    try {
      setDocuments(await getInternalDocuments(session.access_token))
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Dokumen gagal dimuat."
      )
    } finally {
      setLoading(false)
    }
  }, [session?.access_token])

  useEffect(() => {
    void load()
  }, [load])

  const filteredDocuments = useMemo(() => {
    const q = search.toLowerCase().trim()
    return documents.filter((doc) => {
      if (typeFilter !== "all" && doc.tipe_dokumen !== typeFilter) return false
      if (!q) return true
      return [doc.judul, doc.file_name, formatDocumentTypeLabel(doc.tipe_dokumen)].some(
        (field) => field?.toLowerCase().includes(q)
      )
    })
  }, [documents, typeFilter, search])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!session?.access_token || !canManage || !file || !title.trim()) return
    setSaving(true)
    let path = ""
    let bucket = ""
    try {
      const upload = await getDocumentUploadPath(session.access_token, file)
      path = upload.path
      bucket = upload.bucket
      const { error } = await getSupabaseClient()
        .storage.from(bucket)
        .upload(path, file, { contentType: file.type, upsert: false })
      if (error) throw error
      await createInternalDocument(session.access_token, {
        tipe_dokumen: type,
        judul: title.trim(),
        status: "draft",
        storage_bucket: bucket,
        storage_path: path,
        file_name: upload.file_name,
        mime_type: file.type || upload.mime_type,
        file_size: file.size,
      })
      setTitle("")
      setFile(null)
      await load()
      toast.success("Dokumen berhasil diunggah.")
    } catch (error) {
      if (path && bucket) {
        await getSupabaseClient().storage.from(bucket).remove([path])
      }
      toast.error(
        error instanceof Error ? error.message : "Dokumen gagal diunggah."
      )
    } finally {
      setSaving(false)
    }
  }

  async function download(document: InternalDocument) {
    if (!session?.access_token) return
    try {
      const result = await getDocumentDownloadUrl(
        session.access_token,
        document.document_id
      )
      window.open(result.url, "_blank", "noopener,noreferrer")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "File gagal dibuka."
      )
    }
  }

  return (
    <main className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Dokumen Internal
          </h1>
          <p className="text-sm text-muted-foreground">
            Arsip SOP, berita acara, memo, dan bukti operasional toko.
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
          canManage
            ? "grid items-start gap-6 lg:grid-cols-[1fr_360px]"
            : "grid gap-6"
        }
      >
        <Card>
          <CardHeader className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="flex items-center gap-2">
                <span>Daftar Dokumen</span>
                <Badge variant="secondary" className="tabular-nums">
                  {filteredDocuments.length}
                </Badge>
              </CardTitle>

              <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                <div className="w-full sm:w-64">
                  <InputGroup className="h-10">
                    <InputGroupAddon align="inline-start">
                      <SearchIcon />
                    </InputGroupAddon>
                    <InputGroupInput
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Cari judul atau nama file..."
                      aria-label="Cari dokumen"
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

                <Select
                  value={typeFilter}
                  onValueChange={(val) => setTypeFilter(val ?? "all")}
                >
                  <SelectTrigger className="h-10 w-full sm:w-44">
                    <SelectValue>
                      {typeFilter === "all"
                        ? "Semua Tipe"
                        : formatDocumentTypeLabel(typeFilter)}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="all">Semua Tipe</SelectItem>
                      {DOCUMENT_TYPES.map((item) => (
                        <SelectItem key={item} value={item}>
                          {formatDocumentTypeLabel(item)}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>

          <CardContent className="flex flex-col gap-3">
            {loading ? (
              <div className="flex flex-col gap-3">
                {[1, 2, 3].map((idx) => (
                  <Skeleton key={idx} className="h-18 w-full" />
                ))}
              </div>
            ) : filteredDocuments.length === 0 ? (
              <Empty className="border-0 py-10">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <FileTextIcon />
                  </EmptyMedia>
                  <EmptyTitle>
                    {search || typeFilter !== "all"
                      ? "Dokumen tidak ditemukan"
                      : "Belum ada dokumen"}
                  </EmptyTitle>
                  <EmptyDescription>
                    {search || typeFilter !== "all"
                      ? "Coba ubah filter tipe atau kata kunci pencarian."
                      : "Dokumen internal yang diunggah akan muncul di sini."}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              filteredDocuments.map((document) => (
                <div
                  key={document.document_id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4"
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{document.judul}</p>
                      <Badge
                        variant="outline"
                        className={cn(
                          "font-medium",
                          getDocumentTypeBadgeClass(document.tipe_dokumen)
                        )}
                      >
                        {formatDocumentTypeLabel(document.tipe_dokumen)}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={cn(
                          "font-medium",
                          getStatusBadgeClass(document.status)
                        )}
                      >
                        {formatStatusLabel(document.status)}
                      </Badge>
                    </div>
                    <p className="truncate text-xs text-muted-foreground tabular-nums">
                      {document.file_name || "Lampiran"} ·{" "}
                      {formatFileSize(document.file_size)} ·{" "}
                      {new Date(document.created_at).toLocaleDateString("id-ID")}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-10 shrink-0 px-4"
                    onClick={() => void download(document)}
                  >
                    <ExternalLinkIcon data-icon="inline-start" />
                    Buka File
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {canManage && (
          <Card>
            <CardHeader>
              <CardTitle>Upload Dokumen</CardTitle>
              <CardDescription>
                Format PDF, Word, atau gambar (maks. 10 MB).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                className="flex flex-col gap-4"
                onSubmit={(event) => void submit(event)}
              >
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="doc-title">Judul dokumen</FieldLabel>
                    <Input
                      id="doc-title"
                      className="h-10"
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                      placeholder="Contoh: SOP Tutup Shift Kasir"
                      required
                    />
                  </Field>

                  <Field>
                    <FieldLabel>Tipe dokumen</FieldLabel>
                    <Select
                      value={type}
                      onValueChange={(val) => setType(val ?? "lainnya")}
                    >
                      <SelectTrigger className="h-10 w-full">
                        <SelectValue>{formatDocumentTypeLabel(type)}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {DOCUMENT_TYPES.map((item) => (
                            <SelectItem key={item} value={item}>
                              {formatDocumentTypeLabel(item)}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="doc-file">File lampiran</FieldLabel>
                    <Input
                      id="doc-file"
                      type="file"
                      accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
                      onChange={(event) =>
                        setFile(event.target.files?.[0] ?? null)
                      }
                      required
                    />
                  </Field>
                </FieldGroup>

                <Button
                  type="submit"
                  className="h-11 w-full"
                  disabled={saving || !file || !title.trim()}
                >
                  <UploadIcon data-icon="inline-start" />
                  {saving ? "Mengunggah..." : "Upload Dokumen"}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </main>
  )
}
