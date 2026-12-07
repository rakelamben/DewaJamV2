/* eslint-disable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */
import { useEffect, useMemo, useState, type FormEvent } from "react"
import {
  CheckCircle2Icon,
  ClockIcon,
  PackageCheckIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  SendIcon,
  StoreIcon,
  Trash2Icon,
  TruckIcon,
  XCircleIcon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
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
  EmptyContent,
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
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "cn"
import {
  approveBranchReplenishment,
  createBranchReplenishment,
  fulfillBranchReplenishment,
  getBranchReplenishments,
  getMasterProducts,
  getMasterStores,
  rejectBranchReplenishment,
  type MasterProduct,
  type MasterStore,
  type StockWorkflow,
} from "../../../lib/api"
import {
  formatStatusLabel,
  getStatusBadgeClass,
} from "../../../lib/formatters"
import { useAuth } from "../../auth/AuthContext"

type StatusFilter = "all" | "pending" | "approved" | "fulfilled" | "rejected"

type DraftItem = {
  product_id: string
  nama_barang: string
  qty: number
}

type ParsedReplenishmentItem = {
  product_id?: string
  product_name: string
  qty: number
}

const REASON_PRESETS = [
  "Unit display etalase terjual habis",
  "Restok rutin mingguan cabang",
  "Persiapan promo akhir pekan",
] as const

function parseItems(metadata: Record<string, unknown>): ParsedReplenishmentItem[] {
  const rawItems = metadata.items
  if (Array.isArray(rawItems) && rawItems.length > 0) {
    return rawItems.map((entry) => {
      const item = entry as Record<string, unknown>
      return {
        product_id: item.product_id ? String(item.product_id) : undefined,
        product_name: String(item.product_name || "Produk"),
        qty: Math.abs(Number(item.qty || item.qty_change || 1)),
      }
    })
  }
  const singleName = metadata.product_name
  if (singleName) {
    return [
      {
        product_id: metadata.product_id ? String(metadata.product_id) : undefined,
        product_name: String(singleName),
        qty: Math.abs(Number(metadata.qty_change || 1)),
      },
    ]
  }
  return []
}

export default function BranchReplenishmentPage() {
  const { session, profile, can } = useAuth()
  const canCreate = can("tps.replenishment.create")
  const canApprove = can("oas.workflows.approve")
  const canFulfill = can("tps.replenishment.fulfill")
  const isAuthorityAutoApprove = ["manager", "executive", "admin"].includes(
    profile?.role ?? ""
  )

  const [requests, setRequests] = useState<StockWorkflow[]>([])
  const [products, setProducts] = useState<MasterProduct[]>([])
  const [stores, setStores] = useState<MasterStore[]>([])
  const [loading, setLoading] = useState(true)

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
  const [storeFilter, setStoreFilter] = useState("all")
  const [search, setSearch] = useState("")

  // Bulk request sheet state
  const [sheetOpen, setSheetOpen] = useState(false)
  const [selectedStoreId, setSelectedStoreId] = useState("")
  const [pickerProductId, setPickerProductId] = useState("")
  const [pickerQty, setPickerQty] = useState("2")
  const [draftItems, setDraftItems] = useState<DraftItem[]>([])
  const [reason, setReason] = useState("")
  const [creating, setCreating] = useState(false)

  // Approve / Reject / Fulfill dialog state
  const [decisionTarget, setDecisionTarget] = useState<{
    item: StockWorkflow
    mode: "approve" | "reject" | "fulfill"
  } | null>(null)
  const [decisionNote, setDecisionNote] = useState("")
  const [submitting, setSubmitting] = useState(false)

  async function load() {
    if (!session) return
    setLoading(true)
    try {
      const [rows, storeRows, productRows] = await Promise.all([
        getBranchReplenishments(session.access_token),
        can("tps.stores.view")
          ? getMasterStores(session.access_token).catch(() => [])
          : Promise.resolve([]),
        canCreate && can("tps.products.view")
          ? getMasterProducts(session.access_token).catch(() => [])
          : Promise.resolve([]),
      ])
      setRequests(rows)
      setStores(storeRows)
      setProducts(productRows)
      if (!selectedStoreId && storeRows.length > 0) {
        setSelectedStoreId(storeRows[0].store_id)
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Data suplai cabang gagal dimuat."
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [session])

  const counts = useMemo(() => {
    let pending = 0
    let approved = 0
    let fulfilled = 0
    let rejected = 0
    for (const row of requests) {
      if (row.current_status === "pending") pending += 1
      else if (row.current_status === "approved") approved += 1
      else if (row.current_status === "fulfilled") fulfilled += 1
      else if (row.current_status === "rejected" || row.current_status === "failed") {
        rejected += 1
      }
    }
    return {
      total: requests.length,
      pending,
      approved,
      fulfilled,
      rejected,
    }
  }, [requests])

  const visibleRequests = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return requests.filter((row) => {
      if (statusFilter === "pending" && row.current_status !== "pending") {
        return false
      }
      if (statusFilter === "approved" && row.current_status !== "approved") {
        return false
      }
      if (statusFilter === "fulfilled" && row.current_status !== "fulfilled") {
        return false
      }
      if (
        statusFilter === "rejected" &&
        row.current_status !== "rejected" &&
        row.current_status !== "failed"
      ) {
        return false
      }
      const metadata = (row.metadata ?? {}) as Record<string, unknown>
      if (
        storeFilter !== "all" &&
        String(metadata.store_id ?? "") !== storeFilter
      ) {
        return false
      }
      if (!keyword) return true
      const itemsText = parseItems(metadata)
        .map((i) => i.product_name)
        .join(" ")
      const haystack = `${row.title ?? ""} ${row.deskripsi ?? ""} ${
        metadata.store_name ?? ""
      } ${itemsText} ${metadata.fulfillment_note ?? ""}`.toLowerCase()
      return haystack.includes(keyword)
    })
  }, [requests, statusFilter, storeFilter, search])

  const selectedStoreLabel = useMemo(() => {
    const found = stores.find((s) => s.store_id === selectedStoreId)
    return found ? found.name : "Pilih cabang tujuan..."
  }, [stores, selectedStoreId])

  const filterStoreLabel = useMemo(() => {
    if (storeFilter === "all") return "Semua cabang"
    const found = stores.find((s) => s.store_id === storeFilter)
    return found ? found.name : "Semua cabang"
  }, [stores, storeFilter])

  const pickerProduct = useMemo(
    () => products.find((p) => p.product_id === pickerProductId),
    [products, pickerProductId]
  )

  const totalDraftUnits = useMemo(
    () => draftItems.reduce((sum, item) => sum + item.qty, 0),
    [draftItems]
  )

  function handleAddDraftItem() {
    if (!pickerProduct) {
      toast.error("Pilih produk terlebih dahulu.")
      return
    }
    const qty = Number(pickerQty)
    if (!Number.isFinite(qty) || qty < 1) {
      toast.error("Jumlah unit minimal 1.")
      return
    }
    setDraftItems((prev) => {
      const existing = prev.find((i) => i.product_id === pickerProduct.product_id)
      if (existing) {
        return prev.map((i) =>
          i.product_id === pickerProduct.product_id
            ? { ...i, qty: i.qty + Math.floor(qty) }
            : i
        )
      }
      return [
        ...prev,
        {
          product_id: pickerProduct.product_id,
          nama_barang: pickerProduct.nama_barang,
          qty: Math.floor(qty),
        },
      ]
    })
    setPickerProductId("")
    setPickerQty("2")
  }

  function updateDraftQty(productId: string, qty: number) {
    if (!Number.isFinite(qty) || qty < 1) return
    setDraftItems((prev) =>
      prev.map((item) =>
        item.product_id === productId
          ? { ...item, qty: Math.floor(qty) }
          : item
      )
    )
  }

  function removeDraftItem(productId: string) {
    setDraftItems((prev) => prev.filter((item) => item.product_id !== productId))
  }

  async function handleCreateSubmit(event: FormEvent) {
    event.preventDefault()
    if (!session || !canCreate) return
    if (!selectedStoreId) {
      toast.error("Pilih cabang tujuan.")
      return
    }
    if (draftItems.length === 0) {
      toast.error("Tambahkan minimal 1 produk ke daftar permintaan.")
      return
    }
    if (!reason.trim()) {
      toast.error("Catatan / alasan permintaan wajib diisi.")
      return
    }
    setCreating(true)
    try {
      await createBranchReplenishment(session.access_token, {
        store_id: selectedStoreId,
        alasan: reason.trim(),
        items: draftItems.map((i) => ({ product_id: i.product_id, qty: i.qty })),
      })
      toast.success(
        isAuthorityAutoApprove
          ? "Permintaan suplai cabang otomatis disetujui dan siap dikirim gudang."
          : "Permintaan suplai cabang dikirim dan menunggu persetujuan Manager."
      )
      setSheetOpen(false)
      setDraftItems([])
      setReason("")
      await load()
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Gagal mengajukan suplai cabang."
      )
    } finally {
      setCreating(false)
    }
  }

  function openDecision(
    item: StockWorkflow,
    mode: "approve" | "reject" | "fulfill"
  ) {
    setDecisionTarget({ item, mode })
    setDecisionNote("")
  }

  async function handleDecisionSubmit(event: FormEvent) {
    event.preventDefault()
    if (!session || !decisionTarget) return
    const { item, mode } = decisionTarget
    if (mode === "reject" && !decisionNote.trim()) {
      toast.error("Alasan penolakan wajib diisi.")
      return
    }
    setSubmitting(true)
    try {
      if (mode === "approve") {
        await approveBranchReplenishment(
          session.access_token,
          item.request_id,
          decisionNote.trim() || undefined
        )
        toast.success(
          "Permintaan disetujui. Staf Gudang kini dapat memproses pengiriman."
        )
      } else if (mode === "reject") {
        await rejectBranchReplenishment(
          session.access_token,
          item.request_id,
          decisionNote.trim()
        )
        toast.success("Permintaan suplai cabang ditolak.")
      } else {
        await fulfillBranchReplenishment(
          session.access_token,
          item.request_id,
          decisionNote.trim() || undefined
        )
        toast.success("Suplai cabang ditandai sudah dikirim.")
      }
      setDecisionTarget(null)
      setDecisionNote("")
      await load()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Aksi gagal diproses."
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
            Suplai Cabang
          </h1>
          <p className="text-sm text-muted-foreground">
            Permintaan isi ulang etalase cabang, persetujuan Manager, dan
            pengiriman dari Gudang Pusat.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={() => void load()}
            disabled={loading}
          >
            <RefreshCwIcon
              data-icon="inline-start"
              className={cn(loading && "animate-spin")}
            />
            Refresh
          </Button>
          {canCreate && (
            <Button onClick={() => setSheetOpen(true)}>
              <PlusIcon data-icon="inline-start" />
              Ajukan Isi Ulang Cabang
            </Button>
          )}
        </div>
      </div>

      {/* 4 Interactive KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card
          className={cn(
            "cursor-pointer transition-colors hover:border-primary/40",
            statusFilter === "all" && "border-primary/50 ring-1 ring-primary/20"
          )}
          onClick={() => setStatusFilter("all")}
        >
          <CardContent className="flex items-center gap-3 p-5">
            <div className="rounded-lg bg-primary/10 p-2.5 text-primary">
              <TruckIcon className="size-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Total Permintaan</p>
              <p className="text-2xl font-semibold tabular-nums">
                {counts.total}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card
          className={cn(
            "cursor-pointer transition-colors hover:border-amber-500/40",
            statusFilter === "pending" &&
              "border-amber-500/60 ring-1 ring-amber-500/20"
          )}
          onClick={() => setStatusFilter("pending")}
        >
          <CardContent className="flex items-center gap-3 p-5">
            <div className="rounded-lg bg-amber-500/15 p-2.5 text-amber-700 dark:text-amber-400">
              <ClockIcon className="size-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Menunggu Manager</p>
              <p className="text-2xl font-semibold text-amber-700 tabular-nums dark:text-amber-400">
                {counts.pending}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card
          className={cn(
            "cursor-pointer transition-colors hover:border-sky-500/40",
            statusFilter === "approved" &&
              "border-sky-500/60 ring-1 ring-sky-500/20"
          )}
          onClick={() => setStatusFilter("approved")}
        >
          <CardContent className="flex items-center gap-3 p-5">
            <div className="rounded-lg bg-sky-500/15 p-2.5 text-sky-700 dark:text-sky-400">
              <PackageCheckIcon className="size-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">
                Siap Dikirim Gudang
              </p>
              <p className="text-2xl font-semibold text-sky-700 tabular-nums dark:text-sky-400">
                {counts.approved}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card
          className={cn(
            "cursor-pointer transition-colors hover:border-emerald-500/40",
            statusFilter === "fulfilled" &&
              "border-emerald-500/60 ring-1 ring-emerald-500/20"
          )}
          onClick={() => setStatusFilter("fulfilled")}
        >
          <CardContent className="flex items-center gap-3 p-5">
            <div className="rounded-lg bg-emerald-500/15 p-2.5 text-emerald-700 dark:text-emerald-400">
              <CheckCircle2Icon className="size-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Sudah Dikirim</p>
              <p className="text-2xl font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                {counts.fulfilled}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Queue Card */}
      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CardTitle>Daftar Permintaan Suplai Cabang</CardTitle>
              <Badge variant="secondary" className="tabular-nums">
                {visibleRequests.length}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <InputGroup className="w-full sm:w-64">
                <InputGroupAddon>
                  <SearchIcon className="size-4 text-muted-foreground" />
                </InputGroupAddon>
                <InputGroupInput
                  placeholder="Cari cabang, produk, alasan..."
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

              {stores.length > 0 && (
                <Select
                  value={storeFilter}
                  onValueChange={(value) => setStoreFilter(value ?? "all")}
                >
                  <SelectTrigger className="w-48">
                    <SelectValue>{filterStoreLabel}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="all">Semua cabang</SelectItem>
                      {stores.map((store) => (
                        <SelectItem key={store.store_id} value={store.store_id}>
                          {store.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>

          <ToggleGroup
            value={[statusFilter]}
            onValueChange={(values) => {
              const next = values[0] as StatusFilter | undefined
              if (next) setStatusFilter(next)
            }}
            variant="outline"
            className="flex-wrap justify-start"
          >
            <ToggleGroupItem value="all">Semua ({counts.total})</ToggleGroupItem>
            <ToggleGroupItem value="pending">
              Menunggu Manager ({counts.pending})
            </ToggleGroupItem>
            <ToggleGroupItem value="approved">
              Siap Dikirim ({counts.approved})
            </ToggleGroupItem>
            <ToggleGroupItem value="fulfilled">
              Dikirim ({counts.fulfilled})
            </ToggleGroupItem>
            <ToggleGroupItem value="rejected">
              Ditolak ({counts.rejected})
            </ToggleGroupItem>
          </ToggleGroup>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="grid gap-3">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-28 w-full rounded-xl" />
              ))}
            </div>
          ) : visibleRequests.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <TruckIcon />
                </EmptyMedia>
                <EmptyTitle>Belum ada permintaan suplai cabang</EmptyTitle>
                <EmptyDescription>
                  Permintaan isi ulang etalase cabang dari kasir akan tampil di
                  sini untuk disetujui Manager dan dikirim oleh Gudang Pusat.
                </EmptyDescription>
              </EmptyHeader>
              {(search || statusFilter !== "all" || storeFilter !== "all") && (
                <EmptyContent>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearch("")
                      setStatusFilter("all")
                      setStoreFilter("all")
                    }}
                  >
                    Reset Filter
                  </Button>
                </EmptyContent>
              )}
            </Empty>
          ) : (
            <div className="grid gap-4">
              {visibleRequests.map((item) => {
                const metadata = (item.metadata ?? {}) as Record<
                  string,
                  unknown
                >
                const storeName = metadata.store_name
                  ? String(metadata.store_name)
                  : "Cabang"
                const parsedItems = parseItems(metadata)
                const totalUnits = parsedItems.reduce(
                  (sum, entry) => sum + entry.qty,
                  0
                )
                const fulfillmentNote = metadata.fulfillment_note
                  ? String(metadata.fulfillment_note)
                  : null
                const canDecideThis =
                  canApprove &&
                  item.current_status === "pending" &&
                  item.requested_by !== profile?.entity_id
                const canFulfillThis =
                  canFulfill && item.current_status === "approved"

                return (
                  <div
                    key={item.request_id}
                    className="grid gap-3 rounded-xl border bg-card p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant="outline"
                          className="border-sky-500/35 bg-sky-500/15 text-sky-800 dark:text-sky-300"
                        >
                          <StoreIcon className="mr-1 size-3" />
                          {storeName}
                        </Badge>
                        <h3 className="font-semibold">
                          {item.title ||
                            (parsedItems.length > 1
                              ? `${parsedItems[0]?.product_name} (+${
                                  parsedItems.length - 1
                                } SKU)`
                              : parsedItems[0]?.product_name ||
                                "Permintaan Isi Ulang Cabang")}
                        </h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {Boolean(metadata.auto_approved) && (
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
                          {item.current_status === "approved"
                            ? "Disetujui — Siap Dikirim"
                            : formatStatusLabel(item.current_status)}
                        </Badge>
                      </div>
                    </div>

                    {item.deskripsi && (
                      <p className="text-sm text-muted-foreground">
                        {item.deskripsi}
                      </p>
                    )}

                    {parsedItems.length > 0 && (
                      <div className="divide-y rounded-lg border bg-muted/25">
                        {parsedItems.map((entry, idx) => (
                          <div
                            key={`${item.request_id}-${entry.product_id ?? idx}`}
                            className="flex items-center justify-between gap-4 px-3.5 py-2 text-sm"
                          >
                            <span className="font-medium">
                              {entry.product_name}
                            </span>
                            <span className="shrink-0 text-muted-foreground tabular-nums">
                              × {entry.qty} unit
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {item.approval?.catatan && (
                      <div className="rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">
                          Catatan Manager:
                        </span>{" "}
                        {item.approval.catatan}
                      </div>
                    )}

                    {fulfillmentNote && (
                      <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-900 dark:text-emerald-200">
                        <span className="font-medium">Catatan Pengiriman:</span>{" "}
                        {fulfillmentNote}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
                        <span className="tabular-nums">
                          Total diminta: {totalUnits} unit
                        </span>
                        <span className="tabular-nums">
                          Jumlah model: {parsedItems.length} SKU
                        </span>
                        <span>
                          Dibuat:{" "}
                          {new Date(item.created_at).toLocaleString("id-ID")}
                        </span>
                      </div>

                      {(canDecideThis || canFulfillThis) && (
                        <div className="flex flex-wrap items-center gap-2">
                          {canDecideThis && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openDecision(item, "reject")}
                              >
                                <XCircleIcon data-icon="inline-start" />
                                Tolak
                              </Button>
                              <Button
                                size="sm"
                                onClick={() => openDecision(item, "approve")}
                              >
                                <CheckCircle2Icon data-icon="inline-start" />
                                Setujui
                              </Button>
                            </>
                          )}
                          {canFulfillThis && (
                            <Button
                              size="sm"
                              onClick={() => openDecision(item, "fulfill")}
                            >
                              <TruckIcon data-icon="inline-start" />
                              Tandai Dikirim
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Right Sheet: Ajukan Isi Ulang Cabang (Bulk SKU) */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-lg"
        >
          <SheetHeader className="border-b px-6 py-4">
            <SheetTitle>Ajukan Isi Ulang Cabang</SheetTitle>
            <SheetDescription>
              Tambahkan satu atau beberapa produk untuk dikirim dari Gudang
              Pusat setelah disetujui Manager.
            </SheetDescription>
          </SheetHeader>

          <form
            id="branch-replenishment-form"
            onSubmit={handleCreateSubmit}
            className="flex min-h-0 flex-1 flex-col"
          >
            <ScrollArea className="min-h-0 flex-1">
              <div className="px-6 py-5">
                <FieldGroup>
                  {isAuthorityAutoApprove && (
                    <Alert className="border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200">
                      <CheckCircle2Icon className="size-4" />
                      <AlertTitle>Otomatis Disetujui (Skip Otorisasi)</AlertTitle>
                      <AlertDescription className="text-current/80">
                        Berdasarkan kewenangan peran Anda, permintaan suplai cabang
                        langsung berstatus disetujui dan masuk antrean pengiriman
                        Staf Gudang.
                      </AlertDescription>
                    </Alert>
                  )}
                  <Field>
                    <FieldLabel>Cabang Tujuan</FieldLabel>
                    <Select
                      value={selectedStoreId}
                      onValueChange={(value) => setSelectedStoreId(value ?? "")}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Pilih cabang tujuan...">
                          {selectedStoreLabel}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {stores.map((store) => (
                            <SelectItem
                              key={store.store_id}
                              value={store.store_id}
                            >
                              {store.name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field>
                    <FieldLabel>Tambah Produk (Bulk SKU)</FieldLabel>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <div className="min-w-0 flex-1">
                        <Select
                          value={pickerProductId}
                          onValueChange={(value) =>
                            setPickerProductId(value ?? "")
                          }
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Pilih produk...">
                              {pickerProduct
                                ? `${pickerProduct.nama_barang} (stok pusat: ${pickerProduct.stok})`
                                : "Pilih produk..."}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              {products.map((product) => (
                                <SelectItem
                                  key={product.product_id}
                                  value={product.product_id}
                                >
                                  {product.nama_barang} — stok pusat{" "}
                                  {product.stok}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </div>
                      <Input
                        type="number"
                        min={1}
                        className="w-full sm:w-20"
                        value={pickerQty}
                        onChange={(event) => setPickerQty(event.target.value)}
                        aria-label="Jumlah unit"
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={handleAddDraftItem}
                      >
                        <PlusIcon data-icon="inline-start" />
                        Tambah
                      </Button>
                    </div>
                    <FieldDescription>
                      Anda dapat menambahkan beberapa model jam sekaligus dalam
                      satu tiket permintaan.
                    </FieldDescription>
                  </Field>

                  {/* Draft SKU List */}
                  <div className="grid gap-2">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">
                        Daftar SKU Diminta ({draftItems.length})
                      </span>
                      <span className="tabular-nums">
                        Total: {totalDraftUnits} unit
                      </span>
                    </div>
                    {draftItems.length === 0 ? (
                      <div className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
                        Belum ada produk ditambahkan. Pilih produk di atas lalu
                        klik Tambah.
                      </div>
                    ) : (
                      <div className="divide-y rounded-lg border">
                        {draftItems.map((item) => (
                          <div
                            key={item.product_id}
                            className="flex items-center justify-between gap-2 px-3 py-2"
                          >
                            <span className="min-w-0 flex-1 truncate text-sm font-medium">
                              {item.nama_barang}
                            </span>
                            <Input
                              type="number"
                              min={1}
                              value={item.qty}
                              onChange={(event) =>
                                updateDraftQty(
                                  item.product_id,
                                  Number(event.target.value)
                                )
                              }
                              className="h-8 w-16 text-right tabular-nums"
                            />
                            <Button
                              type="button"
                              size="icon-xs"
                              variant="ghost"
                              aria-label="Hapus item"
                              onClick={() => removeDraftItem(item.product_id)}
                            >
                              <Trash2Icon className="size-3.5 text-destructive" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <Field>
                    <FieldLabel>Catatan / Alasan Permintaan</FieldLabel>
                    <div className="flex flex-wrap gap-1.5">
                      {REASON_PRESETS.map((preset) => (
                        <Button
                          key={preset}
                          type="button"
                          size="xs"
                          variant={reason === preset ? "secondary" : "outline"}
                          onClick={() => setReason(preset)}
                        >
                          {preset}
                        </Button>
                      ))}
                    </div>
                    <Textarea
                      className="min-h-24"
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      placeholder="Contoh: Unit display etalase terjual habis, butuh pengiriman besok pagi..."
                      required
                    />
                  </Field>
                </FieldGroup>
              </div>
            </ScrollArea>

            <SheetFooter className="flex-row justify-end gap-2 border-t px-6 py-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setSheetOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={
                  creating ||
                  !selectedStoreId ||
                  draftItems.length === 0 ||
                  !reason.trim()
                }
              >
                <SendIcon data-icon="inline-start" />
                {creating ? "Mengirim..." : "Kirim Permintaan"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Approve / Reject / Fulfill Dialog */}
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
                ? "Setujui Permintaan Suplai Cabang"
                : decisionTarget?.mode === "reject"
                ? "Tolak Permintaan Suplai Cabang"
                : "Konfirmasi Pengiriman ke Cabang"}
            </DialogTitle>
            <DialogDescription>
              {decisionTarget?.mode === "approve"
                ? "Setelah disetujui, tiket akan diteruskan ke Staf Gudang untuk proses pengiriman barang."
                : decisionTarget?.mode === "reject"
                ? "Tuliskan alasan penolakan agar cabang mengetahui tindak lanjutnya."
                : "Tandai barang sudah disiapkan dan dikirim dari Gudang Pusat ke cabang tujuan."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleDecisionSubmit} className="grid gap-4">
            <Field>
              <FieldLabel>
                {decisionTarget?.mode === "reject"
                  ? "Alasan Penolakan (wajib)"
                  : decisionTarget?.mode === "fulfill"
                  ? "Catatan Pengiriman / Resi (opsional)"
                  : "Catatan Persetujuan (opsional)"}
              </FieldLabel>
              <Textarea
                className="min-h-24"
                value={decisionNote}
                onChange={(event) => setDecisionNote(event.target.value)}
                placeholder={
                  decisionTarget?.mode === "fulfill"
                    ? "Contoh: Dikirim via kurir internal pukul 14.00, paket tersegel."
                    : decisionTarget?.mode === "reject"
                    ? "Contoh: Stok pusat menipis, kirim minggu depan."
                    : "Contoh: Disetujui, prioritaskan pengiriman hari ini."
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
                  : decisionTarget?.mode === "reject"
                  ? "Ya, Tolak"
                  : "Ya, Tandai Dikirim"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  )
}
