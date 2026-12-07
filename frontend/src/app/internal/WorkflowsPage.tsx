import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react"
import {
  CheckIcon,
  GitPullRequestIcon,
  RefreshCwIcon,
  SearchIcon,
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
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  approveWorkflow,
  getWorkflows,
  rejectWorkflow,
  type StockWorkflow,
} from "../../../lib/api"
import { useAuth } from "../../auth/AuthContext"

const STATUS_LABELS: Record<string, string> = {
  pending: "Menunggu",
  approved: "Disetujui",
  executed: "Selesai",
  rejected: "Ditolak",
  failed: "Gagal",
}

const REQUEST_TYPE_LABELS: Record<string, string> = {
  stock_adjustment: "Penyesuaian Stok",
  stock_damaged: "Barang Rusak",
  stock_return_in: "Retur Masuk",
  stock_return_out: "Retur Keluar",
}

function statusBadgeVariant(
  status: string
): "default" | "secondary" | "destructive" | "outline" {
  if (status === "rejected" || status === "failed") return "destructive"
  if (status === "executed" || status === "approved") return "secondary"
  return "outline"
}

export default function WorkflowsPage() {
  const { session, profile, can } = useAuth()
  const canApprove = can("oas.workflows.approve")

  const [items, setItems] = useState<StockWorkflow[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState<
    "all" | "pending" | "completed" | "rejected"
  >("all")
  const [search, setSearch] = useState("")

  // Decision dialog (replaces window.prompt)
  const [decisionTarget, setDecisionTarget] = useState<{
    item: StockWorkflow
    mode: "approve" | "reject"
  } | null>(null)
  const [decisionNote, setDecisionNote] = useState("")
  const [noteTouched, setNoteTouched] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const load = useCallback(async () => {
    if (!session?.access_token) return
    setLoading(true)
    try {
      setItems(await getWorkflows(session.access_token))
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Workflow gagal dimuat."
      )
    } finally {
      setLoading(false)
    }
  }, [session?.access_token])

  useEffect(() => {
    void load()
  }, [load])

  const filteredItems = useMemo(() => {
    const q = search.toLowerCase().trim()
    return items.filter((item) => {
      if (statusFilter === "pending" && item.current_status !== "pending") {
        return false
      }
      if (
        statusFilter === "completed" &&
        item.current_status !== "approved" &&
        item.current_status !== "executed"
      ) {
        return false
      }
      if (
        statusFilter === "rejected" &&
        item.current_status !== "rejected" &&
        item.current_status !== "failed"
      ) {
        return false
      }
      if (!q) return true
      const productName = String(item.metadata?.product_name ?? "")
      return [item.tipe_request, item.deskripsi, productName, item.reference_id].some(
        (field) => field?.toLowerCase().includes(q)
      )
    })
  }, [items, statusFilter, search])

  function openDecision(item: StockWorkflow, mode: "approve" | "reject") {
    setDecisionTarget({ item, mode })
    setDecisionNote("")
    setNoteTouched(false)
  }

  async function submitDecision(event: FormEvent) {
    event.preventDefault()
    setNoteTouched(true)
    if (!session?.access_token || !decisionTarget) return
    const { item, mode } = decisionTarget
    const trimmed = decisionNote.trim()
    if (mode === "reject" && !trimmed) return

    setSubmitting(true)
    try {
      if (mode === "approve") {
        await approveWorkflow(
          session.access_token,
          item.request_id,
          trimmed || undefined
        )
        toast.success("Workflow disetujui dan diproses.")
      } else {
        await rejectWorkflow(session.access_token, item.request_id, trimmed)
        toast.success("Workflow ditolak.")
      }
      setDecisionTarget(null)
      await load()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Workflow gagal diproses."
      )
    } finally {
      setSubmitting(false)
    }
  }

  const isRejectInvalid =
    decisionTarget?.mode === "reject" && noteTouched && !decisionNote.trim()

  return (
    <main className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Workflow Approval
          </h1>
          <p className="text-sm text-muted-foreground">
            Kontrol pengajuan adjustment, barang rusak, dan retur stok.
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

      <Card>
        <CardHeader className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2">
              <span>Daftar Request Workflow</span>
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
                  placeholder="Cari produk, tipe, atau alasan..."
                  aria-label="Cari workflow"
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
            <ToggleGroupItem value="pending" className="h-9 px-3.5 text-sm">
              Menunggu
            </ToggleGroupItem>
            <ToggleGroupItem value="completed" className="h-9 px-3.5 text-sm">
              Disetujui / Selesai
            </ToggleGroupItem>
            <ToggleGroupItem value="rejected" className="h-9 px-3.5 text-sm">
              Ditolak / Gagal
            </ToggleGroupItem>
          </ToggleGroup>
        </CardHeader>

        <CardContent className="flex flex-col gap-3">
          {loading ? (
            <div className="flex flex-col gap-3">
              {[1, 2, 3].map((idx) => (
                <Skeleton key={idx} className="h-28 w-full" />
              ))}
            </div>
          ) : filteredItems.length === 0 ? (
            <Empty className="border-0 py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <GitPullRequestIcon />
                </EmptyMedia>
                <EmptyTitle>
                  {search || statusFilter !== "all"
                    ? "Workflow tidak ditemukan"
                    : "Belum ada request workflow"}
                </EmptyTitle>
                <EmptyDescription>
                  {search || statusFilter !== "all"
                    ? "Coba ubah filter status atau kata kunci pencarian."
                    : "Pengajuan penyesuaian stok dari gudang akan muncul di sini."}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            filteredItems.map((item) => {
              const metadata = item.metadata || {}
              const isOwnRequest = item.requested_by === profile?.entity_id
              return (
                <div
                  key={item.request_id}
                  className="flex flex-col gap-3 rounded-lg border bg-card p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline">
                          {REQUEST_TYPE_LABELS[item.tipe_request] ??
                            item.tipe_request}
                        </Badge>
                        <span className="font-medium">
                          {String(metadata.product_name || item.reference_id)}
                        </span>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {item.deskripsi}
                      </p>
                    </div>
                    <Badge variant={statusBadgeVariant(item.current_status)}>
                      {STATUS_LABELS[item.current_status] ?? item.current_status}
                    </Badge>
                  </div>

                  <div className="grid gap-1 text-xs text-muted-foreground sm:grid-cols-3">
                    <span className="tabular-nums">
                      Perubahan: {String(metadata.qty_change ?? "-")}
                    </span>
                    <span className="tabular-nums">
                      Stok: {String(metadata.stok_sebelum ?? "-")} →{" "}
                      {String(metadata.stok_diharapkan ?? "-")}
                    </span>
                    <span className="tabular-nums">
                      Dibuat:{" "}
                      {new Date(item.created_at).toLocaleString("id-ID")}
                    </span>
                  </div>

                  {item.approval?.catatan && (
                    <p className="rounded bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                      Catatan approval: {item.approval.catatan}
                    </p>
                  )}

                  {canApprove &&
                    item.current_status === "pending" &&
                    !isOwnRequest && (
                      <div className="flex flex-wrap justify-end gap-2 border-t pt-3">
                        <Button
                          type="button"
                          variant="destructive"
                          className="h-10 px-4"
                          onClick={() => openDecision(item, "reject")}
                        >
                          <XIcon data-icon="inline-start" />
                          Tolak
                        </Button>
                        <Button
                          type="button"
                          className="h-10 px-4"
                          onClick={() => openDecision(item, "approve")}
                        >
                          <CheckIcon data-icon="inline-start" />
                          Setujui
                        </Button>
                      </div>
                    )}
                </div>
              )
            })
          )}
        </CardContent>
      </Card>

      {/* Approve / Reject Confirmation Dialog */}
      <Dialog
        open={Boolean(decisionTarget)}
        onOpenChange={(open) => {
          if (!open && !submitting) setDecisionTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {decisionTarget?.mode === "approve"
                ? "Setujui Pengajuan Workflow?"
                : "Tolak Pengajuan Workflow?"}
            </DialogTitle>
            <DialogDescription>
              {String(
                decisionTarget?.item.metadata?.product_name ||
                  decisionTarget?.item.deskripsi ||
                  ""
              )}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(event) => void submitDecision(event)}
            className="flex flex-col gap-4"
          >
            <FieldGroup>
              <Field data-invalid={isRejectInvalid ? true : undefined}>
                <FieldLabel htmlFor="wf-decision-note">
                  {decisionTarget?.mode === "approve"
                    ? "Catatan approval (opsional)"
                    : "Alasan penolakan"}
                </FieldLabel>
                <Textarea
                  id="wf-decision-note"
                  rows={3}
                  value={decisionNote}
                  onChange={(event) => setDecisionNote(event.target.value)}
                  onBlur={() => setNoteTouched(true)}
                  aria-invalid={isRejectInvalid ? true : undefined}
                  placeholder={
                    decisionTarget?.mode === "approve"
                      ? "Tambahkan catatan jika perlu..."
                      : "Jelaskan alasan penolakan pengajuan ini..."
                  }
                  required={decisionTarget?.mode === "reject"}
                />
                {isRejectInvalid && (
                  <FieldDescription className="text-destructive">
                    Alasan penolakan wajib diisi.
                  </FieldDescription>
                )}
              </Field>
            </FieldGroup>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-10"
                disabled={submitting}
                onClick={() => setDecisionTarget(null)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant={
                  decisionTarget?.mode === "reject" ? "destructive" : "default"
                }
                className="h-10 px-5"
                disabled={
                  submitting ||
                  (decisionTarget?.mode === "reject" && !decisionNote.trim())
                }
              >
                {decisionTarget?.mode === "approve" ? (
                  <>
                    <CheckIcon data-icon="inline-start" />
                    {submitting ? "Memproses..." : "Ya, Setujui"}
                  </>
                ) : (
                  <>
                    <XIcon data-icon="inline-start" />
                    {submitting ? "Menolak..." : "Ya, Tolak Pengajuan"}
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  )
}
