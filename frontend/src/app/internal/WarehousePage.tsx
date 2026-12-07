/* eslint-disable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */
import { useEffect, useMemo, useState, type FormEvent } from "react"
import { Link, useNavigate } from "react-router"
import {
  AlertTriangleIcon,
  ArrowUpDownIcon,
  BoxesIcon,
  CheckCircle2Icon,
  ClockIcon,
  GitPullRequestIcon,
  HistoryIcon,
  PackageIcon,
  PackageXIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  ShieldAlertIcon,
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
  createStockWorkflow,
  createWarehouseMovement,
  getWarehouseMovements,
  getWarehouseStock,
  type WarehouseMovement,
  type WarehouseStock,
} from "../../../lib/api"
import {
  formatMovementTypeLabel,
  getMovementTypeBadgeClass,
  getStatusBadgeClass,
} from "../../../lib/formatters"
import { useAuth } from "../../auth/AuthContext"

const MANUAL_MOVEMENT_TYPES = [
  "purchase_in",
  "adjustment",
  "damaged",
  "return_in",
  "return_out",
] as const

const ALL_MOVEMENT_TYPES = [
  "purchase_in",
  "sale_out",
  "return_in",
  "return_out",
  "adjustment",
  "damaged",
] as const

const APPROVAL_REQUIRED_TYPES = new Set([
  "adjustment",
  "damaged",
  "return_in",
  "return_out",
])

const REASON_PRESETS: Record<string, readonly string[]> = {
  purchase_in: ["Restok dari supplier", "Barang datang sesuai PO"],
  adjustment: ["Hasil stock opname", "Koreksi selisih hitung rak"],
  damaged: ["Unit rusak / kaca pecah", "Cacat fisik saat pengecekan"],
  return_in: ["Retur dari pelanggan", "Pembatalan pengiriman"],
  return_out: ["Retur ke supplier", "Klaim garansi pabrik"],
}

const STOCK_FILTER_LABELS: Record<string, string> = {
  all: "Semua status stok",
  empty: "Stok habis (0)",
  low: "Stok menipis (≤ ROP)",
}

const currency = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
})

const emptyForm = {
  product_id: "",
  tipe_mutasi: "purchase_in",
  qty_change: "",
  alasan: "",
}

export default function WarehousePage() {
  const navigate = useNavigate()
  const { session, profile, can } = useAuth()
  const isTopAuthority = ["executive", "admin"].includes(profile?.role ?? "")
  const isManagerRole = profile?.role === "manager"
  const canCreate = can("tps.warehouse.create")
  const canConsultEs = can("es.consult")
  const canViewWorkflow = can("oas.workflows.view")
  const canViewReplenishment = can("tps.replenishment.view")

  const [activeTab, setActiveTab] = useState<"stock" | "movements">("stock")
  const [stock, setStock] = useState<WarehouseStock[]>([])
  const [movements, setMovements] = useState<WarehouseMovement[]>([])

  const [search, setSearch] = useState("")
  const [categoryFilter, setCategoryFilter] = useState("all")
  const [stockFilter, setStockFilter] = useState("all")

  const [movementSearch, setMovementSearch] = useState("")
  const [movementTypeFilter, setMovementTypeFilter] = useState("all")
  const [movementProductId, setMovementProductId] = useState<string | null>(null)

  const [sheetOpen, setSheetOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  async function load() {
    if (!session) return
    setLoading(true)
    try {
      const [stockRows, movementRows] = await Promise.all([
        getWarehouseStock(session.access_token),
        getWarehouseMovements(
          session.access_token,
          movementTypeFilter !== "all"
            ? { tipe_mutasi: movementTypeFilter }
            : undefined
        ),
      ])
      setStock(stockRows)
      setMovements(movementRows)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Data warehouse gagal dimuat."
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [session, movementTypeFilter])

  const categories = useMemo(() => {
    const set = new Set<string>()
    for (const item of stock) {
      if (item.kategori?.trim()) set.add(item.kategori.trim())
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "id"))
  }, [stock])

  const getLowThreshold = (item: WarehouseStock) =>
    Math.max(
      Number(item.reorder_point ?? 0),
      Number(item.minimum_stok ?? 0),
      5
    )

  const emptyCount = useMemo(
    () => stock.filter((item) => item.stok === 0).length,
    [stock]
  )
  const lowCount = useMemo(
    () =>
      stock.filter(
        (item) => item.stok > 0 && item.stok <= getLowThreshold(item)
      ).length,
    [stock]
  )
  const totalUnits = useMemo(
    () => stock.reduce((sum, item) => sum + Number(item.stok || 0), 0),
    [stock]
  )

  const visibleStock = useMemo(
    () =>
      stock.filter((product) => {
        const keyword = search.trim().toLowerCase()
        const matchesSearch =
          !keyword ||
          `${product.nama_barang} ${product.brand ?? ""} ${product.kategori ?? ""}`
            .toLowerCase()
            .includes(keyword)
        const matchesCategory =
          categoryFilter === "all" ||
          (product.kategori ?? "").trim() === categoryFilter
        const matchesStock =
          stockFilter === "all" ||
          (stockFilter === "empty" && product.stok === 0) ||
          (stockFilter === "low" &&
            product.stok > 0 &&
            product.stok <= getLowThreshold(product))
        return matchesSearch && matchesCategory && matchesStock
      }),
    [stock, search, categoryFilter, stockFilter]
  )

  const visibleMovements = useMemo(() => {
    const keyword = movementSearch.trim().toLowerCase()
    return movements.filter((movement) => {
      if (movementProductId && movement.product_id !== movementProductId) {
        return false
      }
      if (!keyword) return true
      const productName = movement.product?.nama_barang ?? ""
      const reason = movement.alasan ?? ""
      return `${productName} ${reason}`.toLowerCase().includes(keyword)
    })
  }, [movements, movementSearch, movementProductId])

  const filteredProductName = useMemo(() => {
    if (!movementProductId) return null
    return (
      stock.find((p) => p.product_id === movementProductId)?.nama_barang ??
      movements.find((m) => m.product_id === movementProductId)?.product
        ?.nama_barang ??
      "Produk terpilih"
    )
  }, [movementProductId, stock, movements])

  const selectedProduct = useMemo(
    () => stock.find((product) => product.product_id === form.product_id),
    [stock, form.product_id]
  )

  const requiresApproval = APPROVAL_REQUIRED_TYPES.has(form.tipe_mutasi)
  const parsedQty = Number(form.qty_change)
  const hasValidQty =
    form.qty_change.trim() !== "" &&
    !Number.isNaN(parsedQty) &&
    parsedQty !== 0 &&
    (form.tipe_mutasi === "adjustment" || parsedQty > 0)

  const previewStock =
    selectedProduct && form.qty_change.trim() !== "" && !Number.isNaN(parsedQty)
      ? selectedProduct.stok +
        (form.tipe_mutasi === "adjustment"
          ? parsedQty
          : ["purchase_in", "return_in"].includes(form.tipe_mutasi)
          ? Math.abs(parsedQty)
          : -Math.abs(parsedQty))
      : null

  const isNegativePreview = previewStock !== null && previewStock < 0

  function openMutationSheet(productId?: string) {
    setForm({
      ...emptyForm,
      product_id: productId ?? "",
    })
    setSheetOpen(true)
  }

  function openProductHistory(productId: string) {
    setMovementProductId(productId)
    setActiveTab("movements")
  }

  function handleKpiClick(filter: "all" | "empty" | "low") {
    setStockFilter(filter)
    setActiveTab("stock")
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!session || !canCreate) return
    if (!form.product_id || !form.alasan.trim() || !hasValidQty) {
      toast.error("Lengkapi produk, quantity valid, dan alasan mutasi.")
      return
    }
    if (isNegativePreview) {
      toast.error("Stok akhir tidak boleh kurang dari 0.")
      return
    }

    setSaving(true)
    try {
      const payload = {
        product_id: form.product_id,
        tipe_mutasi: form.tipe_mutasi,
        qty_change: parsedQty,
        alasan: form.alasan.trim(),
      }
      if (requiresApproval) {
        await createStockWorkflow(session.access_token, payload)
      } else {
        await createWarehouseMovement(session.access_token, payload)
      }
      setSheetOpen(false)
      setForm(emptyForm)
      await load()
      if (requiresApproval) {
        toast.success(
          isTopAuthority
            ? "Mutasi stok otomatis disetujui dan stok langsung diperbarui."
            : isManagerRole
              ? "Pengajuan mutasi dikirim dan dieskalasi ke Executive / Admin."
              : "Pengajuan approval mutasi berhasil dikirim.",
          {
            action: canViewWorkflow
              ? {
                  label: "Lihat Workflow",
                  onClick: () => navigate("/internal/oas/workflows"),
                }
              : undefined,
          }
        )
      } else {
        toast.success("Mutasi stok berhasil dicatat dan stok diperbarui.")
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Mutasi stok gagal disimpan."
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="grid gap-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Warehouse</h1>
          <p className="text-sm text-muted-foreground">
            Pantau ketersediaan stok pusat dan catat mutasi barang.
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
          {canViewReplenishment && (
            <Button
              variant="outline"
              render={<Link to="/internal/tps/replenishment" />}
            >
              <TruckIcon data-icon="inline-start" />
              Suplai Cabang
            </Button>
          )}
          {canViewWorkflow && (
            <Button
              variant="outline"
              render={<Link to="/internal/oas/workflows" />}
            >
              <GitPullRequestIcon data-icon="inline-start" />
              Workflow Approval
            </Button>
          )}
          {canCreate && (
            <Button onClick={() => openMutationSheet()}>
              <PlusIcon data-icon="inline-start" />
              Buat Mutasi
            </Button>
          )}
        </div>
      </div>

      {/* 4 Interactive KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card
          className={cn(
            "cursor-pointer transition-colors hover:border-primary/40",
            activeTab === "stock" &&
              stockFilter === "all" &&
              "border-primary/50 ring-1 ring-primary/20"
          )}
          onClick={() => handleKpiClick("all")}
        >
          <CardContent className="flex items-center gap-3 p-5">
            <div className="rounded-lg bg-primary/10 p-2.5 text-primary">
              <PackageIcon className="size-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Total Produk</p>
              <p className="text-2xl font-semibold tabular-nums">
                {stock.length}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card
          className={cn(
            "cursor-pointer transition-colors hover:border-destructive/40",
            activeTab === "stock" &&
              stockFilter === "empty" &&
              "border-destructive/60 ring-1 ring-destructive/20"
          )}
          onClick={() => handleKpiClick("empty")}
        >
          <CardContent className="flex items-center gap-3 p-5">
            <div className="rounded-lg bg-destructive/10 p-2.5 text-destructive">
              <PackageXIcon className="size-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Stok Habis</p>
              <p className="text-2xl font-semibold text-destructive tabular-nums">
                {emptyCount}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card
          className={cn(
            "cursor-pointer transition-colors hover:border-amber-500/40",
            activeTab === "stock" &&
              stockFilter === "low" &&
              "border-amber-500/60 ring-1 ring-amber-500/20"
          )}
          onClick={() => handleKpiClick("low")}
        >
          <CardContent className="flex items-center gap-3 p-5">
            <div className="rounded-lg bg-amber-500/15 p-2.5 text-amber-700 dark:text-amber-400">
              <AlertTriangleIcon className="size-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Stok Menipis</p>
              <p className="text-2xl font-semibold text-amber-700 tabular-nums dark:text-amber-400">
                {lowCount}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card
          className="cursor-pointer transition-colors hover:border-primary/40"
          onClick={() => setActiveTab("movements")}
        >
          <CardContent className="flex items-center gap-3 p-5">
            <div className="rounded-lg bg-muted p-2.5 text-muted-foreground">
              <BoxesIcon className="size-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Total Unit Stok</p>
              <p className="text-2xl font-semibold tabular-nums">
                {totalUnits.toLocaleString("id-ID")}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Segmented Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ToggleGroup
          value={[activeTab]}
          onValueChange={(values) => {
            const next = values[0]
            if (next === "stock" || next === "movements") {
              setActiveTab(next)
            }
          }}
          variant="outline"
        >
          <ToggleGroupItem value="stock">
            <PackageIcon data-icon="inline-start" />
            Monitoring Stok ({visibleStock.length})
          </ToggleGroupItem>
          <ToggleGroupItem value="movements">
            <HistoryIcon data-icon="inline-start" />
            Riwayat Mutasi ({visibleMovements.length})
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      {/* Tab 1: Monitoring Stok */}
      {activeTab === "stock" && (
        <Card>
          <CardHeader className="gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle>Monitoring Stok</CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <InputGroup className="w-full sm:w-64">
                  <InputGroupAddon>
                    <SearchIcon className="size-4 text-muted-foreground" />
                  </InputGroupAddon>
                  <InputGroupInput
                    placeholder="Cari nama produk atau brand..."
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

                <Select
                  value={categoryFilter}
                  onValueChange={(value) => setCategoryFilter(value ?? "all")}
                >
                  <SelectTrigger className="w-44">
                    <SelectValue>
                      {categoryFilter === "all"
                        ? "Semua kategori"
                        : categoryFilter}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="all">Semua kategori</SelectItem>
                      {categories.map((cat) => (
                        <SelectItem key={cat} value={cat}>
                          {cat}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>

                <Select
                  value={stockFilter}
                  onValueChange={(value) => setStockFilter(value ?? "all")}
                >
                  <SelectTrigger className="w-44">
                    <SelectValue>
                      {STOCK_FILTER_LABELS[stockFilter] ?? "Semua status stok"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="all">Semua status stok</SelectItem>
                      <SelectItem value="empty">Stok habis (0)</SelectItem>
                      <SelectItem value="low">Stok menipis (≤ ROP)</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>

          <CardContent>
            {loading ? (
              <div className="grid gap-3">
                {Array.from({ length: 6 }).map((_, index) => (
                  <Skeleton key={index} className="h-12 w-full rounded-lg" />
                ))}
              </div>
            ) : visibleStock.length === 0 ? (
              <Empty className="border">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <PackageIcon />
                  </EmptyMedia>
                  <EmptyTitle>Produk tidak ditemukan</EmptyTitle>
                  <EmptyDescription>
                    Tidak ada produk yang cocok dengan filter pencarian saat ini.
                  </EmptyDescription>
                </EmptyHeader>
                {(search ||
                  categoryFilter !== "all" ||
                  stockFilter !== "all") && (
                  <EmptyContent>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSearch("")
                        setCategoryFilter("all")
                        setStockFilter("all")
                      }}
                    >
                      Reset Filter
                    </Button>
                  </EmptyContent>
                )}
              </Empty>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Produk</TableHead>
                    <TableHead>Kategori</TableHead>
                    <TableHead className="text-right">Harga</TableHead>
                    <TableHead className="text-right">Stok</TableHead>
                    <TableHead className="text-right">Min / ROP</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleStock.map((product) => {
                    const threshold = getLowThreshold(product)
                    const statusKey =
                      product.stok === 0
                        ? "out_of_stock"
                        : product.stok <= threshold
                        ? "low_stock"
                        : "in_stock"
                    const statusLabel =
                      product.stok === 0
                        ? "Habis"
                        : product.stok <= threshold
                        ? "Menipis"
                        : "Aman"
                    return (
                      <TableRow key={product.product_id}>
                        <TableCell>
                          <div className="font-medium">
                            {product.nama_barang}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {product.brand || "Tanpa brand"}
                          </div>
                        </TableCell>
                        <TableCell>{product.kategori || "-"}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {currency.format(Number(product.harga || 0))}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {product.stok}
                        </TableCell>
                        <TableCell className="text-right text-xs text-muted-foreground tabular-nums">
                          {threshold}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={getStatusBadgeClass(statusKey)}
                          >
                            {statusLabel}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1.5">
                            {canConsultEs && (
                              <Button
                                size="sm"
                                variant="ghost"
                                render={
                                  <Link
                                    to={`/internal/es/WAREHOUSE_STOCK_ANOMALY?ref=${product.product_id}`}
                                  />
                                }
                              >
                                <ShieldAlertIcon data-icon="inline-start" />
                                Cek Anomali
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                openProductHistory(product.product_id)
                              }
                            >
                              <HistoryIcon data-icon="inline-start" />
                              Riwayat
                            </Button>
                            {canCreate && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  openMutationSheet(product.product_id)
                                }
                              >
                                <ArrowUpDownIcon data-icon="inline-start" />
                                Mutasi
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* Tab 2: Riwayat Mutasi */}
      {activeTab === "movements" && (
        <Card>
          <CardHeader className="gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>Riwayat Mutasi</CardTitle>
                {movementProductId && (
                  <Badge variant="secondary" className="gap-1.5 pr-1">
                    Produk: {filteredProductName}
                    <button
                      type="button"
                      aria-label="Hapus filter produk"
                      onClick={() => setMovementProductId(null)}
                      className="rounded-full p-0.5 hover:bg-muted"
                    >
                      <XIcon className="size-3" />
                    </button>
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <InputGroup className="w-full sm:w-64">
                  <InputGroupAddon>
                    <SearchIcon className="size-4 text-muted-foreground" />
                  </InputGroupAddon>
                  <InputGroupInput
                    placeholder="Cari produk atau alasan..."
                    value={movementSearch}
                    onChange={(event) => setMovementSearch(event.target.value)}
                  />
                  {movementSearch && (
                    <InputGroupAddon align="inline-end">
                      <InputGroupButton
                        size="icon-xs"
                        aria-label="Hapus pencarian riwayat"
                        onClick={() => setMovementSearch("")}
                      >
                        <XIcon />
                      </InputGroupButton>
                    </InputGroupAddon>
                  )}
                </InputGroup>

                <Select
                  value={movementTypeFilter}
                  onValueChange={(value) =>
                    setMovementTypeFilter(value ?? "all")
                  }
                >
                  <SelectTrigger className="w-48">
                    <SelectValue>
                      {movementTypeFilter === "all"
                        ? "Semua tipe mutasi"
                        : formatMovementTypeLabel(movementTypeFilter)}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="all">Semua tipe mutasi</SelectItem>
                      {ALL_MOVEMENT_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {formatMovementTypeLabel(type)}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>

          <CardContent>
            {loading ? (
              <div className="grid gap-3">
                {Array.from({ length: 6 }).map((_, index) => (
                  <Skeleton key={index} className="h-12 w-full rounded-lg" />
                ))}
              </div>
            ) : visibleMovements.length === 0 ? (
              <Empty className="border">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <HistoryIcon />
                  </EmptyMedia>
                  <EmptyTitle>Belum ada mutasi stok</EmptyTitle>
                  <EmptyDescription>
                    Riwayat keluar-masuk barang dan penyesuaian stok akan tampil
                    di sini.
                  </EmptyDescription>
                </EmptyHeader>
                {(movementSearch ||
                  movementTypeFilter !== "all" ||
                  movementProductId) && (
                  <EmptyContent>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setMovementSearch("")
                        setMovementTypeFilter("all")
                        setMovementProductId(null)
                      }}
                    >
                      Reset Filter
                    </Button>
                  </EmptyContent>
                )}
              </Empty>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Waktu</TableHead>
                    <TableHead>Produk</TableHead>
                    <TableHead>Tipe Mutasi</TableHead>
                    <TableHead className="text-right">Perubahan</TableHead>
                    <TableHead className="text-right">Stok</TableHead>
                    <TableHead>Alasan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleMovements.map((movement) => (
                    <TableRow key={movement.movement_id}>
                      <TableCell className="whitespace-nowrap text-muted-foreground">
                        {new Date(movement.created_at).toLocaleString("id-ID")}
                      </TableCell>
                      <TableCell className="font-medium">
                        {movement.product?.nama_barang || "Produk"}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={getMovementTypeBadgeClass(
                            movement.tipe_mutasi
                          )}
                        >
                          {formatMovementTypeLabel(movement.tipe_mutasi)}
                        </Badge>
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-semibold tabular-nums",
                          movement.qty_change < 0
                            ? "text-destructive"
                            : "text-emerald-600 dark:text-emerald-400"
                        )}
                      >
                        {movement.qty_change > 0 ? "+" : ""}
                        {movement.qty_change}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">
                        {movement.stok_sebelum} →{" "}
                        <span className="font-medium text-foreground">
                          {movement.stok_sesudah}
                        </span>
                      </TableCell>
                      <TableCell className="max-w-xs whitespace-normal">
                        {movement.alasan || "-"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* Right Sheet: Buat Mutasi Stok */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
        >
          <SheetHeader className="border-b px-6 py-4">
            <SheetTitle>Buat Mutasi Stok</SheetTitle>
            <SheetDescription>
              Catat barang masuk atau ajukan penyesuaian stok ke Manager.
            </SheetDescription>
          </SheetHeader>

          <form
            id="warehouse-mutation-form"
            onSubmit={submit}
            className="flex min-h-0 flex-1 flex-col"
          >
            <ScrollArea className="min-h-0 flex-1">
              <div className="px-6 py-5">
                <FieldGroup>
                  <Field>
                    <FieldLabel>Produk</FieldLabel>
                    <Select
                      value={form.product_id}
                      onValueChange={(value) =>
                        setForm((prev) => ({
                          ...prev,
                          product_id: value ?? "",
                        }))
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Pilih produk...">
                          {selectedProduct
                            ? `${selectedProduct.nama_barang} (stok: ${selectedProduct.stok})`
                            : "Pilih produk..."}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {stock.map((product) => (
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
                  </Field>

                  <Field>
                    <FieldLabel>Tipe Mutasi</FieldLabel>
                    <Select
                      value={form.tipe_mutasi}
                      onValueChange={(value) =>
                        setForm((prev) => ({
                          ...prev,
                          tipe_mutasi: value ?? "purchase_in",
                        }))
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue>
                          {formatMovementTypeLabel(form.tipe_mutasi)}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {MANUAL_MOVEMENT_TYPES.map((type) => (
                            <SelectItem key={type} value={type}>
                              {formatMovementTypeLabel(type)}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>

                  {/* Dynamic Execution vs Approval Callout */}
                  <Alert
                    className={cn(
                      requiresApproval && !isTopAuthority
                        ? "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200"
                        : "border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200"
                    )}
                  >
                    {requiresApproval && !isTopAuthority ? (
                      <ClockIcon className="size-4" />
                    ) : (
                      <CheckCircle2Icon className="size-4" />
                    )}
                    <AlertTitle>
                      {!requiresApproval
                        ? "Eksekusi Langsung"
                        : isTopAuthority
                          ? "Otomatis Disetujui & Dieksekusi"
                          : isManagerRole
                            ? "Eskalasi Approval ke Executive / Admin"
                            : "Memerlukan Approval Manager"}
                    </AlertTitle>
                    <AlertDescription className="text-current/80">
                      {!requiresApproval
                        ? "Stok gudang akan langsung bertambah segera setelah mutasi disimpan."
                        : isTopAuthority
                          ? "Berdasarkan kewenangan peran Anda, mutasi langsung disetujui dengan jejak audit dan memperbarui stok."
                          : isManagerRole
                            ? "Untuk menjaga Separation of Duties, koreksi stok oleh Manager dieskalasi ke Executive atau Admin sebelum stok berubah."
                            : "Pengajuan akan masuk ke antrean Workflow Approval dan stok baru berubah setelah disetujui Manager."}
                    </AlertDescription>
                  </Alert>

                  <Field>
                    <FieldLabel>
                      {form.tipe_mutasi === "adjustment"
                        ? "Perubahan Stok (+/-)"
                        : "Quantity"}
                    </FieldLabel>
                    <Input
                      type="number"
                      min={form.tipe_mutasi === "adjustment" ? undefined : 1}
                      placeholder={
                        form.tipe_mutasi === "adjustment"
                          ? "Contoh: 2 atau -2"
                          : "Contoh: 5"
                      }
                      value={form.qty_change}
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          qty_change: event.target.value,
                        }))
                      }
                      required
                    />
                    {selectedProduct && (
                      <FieldDescription>
                        Stok saat ini:{" "}
                        <span className="font-medium text-foreground tabular-nums">
                          {selectedProduct.stok}
                        </span>
                        {previewStock !== null && (
                          <>
                            {" → "}
                            <span
                              className={cn(
                                "font-semibold tabular-nums",
                                isNegativePreview
                                  ? "text-destructive"
                                  : "text-foreground"
                              )}
                            >
                              {previewStock} unit
                            </span>
                          </>
                        )}
                      </FieldDescription>
                    )}
                    {isNegativePreview && (
                      <p className="text-xs font-medium text-destructive">
                        Stok akhir tidak boleh kurang dari 0.
                      </p>
                    )}
                  </Field>

                  <Field>
                    <FieldLabel>Alasan</FieldLabel>
                    <div className="flex flex-wrap gap-1.5">
                      {(REASON_PRESETS[form.tipe_mutasi] ?? []).map(
                        (preset) => (
                          <Button
                            key={preset}
                            type="button"
                            size="xs"
                            variant={
                              form.alasan === preset ? "secondary" : "outline"
                            }
                            onClick={() =>
                              setForm((prev) => ({ ...prev, alasan: preset }))
                            }
                          >
                            {preset}
                          </Button>
                        )
                      )}
                    </div>
                    <Textarea
                      className="min-h-24"
                      value={form.alasan}
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          alasan: event.target.value,
                        }))
                      }
                      placeholder="Tuliskan alasan atau nomor referensi surat jalan..."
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
                  saving ||
                  !form.product_id ||
                  !form.alasan.trim() ||
                  !hasValidQty ||
                  isNegativePreview
                }
              >
                {saving
                  ? "Menyimpan..."
                  : requiresApproval
                  ? "Ajukan Approval"
                  : "Catat Mutasi"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </main>
  )
}
