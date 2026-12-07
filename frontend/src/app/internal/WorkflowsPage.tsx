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
import { Field, FieldLabel } from "@/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "cn"
import { formatStatusLabel, getStatusBadgeClass } from "../../../lib/formatters"
import {
  approveWorkflow,
  getWorkflows,
  rejectWorkflow,
  type StockWorkflow,
} from "../../../lib/api"
import { useAuth } from "../../auth/AuthContext"

const REQUEST_TYPE_LABELS: Record<string, string> = {
  stock_adjustment: "Penyesuaian Stok",
  stock_damaged: "Barang Rusak",
  stock_return_in: "Retur Masuk",
  stock_return_out: "Retur Keluar",
}

const REQUEST_TYPE_BADGE_CLASSES: Record<string, string> = {
  stock_adjustment:
    "border-amber-500/35 bg-amber-500/15 text-amber-800 dark:text-amber-300",
  stock_damaged:
    "border-rose-500/35 bg-rose-500/15 text-rose-800 dark:text-rose-300",
  stock_return_in:
    "border-violet-500/35 bg-violet-500/15 text-violet-800 dark:text-violet-300",
  stock_return_out:
    "border-amber-500/35 bg-amber-500/15 text-amber-800 dark:text-amber-300",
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

  const [decisionTarget, setDecisionTarget] = useState<{
    item: StockWorkflow
    mode: "approve" | "reject"
  } | null>(null)
  const [decisionNote, setDecisionNote] = useState("")
  const [submitting, setSubmitting] = useState(false)

  const load = useCallback(async () => {
    if (!session?.access_token) return
    setLoading(true)
    try {
      const wfRows = await getWorkflows(session.access_token)
      setItems(wfRows)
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

  const counts = useMemo(() => {
    let pending = 0
    let completed = 0
    let rejected = 0
    for (const item of items) {
      if (item.current_status === "pending") pending += 1
      else if (
        item.current_status === "approved" ||
        item.current_status === "executed"
      ) {
        completed += 1
      } else if (
        item.current_status === "rejected" ||
        item.current_status === "failed"
      ) {
        rejected += 1
      }
    }
    return { total: items.length, pending, completed, rejected }
  }, [items])

  const filteredItems = useMemo(() => {
    const keyword = search.trim().toLowerCase()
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
      if (!keyword) return true
      const metadata = (item.metadata ?? {}) as Record<string, unknown>
      const haystack = `${item.title ?? ""} ${item.deskripsi ?? ""} ${
        metadata.product_name ?? ""
      } ${REQUEST_TYPE_LABELS[item.tipe_request] ?? item.tipe_request}`.toLowerCase()
      return haystack.includes(keyword)
    })
  }, [items, statusFilter, search])

  function openDecision(item: StockWorkflow, mode: "approve" | "reject") {
    setDecisionTarget({ item, mode })
    setDecisionNote("")
  }

  async function handleDecisionSubmit(event: FormEvent) {
    event.preventDefault()
    if (!session?.access_token || !decisionTarget) return
    const { item, mode } = decisionTarget
    if (mode === "reject" && !decisionNote.trim()) {
      toast.error("Alasan penolakan wajib diisi.")
      return
    }
    setSubmitting(true)
    try {
      if (mode === "approve") {
        await approveWorkflow(
          session.access_token,
          item.request_id,
          decisionNote.trim() || undefined
        )
        toast.success("Pengajuan mutasi stok disetujui dan dieksekusi.")
      } else {
        await rejectWorkflow(
          session.access_token,
          item.request_id,
          decisionNote.trim()
        )
        toast.success("Pengajuan mutasi stok ditolak.")
      }
      setDecisionTarget(null)
      setDecisionNote("")
      await load()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Aksi workflow gagal diproses."
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="grid gap-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Workflow Approval
          </h1>
          <p className="text-sm text-muted-foreground">
            Persetujuan penyesuaian stok, barang rusak, retur masuk, dan retur
            keluar dari gudang.
          </p>
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCwIcon
            data-icon="inline-start"
            className={cn(loading && "animate-spin")}
          />
          Refresh
        </Button>
      </div>

      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CardTitle>Daftar Request Approval</CardTitle>
              <Badge variant="secondary" className="tabular-nums">
                {filteredItems.length}
              </Badge>
            </div>
            <InputGroup className="w-full sm:w-72">
              <InputGroupAddon>
                <SearchIcon className="size-4 text-muted-foreground" />
              </InputGroupAddon>
              <InputGroupInput
                placeholder="Cari produk, tipe mutasi, atau alasan..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              {search && (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="icon-xs"
                    aria-label="Hapus pencarian"
                    onClick={() => setSearch("")}
                  >
                    <XIcon />
                  </InputGroupButton>
                </InputGroupAddon>
              )}
            </InputGroup>
          </div>

          <ToggleGroup
            value={[statusFilter]}
            onValueChange={(values) => {
              const next = values[0] as
                | "all"
                | "pending"
                | "completed"
                | "rejected"
                | undefined
              if (next) setStatusFilter(next)
            }}
            variant="outline"
            className="flex-wrap justify-start"
          >
            <ToggleGroupItem value="all">Semua ({counts.total})</ToggleGroupItem>
            <ToggleGroupItem value="pending">
              Menunggu ({counts.pending})
            </ToggleGroupItem>
            <ToggleGroupItem value="completed">
              Disetujui / Selesai ({counts.completed})
            </ToggleGroupItem>
            <ToggleGroupItem value="rejected">
              Ditolak / Gagal ({counts.rejected})
            </ToggleGroupItem>
          </ToggleGroup>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="grid gap-3">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-24 w-full rounded-xl" />
              ))}
            </div>
          ) : filteredItems.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <GitPullRequestIcon />
                </EmptyMedia>
                <EmptyTitle>Belum ada request approval</EmptyTitle>
                <EmptyDescription>
                  Pengajuan penyesuaian stok, barang rusak, dan retur dari
                  gudang akan muncul di sini.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="grid gap-4">
              {filteredItems.map((item) => {
                const metadata = (item.metadata ?? {}) as Record<
                  string,
                  unknown
                >
                const productName = metadata.product_name
                  ? String(metadata.product_name)
                  : item.title || "Mutasi Stok"
                const qtyChange =
                  metadata.qty_change !== undefined
                    ? Number(metadata.qty_change)
                    : null
                const oldStock =
                  metadata.stok_sebelum !== undefined
                    ? Number(metadata.stok_sebelum)
                    : null
                const expectedStock =
                  metadata.stok_diharapkan !== undefined
                    ? Number(metadata.stok_diharapkan)
                    : null
                const requiredApprovers = Array.isArray(
                  metadata.required_approver_roles
                )
                  ? (metadata.required_approver_roles as string[])
                  : []
                const isEscalatedExecutive =
                  metadata.approval_mode === "escalated_to_executive"
                const isAutoApproved = Boolean(metadata.auto_approved)
                const roleAllowedToApprove =
                  requiredApprovers.length === 0 ||
                  profile?.role === "admin" ||
                  requiredApprovers.includes(profile?.role ?? "")
                const canDecideThis =
                  canApprove &&
                  roleAllowedToApprove &&
                  item.current_status === "pending" &&
                  item.requested_by !== profile?.entity_id

                return (
                  <div
                    key={item.request_id}
                    className="grid gap-3 rounded-xl border bg-card p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant="outline"
                          className={
                            REQUEST_TYPE_BADGE_CLASSES[item.tipe_request] ??
                            "border-border bg-muted text-muted-foreground"
                          }
                        >
                          {REQUEST_TYPE_LABELS[item.tipe_request] ??
                            item.tipe_request}
                        </Badge>
                        <h3 className="font-semibold">{productName}</h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {isEscalatedExecutive && (
                          <Badge
                            variant="outline"
                            className="border-violet-500/35 bg-violet-500/15 text-violet-800 dark:text-violet-300"
                          >
                            Eskalasi Executive/Admin
                          </Badge>
                        )}
                        {isAutoApproved && (
                          <Badge
                            variant="outline"
                            className="border-emerald-500/35 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                          >
                            Otomatis Disetujui
                          </Badge>
                        )}
                        <Badge
                          variant="outline"
                          className={getStatusBadgeClass(item.current_status)}
                        >
                          {formatStatusLabel(item.current_status)}
                        </Badge>
                      </div>
                    </div>

                    {item.deskripsi && (
                      <p className="text-sm text-muted-foreground">
                        {item.deskripsi}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
                      {qtyChange !== null && (
                        <span className="tabular-nums">
                          Perubahan:{" "}
                          <span
                            className={cn(
                              "font-semibold",
                              qtyChange < 0
                                ? "text-destructive"
                                : "text-emerald-600 dark:text-emerald-400"
                            )}
                          >
                            {qtyChange > 0 ? `+${qtyChange}` : qtyChange} unit
                          </span>
                        </span>
                      )}
                      {oldStock !== null && expectedStock !== null && (
                        <span className="tabular-nums">
                          Stok: {oldStock} → {expectedStock} unit
                        </span>
                      )}
                      <span>
                        Dibuat:{" "}
                        {new Date(item.created_at).toLocaleString("id-ID")}
                      </span>
                    </div>

                    {item.approval?.catatan && (
                      <div className="rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">
                          Catatan Approver:
                        </span>{" "}
                        {item.approval.catatan}
                      </div>
                    )}

                    {canDecideThis && (
                      <div className="flex flex-wrap justify-end gap-2 pt-1">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openDecision(item, "reject")}
                        >
                          <XIcon data-icon="inline-start" />
                          Tolak
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => openDecision(item, "approve")}
                        >
                          <CheckIcon data-icon="inline-start" />
                          Setujui & Eksekusi
                        </Button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(decisionTarget)}
        onOpenChange={(open) => {
          if (!open) setDecisionTarget(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {decisionTarget?.mode === "approve"
                ? "Setujui & Eksekusi Mutasi Stok"
                : "Tolak Pengajuan Mutasi Stok"}
            </DialogTitle>
            <DialogDescription>
              {decisionTarget?.mode === "approve"
                ? "Stok produk di gudang pusat akan langsung diperbarui sesuai jumlah pengajuan."
                : "Berikan alasan penolakan yang jelas untuk staf gudang."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleDecisionSubmit} className="grid gap-4">
            <Field>
              <FieldLabel>
                {decisionTarget?.mode === "reject"
                  ? "Alasan Penolakan (wajib)"
                  : "Catatan Persetujuan (opsional)"}
              </FieldLabel>
              <Textarea
                className="min-h-24"
                value={decisionNote}
                onChange={(event) => setDecisionNote(event.target.value)}
                placeholder={
                  decisionTarget?.mode === "reject"
                    ? "Contoh: Mohon verifikasi ulang hasil hitung rak."
                    : "Contoh: Disetujui sesuai berita acara stock opname."
                }
                required={decisionTarget?.mode === "reject"}
              />
            </Field>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDecisionTarget(null)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant={
                  decisionTarget?.mode === "reject" ? "destructive" : "default"
                }
                disabled={
                  submitting ||
                  (decisionTarget?.mode === "reject" && !decisionNote.trim())
                }
              >
                {submitting
                  ? "Memproses..."
                  : decisionTarget?.mode === "approve"
                  ? "Ya, Setujui"
                  : "Ya, Tolak"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  )
}
