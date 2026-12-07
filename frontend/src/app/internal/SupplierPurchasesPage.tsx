/* eslint-disable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */
import { useEffect, useMemo, useState, type FormEvent } from "react"
import { Link } from "react-router"
import {
  AlertTriangleIcon,
  BanIcon,
  CheckCircle2Icon,
  ClockIcon,
  PackageCheckIcon,
  PackagePlusIcon,
  PhoneIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  ShieldCheckIcon,
  Trash2Icon,
  TruckIcon,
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
  cancelSupplierPurchase,
  createSupplierPurchase,
  getMasterProducts,
  getSupplierPurchases,
  getSuppliers,
  receiveSupplierPurchase,
  type MasterProduct,
  type SupplierPurchase,
  type SupplierRow,
} from "../../../lib/api"
import {
  formatStatusLabel,
  getPurchaseStatusBadgeClass,
} from "../../../lib/formatters"
import { useAuth } from "../../auth/AuthContext"

type StatusFilter =
  | "all"
  | "dipesan"
  | "diterima_sebagian"
  | "diterima"
  | "dibatalkan"

type DraftPoItem = {
  product_id: string
  nama_barang: string
  qty_pesan: number
  harga_beli_satuan: number
}

type ReceiveDraftRow = {
  item_id: string
  product_name: string
  qty_pesan: number
  already_received: number
  remaining: number
  qty_terima: number
  qty_rusak: number
  qty_retur: number
}

const currency = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
})

function todayIso(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, "0")
  const d = String(now.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

export default function SupplierPurchasesPage() {
  const { session, can } = useAuth()
  const canCreate = can("tps.purchases.create")
  const canReceive = can("tps.purchases.receive")
  const canConsultEs = can("es.consult")

  const [purchases, setPurchases] = useState<SupplierPurchase[]>([])
  const [suppliers, setSuppliers] = useState<SupplierRow[]>([])
  const [products, setProducts] = useState<MasterProduct[]>([])
  const [loading, setLoading] = useState(true)

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
  const [supplierFilter, setSupplierFilter] = useState("all")
  const [search, setSearch] = useState("")

  // Create PO Sheet state
  const [createOpen, setCreateOpen] = useState(false)
  const [selectedSupplierId, setSelectedSupplierId] = useState("")
  const [estDate, setEstDate] = useState("")
  const [poNote, setPoNote] = useState("")
  const [pickerProductId, setPickerProductId] = useState("")
  const [pickerQty, setPickerQty] = useState("5")
  const [pickerPrice, setPickerPrice] = useState("")
  const [draftItems, setDraftItems] = useState<DraftPoItem[]>([])
  const [creating, setCreating] = useState(false)

  // Receive Sheet state
  const [receiveTarget, setReceiveTarget] = useState<SupplierPurchase | null>(
    null
  )
  const [receiveDate, setReceiveDate] = useState(todayIso())
  const [receiveNote, setReceiveNote] = useState("")
  const [receiveRows, setReceiveRows] = useState<ReceiveDraftRow[]>([])
  const [receiving, setReceiving] = useState(false)

  // Cancel Dialog state
  const [cancelTarget, setCancelTarget] = useState<SupplierPurchase | null>(
    null
  )
  const [cancelNote, setCancelNote] = useState("")
  const [canceling, setCanceling] = useState(false)

  async function load() {
    if (!session) return
    setLoading(true)
    try {
      const [poRows, supplierRows, productRows] = await Promise.all([
        getSupplierPurchases(session.access_token),
        can("tps.suppliers.view")
          ? getSuppliers(session.access_token).catch(() => [])
          : Promise.resolve([]),
        canCreate && can("tps.products.view")
          ? getMasterProducts(session.access_token).catch(() => [])
          : Promise.resolve([]),
      ])
      setPurchases(poRows)
      setSuppliers(supplierRows.filter((s) => s.is_active))
      setProducts(productRows)
      if (!selectedSupplierId && supplierRows.length > 0) {
        setSelectedSupplierId(supplierRows[0].supplier_id)
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Data PO supplier gagal dimuat."
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [session])

  const counts = useMemo(() => {
    let dipesan = 0
    let sebagian = 0
    let diterima = 0
    let dibatalkan = 0
    for (const po of purchases) {
      if (po.status === "dipesan") dipesan += 1
      else if (po.status === "diterima_sebagian") sebagian += 1
      else if (po.status === "diterima") diterima += 1
      else if (po.status === "dibatalkan") dibatalkan += 1
    }
    return {
      total: purchases.length,
      dipesan,
      sebagian,
      diterima,
      dibatalkan,
    }
  }, [purchases])

  const visiblePurchases = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return purchases.filter((po) => {
      if (statusFilter !== "all" && po.status !== statusFilter) return false
      if (supplierFilter !== "all" && po.supplier_id !== supplierFilter) {
        return false
      }
      if (!keyword) return true
      const itemsText = po.items
        .map((i) => i.product?.nama_barang ?? "")
        .join(" ")
      const haystack = `${po.no_po} ${po.supplier?.nama ?? ""} ${
        po.catatan ?? ""
      } ${itemsText}`.toLowerCase()
      return haystack.includes(keyword)
    })
  }, [purchases, statusFilter, supplierFilter, search])

  const selectedSupplierLabel = useMemo(() => {
    const found = suppliers.find((s) => s.supplier_id === selectedSupplierId)
    return found ? found.nama : "Pilih supplier..."
  }, [suppliers, selectedSupplierId])

  const filterSupplierLabel = useMemo(() => {
    if (supplierFilter === "all") return "Semua supplier"
    const found = suppliers.find((s) => s.supplier_id === supplierFilter)
    return found ? found.nama : "Semua supplier"
  }, [suppliers, supplierFilter])

  const pickerProduct = useMemo(
    () => products.find((p) => p.product_id === pickerProductId),
    [products, pickerProductId]
  )

  const draftTotalNominal = useMemo(
    () =>
      draftItems.reduce(
        (sum, item) => sum + item.qty_pesan * item.harga_beli_satuan,
        0
      ),
    [draftItems]
  )

  function handleSelectPickerProduct(productId: string) {
    setPickerProductId(productId)
    const found = products.find((p) => p.product_id === productId)
    if (found) {
      const estBuy = Math.round(Number(found.harga || 0) * 0.65)
      setPickerPrice(String(estBuy > 0 ? estBuy : 0))
    }
  }

  function handleAddDraftItem() {
    if (!pickerProduct) {
      toast.error("Pilih produk terlebih dahulu.")
      return
    }
    const qty = Math.floor(Number(pickerQty))
    const price = Number(pickerPrice)
    if (!Number.isFinite(qty) || qty < 1) {
      toast.error("Jumlah pesan minimal 1.")
      return
    }
    if (!Number.isFinite(price) || price < 0) {
      toast.error("Harga beli tidak valid.")
      return
    }
    setDraftItems((prev) => {
      const exists = prev.find((i) => i.product_id === pickerProduct.product_id)
      if (exists) {
        return prev.map((i) =>
          i.product_id === pickerProduct.product_id
            ? { ...i, qty_pesan: i.qty_pesan + qty, harga_beli_satuan: price }
            : i
        )
      }
      return [
        ...prev,
        {
          product_id: pickerProduct.product_id,
          nama_barang: pickerProduct.nama_barang,
          qty_pesan: qty,
          harga_beli_satuan: price,
        },
      ]
    })
    setPickerProductId("")
    setPickerQty("5")
    setPickerPrice("")
  }

  async function handleCreateSubmit(event: FormEvent) {
    event.preventDefault()
    if (!session || !canCreate) return
    if (!selectedSupplierId || draftItems.length === 0) {
      toast.error("Pilih supplier dan tambahkan minimal 1 produk.")
      return
    }
    setCreating(true)
    try {
      await createSupplierPurchase(session.access_token, {
        supplier_id: selectedSupplierId,
        tanggal_pesan: todayIso(),
        tanggal_estimasi_terima: estDate || undefined,
        catatan: poNote.trim() || undefined,
        items: draftItems.map((i) => ({
          product_id: i.product_id,
          qty_pesan: i.qty_pesan,
          harga_beli_satuan: i.harga_beli_satuan,
        })),
      })
      toast.success("PO Supplier berhasil dibuat dan dikirim ke antrean gudang.")
      setCreateOpen(false)
      setDraftItems([])
      setPoNote("")
      setEstDate("")
      await load()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal membuat PO supplier."
      )
    } finally {
      setCreating(false)
    }
  }

  function openReceiveSheet(po: SupplierPurchase) {
    setReceiveTarget(po)
    setReceiveDate(todayIso())
    setReceiveNote("")
    setReceiveRows(
      po.items.map((item) => {
        const remaining = Math.max(0, item.qty_pesan - item.qty_terima)
        return {
          item_id: item.item_id,
          product_name: item.product?.nama_barang || "Produk",
          qty_pesan: item.qty_pesan,
          already_received: item.qty_terima,
          remaining,
          qty_terima: remaining,
          qty_rusak: 0,
          qty_retur: 0,
        }
      })
    )
  }

  function updateReceiveRow(
    itemId: string,
    field: "qty_terima" | "qty_rusak" | "qty_retur",
    rawValue: string
  ) {
    const num = Math.max(0, Math.floor(Number(rawValue || 0)))
    setReceiveRows((prev) =>
      prev.map((row) =>
        row.item_id === itemId ? { ...row, [field]: num } : row
      )
    )
  }

  function fillAllRemaining() {
    setReceiveRows((prev) =>
      prev.map((row) => ({
        ...row,
        qty_terima: row.remaining,
        qty_rusak: 0,
        qty_retur: 0,
      }))
    )
  }

  const receiveSummary = useMemo(() => {
    let totalTerima = 0
    let totalGood = 0
    let hasError = false
    for (const row of receiveRows) {
      if (row.qty_terima > row.remaining) hasError = true
      if (row.qty_rusak + row.qty_retur > row.qty_terima) hasError = true
      totalTerima += row.qty_terima
      totalGood += Math.max(0, row.qty_terima - row.qty_rusak - row.qty_retur)
    }
    return { totalTerima, totalGood, hasError }
  }, [receiveRows])

  async function handleReceiveSubmit(event: FormEvent) {
    event.preventDefault()
    if (!session || !receiveTarget || !canReceive) return
    if (receiveSummary.hasError || receiveSummary.totalTerima === 0) {
      toast.error("Periksa kembali jumlah terima, rusak, dan retur per produk.")
      return
    }
    setReceiving(true)
    try {
      await receiveSupplierPurchase(
        session.access_token,
        receiveTarget.purchase_id,
        {
          tanggal_terima: receiveDate || todayIso(),
          catatan: receiveNote.trim() || undefined,
          items: receiveRows
            .filter((r) => r.remaining > 0)
            .map((r) => ({
              item_id: r.item_id,
              qty_terima: r.qty_terima,
              qty_rusak: r.qty_rusak,
              qty_retur: r.qty_retur,
            })),
        }
      )
      toast.success(
        `Penerimaan dicatat (+${receiveSummary.totalGood} unit layak masuk ke stok gudang).`
      )
      setReceiveTarget(null)
      await load()
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Gagal menyimpan penerimaan PO."
      )
    } finally {
      setReceiving(false)
    }
  }

  async function handleCancelSubmit(event: FormEvent) {
    event.preventDefault()
    if (!session || !cancelTarget) return
    setCanceling(true)
    try {
      await cancelSupplierPurchase(
        session.access_token,
        cancelTarget.purchase_id,
        cancelNote.trim() || undefined
      )
      toast.success(`PO ${cancelTarget.no_po} dibatalkan.`)
      setCancelTarget(null)
      setCancelNote("")
      await load()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal membatalkan PO."
      )
    } finally {
      setCanceling(false)
    }
  }

  return (
    <main className="grid gap-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">PO Supplier</h1>
          <p className="text-sm text-muted-foreground">
            Kelola Purchase Order ke supplier dan catat penerimaan barang masuk
            ke gudang pusat.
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
            <Button onClick={() => setCreateOpen(true)}>
              <PlusIcon data-icon="inline-start" />
              Buat PO Supplier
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
              <PackagePlusIcon className="size-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Total PO</p>
              <p className="text-2xl font-semibold tabular-nums">
                {counts.total}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card
          className={cn(
            "cursor-pointer transition-colors hover:border-sky-500/40",
            statusFilter === "dipesan" &&
              "border-sky-500/60 ring-1 ring-sky-500/20"
          )}
          onClick={() => setStatusFilter("dipesan")}
        >
          <CardContent className="flex items-center gap-3 p-5">
            <div className="rounded-lg bg-sky-500/15 p-2.5 text-sky-700 dark:text-sky-400">
              <ClockIcon className="size-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Menunggu Datang</p>
              <p className="text-2xl font-semibold text-sky-700 tabular-nums dark:text-sky-400">
                {counts.dipesan}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card
          className={cn(
            "cursor-pointer transition-colors hover:border-amber-500/40",
            statusFilter === "diterima_sebagian" &&
              "border-amber-500/60 ring-1 ring-amber-500/20"
          )}
          onClick={() => setStatusFilter("diterima_sebagian")}
        >
          <CardContent className="flex items-center gap-3 p-5">
            <div className="rounded-lg bg-amber-500/15 p-2.5 text-amber-700 dark:text-amber-400">
              <TruckIcon className="size-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Diterima Sebagian</p>
              <p className="text-2xl font-semibold text-amber-700 tabular-nums dark:text-amber-400">
                {counts.sebagian}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card
          className={cn(
            "cursor-pointer transition-colors hover:border-emerald-500/40",
            statusFilter === "diterima" &&
              "border-emerald-500/60 ring-1 ring-emerald-500/20"
          )}
          onClick={() => setStatusFilter("diterima")}
        >
          <CardContent className="flex items-center gap-3 p-5">
            <div className="rounded-lg bg-emerald-500/15 p-2.5 text-emerald-700 dark:text-emerald-400">
              <CheckCircle2Icon className="size-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Selesai Diterima</p>
              <p className="text-2xl font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                {counts.diterima}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* PO Queue Card */}
      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CardTitle>Daftar Purchase Order</CardTitle>
              <Badge variant="secondary" className="tabular-nums">
                {visiblePurchases.length}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <InputGroup className="w-full sm:w-64">
                <InputGroupAddon>
                  <SearchIcon className="size-4 text-muted-foreground" />
                </InputGroupAddon>
                <InputGroupInput
                  placeholder="Cari No. PO, supplier, produk..."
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

              {suppliers.length > 0 && (
                <Select
                  value={supplierFilter}
                  onValueChange={(value) => setSupplierFilter(value ?? "all")}
                >
                  <SelectTrigger className="w-48">
                    <SelectValue>{filterSupplierLabel}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="all">Semua supplier</SelectItem>
                      {suppliers.map((sup) => (
                        <SelectItem
                          key={sup.supplier_id}
                          value={sup.supplier_id}
                        >
                          {sup.nama}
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
            <ToggleGroupItem value="dipesan">
              Dipesan ({counts.dipesan})
            </ToggleGroupItem>
            <ToggleGroupItem value="diterima_sebagian">
              Sebagian ({counts.sebagian})
            </ToggleGroupItem>
            <ToggleGroupItem value="diterima">
              Diterima ({counts.diterima})
            </ToggleGroupItem>
            <ToggleGroupItem value="dibatalkan">
              Dibatalkan ({counts.dibatalkan})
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
          ) : visiblePurchases.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <PackagePlusIcon />
                </EmptyMedia>
                <EmptyTitle>Belum ada PO Supplier</EmptyTitle>
                <EmptyDescription>
                  Purchase Order dari supplier akan muncul di sini untuk dicatat
                  penerimaannya oleh Staf Gudang.
                </EmptyDescription>
              </EmptyHeader>
              {(search || statusFilter !== "all" || supplierFilter !== "all") && (
                <EmptyContent>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearch("")
                      setStatusFilter("all")
                      setSupplierFilter("all")
                    }}
                  >
                    Reset Filter
                  </Button>
                </EmptyContent>
              )}
            </Empty>
          ) : (
            <div className="grid gap-4">
              {visiblePurchases.map((po) => {
                const canReceiveThis =
                  canReceive &&
                  (po.status === "dipesan" || po.status === "diterima_sebagian")
                const canCancelThis = canCreate && po.status === "dipesan"
                const hasIssue =
                  po.total_qty_rusak > 0 ||
                  po.total_qty_retur > 0 ||
                  po.is_delayed

                return (
                  <div
                    key={po.purchase_id}
                    className="grid gap-3 rounded-xl border bg-card p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold">
                          {po.no_po}
                        </span>
                        <Badge variant="secondary">
                          {po.supplier?.nama || "Supplier"}
                        </Badge>
                        {po.supplier?.kontak && (
                          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                            <PhoneIcon className="size-3" />
                            {po.supplier.kontak}
                          </span>
                        )}
                        {po.is_delayed && (
                          <Badge
                            variant="outline"
                            className="border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                          >
                            <AlertTriangleIcon className="mr-1 size-3" />
                            Terlambat
                          </Badge>
                        )}
                      </div>

                      <Badge
                        variant="outline"
                        className={getPurchaseStatusBadgeClass(po.status)}
                      >
                        {formatStatusLabel(po.status)}
                      </Badge>
                    </div>

                    {po.catatan && (
                      <p className="text-sm text-muted-foreground">
                        {po.catatan}
                      </p>
                    )}

                    {po.items.length > 0 && (
                      <div className="divide-y rounded-lg border bg-muted/25">
                        {po.items.map((item) => (
                          <div
                            key={item.item_id}
                            className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-sm"
                          >
                            <div className="min-w-0 flex-1">
                              <span className="font-medium">
                                {item.product?.nama_barang || "Produk"}
                              </span>
                              <span className="ml-2 text-xs text-muted-foreground tabular-nums">
                                ({currency.format(Number(item.harga_beli_satuan || 0))}/unit)
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
                              <span>
                                Diterima:{" "}
                                <strong className="text-foreground">
                                  {item.qty_terima}
                                </strong>
                                /{item.qty_pesan}
                              </span>
                              {item.qty_rusak > 0 && (
                                <span className="text-destructive">
                                  Rusak: {item.qty_rusak}
                                </span>
                              )}
                              {item.qty_retur > 0 && (
                                <span className="text-amber-700 dark:text-amber-400">
                                  Retur: {item.qty_retur}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
                        <span>Pesan: {po.tanggal_pesan}</span>
                        {po.tanggal_estimasi_terima && (
                          <span>Estimasi: {po.tanggal_estimasi_terima}</span>
                        )}
                        {po.tanggal_terima && (
                          <span>Diterima: {po.tanggal_terima}</span>
                        )}
                        <span className="font-medium text-foreground tabular-nums">
                          Total: {currency.format(po.total_nominal)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {canConsultEs && (
                          <Button
                            size="sm"
                            variant={hasIssue ? "secondary" : "outline"}
                            render={
                              <Link
                                to={`/internal/es/WAREHOUSE_QC_INBOUND?ref=${po.purchase_id}`}
                              />
                            }
                          >
                            <ShieldCheckIcon data-icon="inline-start" />
                            Cek QC di ES
                          </Button>
                        )}
                        {canCancelThis && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setCancelTarget(po)
                              setCancelNote("")
                            }}
                          >
                            <BanIcon data-icon="inline-start" />
                            Batalkan
                          </Button>
                        )}
                        {canReceiveThis && (
                          <Button
                            size="sm"
                            onClick={() => openReceiveSheet(po)}
                          >
                            <PackageCheckIcon data-icon="inline-start" />
                            Terima Barang
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Right Sheet: Buat PO Supplier */}
      <Sheet open={createOpen} onOpenChange={setCreateOpen}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-lg"
        >
          <SheetHeader className="border-b px-6 py-4">
            <SheetTitle>Buat PO Supplier</SheetTitle>
            <SheetDescription>
              Terbitkan Purchase Order baru ke supplier untuk ditindaklanjuti
              oleh Staf Gudang saat barang datang.
            </SheetDescription>
          </SheetHeader>

          <form
            onSubmit={handleCreateSubmit}
            className="flex min-h-0 flex-1 flex-col"
          >
            <ScrollArea className="min-h-0 flex-1">
              <div className="px-6 py-5">
                <FieldGroup>
                  <Field>
                    <FieldLabel>Supplier</FieldLabel>
                    <Select
                      value={selectedSupplierId}
                      onValueChange={(value) =>
                        setSelectedSupplierId(value ?? "")
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Pilih supplier...">
                          {selectedSupplierLabel}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {suppliers.map((sup) => (
                            <SelectItem
                              key={sup.supplier_id}
                              value={sup.supplier_id}
                            >
                              {sup.nama}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field>
                    <FieldLabel>Estimasi Tanggal Tiba</FieldLabel>
                    <Input
                      type="date"
                      min={todayIso()}
                      value={estDate}
                      onChange={(event) => setEstDate(event.target.value)}
                    />
                    <FieldDescription>
                      Digunakan untuk memantau ketepatan pengiriman di ES & DSS.
                    </FieldDescription>
                  </Field>

                  <Field>
                    <FieldLabel>Tambah Produk ke PO</FieldLabel>
                    <div className="grid gap-2">
                      <Select
                        value={pickerProductId}
                        onValueChange={(value) =>
                          handleSelectPickerProduct(value ?? "")
                        }
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Pilih produk...">
                            {pickerProduct
                              ? `${pickerProduct.nama_barang} (stok: ${pickerProduct.stok})`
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
                                {product.nama_barang} — stok {product.stok}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                      <div className="flex flex-wrap gap-2">
                        <Input
                          type="number"
                          min={1}
                          className="w-24"
                          placeholder="Qty"
                          value={pickerQty}
                          onChange={(event) => setPickerQty(event.target.value)}
                        />
                        <Input
                          type="number"
                          min={0}
                          className="min-w-0 flex-1"
                          placeholder="Harga beli satuan (Rp)"
                          value={pickerPrice}
                          onChange={(event) =>
                            setPickerPrice(event.target.value)
                          }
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
                    </div>
                  </Field>

                  <div className="grid gap-2">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">
                        Daftar SKU PO ({draftItems.length})
                      </span>
                      <span className="font-medium text-foreground tabular-nums">
                        Estimasi Total: {currency.format(draftTotalNominal)}
                      </span>
                    </div>
                    {draftItems.length === 0 ? (
                      <div className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
                        Belum ada produk ditambahkan ke PO.
                      </div>
                    ) : (
                      <div className="divide-y rounded-lg border">
                        {draftItems.map((item) => (
                          <div
                            key={item.product_id}
                            className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate font-medium">
                                {item.nama_barang}
                              </div>
                              <div className="text-xs text-muted-foreground tabular-nums">
                                {item.qty_pesan} ×{" "}
                                {currency.format(item.harga_beli_satuan)}
                              </div>
                            </div>
                            <Button
                              type="button"
                              size="icon-xs"
                              variant="ghost"
                              aria-label="Hapus item"
                              onClick={() =>
                                setDraftItems((prev) =>
                                  prev.filter(
                                    (i) => i.product_id !== item.product_id
                                  )
                                )
                              }
                            >
                              <Trash2Icon className="size-3.5 text-destructive" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <Field>
                    <FieldLabel>Catatan PO (opsional)</FieldLabel>
                    <Textarea
                      className="min-h-20"
                      value={poNote}
                      onChange={(event) => setPoNote(event.target.value)}
                      placeholder="Contoh: Kirim dengan kemasan tersegel & kartu garansi resmi."
                    />
                  </Field>
                </FieldGroup>
              </div>
            </ScrollArea>

            <SheetFooter className="flex-row justify-end gap-2 border-t px-6 py-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={
                  creating || !selectedSupplierId || draftItems.length === 0
                }
              >
                {creating ? "Menyimpan..." : "Terbitkan PO"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Right Sheet: Terima Barang PO */}
      <Sheet
        open={Boolean(receiveTarget)}
        onOpenChange={(open) => {
          if (!open) setReceiveTarget(null)
        }}
      >
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-xl"
        >
          <SheetHeader className="border-b px-6 py-4">
            <SheetTitle>
              Terima Barang — {receiveTarget?.no_po}
            </SheetTitle>
            <SheetDescription>
              Catat unit fisik yang diterima dari{" "}
              {receiveTarget?.supplier?.nama || "supplier"}
              {receiveTarget?.supplier?.kontak
                ? ` (${receiveTarget.supplier.kontak})`
                : ""}
              . Unit layak akan otomatis menambah stok gudang.
            </SheetDescription>
          </SheetHeader>

          <form
            onSubmit={handleReceiveSubmit}
            className="flex min-h-0 flex-1 flex-col"
          >
            <ScrollArea className="min-h-0 flex-1">
              <div className="grid gap-5 px-6 py-5">
                <Alert className="border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200">
                  <PackageCheckIcon className="size-4" />
                  <AlertTitle>Update Stok Otomatis (`Pembelian Masuk`)</AlertTitle>
                  <AlertDescription className="text-current/80">
                    Unit layak (<code>Diterima - Rusak - Retur</code>) ={" "}
                    <strong className="tabular-nums">
                      +{receiveSummary.totalGood} unit
                    </strong>{" "}
                    akan langsung ditambahkan ke stok gudang.
                  </AlertDescription>
                </Alert>

                <div className="flex flex-wrap items-end justify-between gap-3">
                  <Field className="w-full sm:w-52">
                    <FieldLabel>Tanggal Terima</FieldLabel>
                    <Input
                      type="date"
                      value={receiveDate}
                      onChange={(event) => setReceiveDate(event.target.value)}
                      required
                    />
                  </Field>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={fillAllRemaining}
                  >
                    Isi Penuh Sisa
                  </Button>
                </div>

                <div className="grid gap-3">
                  {receiveRows.map((row) => {
                    const rowInvalid =
                      row.qty_terima > row.remaining ||
                      row.qty_rusak + row.qty_retur > row.qty_terima
                    const rowGood = Math.max(
                      0,
                      row.qty_terima - row.qty_rusak - row.qty_retur
                    )
                    return (
                      <div
                        key={row.item_id}
                        className={cn(
                          "grid gap-3 rounded-xl border p-3.5",
                          rowInvalid && "border-destructive/60 bg-destructive/5"
                        )}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium">
                            {row.product_name}
                          </span>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            Sisa belum diterima: {row.remaining} /{" "}
                            {row.qty_pesan}
                          </span>
                        </div>

                        {row.remaining === 0 ? (
                          <p className="text-xs text-emerald-700 dark:text-emerald-400">
                            Seluruh pesanan untuk produk ini sudah diterima.
                          </p>
                        ) : (
                          <>
                            <div className="grid grid-cols-3 gap-2">
                              <div>
                                <label className="mb-1 block text-xs text-muted-foreground">
                                  Diterima
                                </label>
                                <Input
                                  type="number"
                                  min={0}
                                  max={row.remaining}
                                  value={row.qty_terima}
                                  onChange={(event) =>
                                    updateReceiveRow(
                                      row.item_id,
                                      "qty_terima",
                                      event.target.value
                                    )
                                  }
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-xs text-muted-foreground">
                                  Rusak
                                </label>
                                <Input
                                  type="number"
                                  min={0}
                                  max={row.qty_terima}
                                  value={row.qty_rusak}
                                  onChange={(event) =>
                                    updateReceiveRow(
                                      row.item_id,
                                      "qty_rusak",
                                      event.target.value
                                    )
                                  }
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-xs text-muted-foreground">
                                  Retur
                                </label>
                                <Input
                                  type="number"
                                  min={0}
                                  max={row.qty_terima}
                                  value={row.qty_retur}
                                  onChange={(event) =>
                                    updateReceiveRow(
                                      row.item_id,
                                      "qty_retur",
                                      event.target.value
                                    )
                                  }
                                />
                              </div>
                            </div>
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-muted-foreground">
                                Layak masuk stok:{" "}
                                <strong className="text-foreground tabular-nums">
                                  +{rowGood} unit
                                </strong>
                              </span>
                              {rowInvalid && (
                                <span className="font-medium text-destructive">
                                  Jumlah tidak valid
                                </span>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    )
                  })}
                </div>

                <Field>
                  <FieldLabel>Catatan Penerimaan (opsional)</FieldLabel>
                  <Textarea
                    className="min-h-20"
                    value={receiveNote}
                    onChange={(event) => setReceiveNote(event.target.value)}
                    placeholder="Contoh: Dus tersegel baik, 1 unit bezel tergores dipisahkan untuk retur."
                  />
                </Field>
              </div>
            </ScrollArea>

            <SheetFooter className="flex-row justify-end gap-2 border-t px-6 py-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setReceiveTarget(null)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={
                  receiving ||
                  receiveSummary.hasError ||
                  receiveSummary.totalTerima === 0
                }
              >
                {receiving ? "Menyimpan..." : "Simpan Penerimaan"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Cancel PO Dialog */}
      <Dialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Batalkan PO {cancelTarget?.no_po}?</DialogTitle>
            <DialogDescription>
              PO yang dibatalkan tidak dapat menerima pengiriman barang lagi.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCancelSubmit} className="grid gap-4">
            <Field>
              <FieldLabel>Alasan Pembatalan (opsional)</FieldLabel>
              <Textarea
                className="min-h-20"
                value={cancelNote}
                onChange={(event) => setCancelNote(event.target.value)}
                placeholder="Contoh: Supplier kehabisan stok, dialihkan ke supplier lain."
              />
            </Field>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCancelTarget(null)}
              >
                Tutup
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={canceling}
              >
                {canceling ? "Membatalkan..." : "Ya, Batalkan PO"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  )
}
