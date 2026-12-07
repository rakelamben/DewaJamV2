/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react"
import {
  AlertTriangleIcon,
  DollarSignIcon,
  PackageIcon,
  PackageXIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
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
import { cn } from "cn"
import {
  createMasterProduct,
  deleteMasterProduct,
  getMasterProducts,
  setMasterProductCost,
  updateMasterProduct,
  type MasterProduct,
  type MasterProductInput,
} from "../../../lib/api"
import { useAuth } from "../../auth/AuthContext"

type ProductForm = {
  nama_barang: string
  kategori: string
  harga: string
  stok: string
  minimum_stok: string
  reorder_point: string
  deskripsi: string
  gambar_url: string
  brand: string
  tags: string
}

const emptyForm: ProductForm = {
  nama_barang: "",
  kategori: "",
  harga: "0",
  stok: "0",
  minimum_stok: "5",
  reorder_point: "10",
  deskripsi: "",
  gambar_url: "",
  brand: "",
  tags: "",
}

const currency = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
})

const toForm = (product: MasterProduct): ProductForm => ({
  nama_barang: product.nama_barang,
  kategori: product.kategori ?? "",
  harga: String(product.harga),
  stok: String(product.stok),
  minimum_stok: String(product.minimum_stok ?? 5),
  reorder_point: String(product.reorder_point ?? 10),
  deskripsi: product.deskripsi ?? "",
  gambar_url: product.gambar_url ?? "",
  brand: product.brand ?? "",
  tags: (product.tags ?? []).join(", "),
})

const toPayload = (form: ProductForm): MasterProductInput => ({
  nama_barang: form.nama_barang.trim(),
  kategori: form.kategori.trim(),
  harga: Number(form.harga),
  stok: Number(form.stok),
  minimum_stok: Math.max(0, Math.floor(Number(form.minimum_stok || 5))),
  reorder_point: Math.max(0, Math.floor(Number(form.reorder_point || 10))),
  deskripsi: form.deskripsi.trim() || null,
  gambar_url: form.gambar_url.trim() || null,
  brand: form.brand.trim() || null,
  tags: form.tags
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean),
})

export default function MasterdataProductsPage() {
  const { session } = useAuth()
  const [products, setProducts] = useState<MasterProduct[]>([])
  const [search, setSearch] = useState("")
  const [categoryFilter, setCategoryFilter] = useState("all")
  const [hppFilter, setHppFilter] = useState<"all" | "missing_hpp">("all")

  const [form, setForm] = useState<ProductForm>(emptyForm)
  const [editing, setEditing] = useState<MasterProduct | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // HPP Dialog state
  const [costTarget, setCostTarget] = useState<MasterProduct | null>(null)
  const [costValue, setCostValue] = useState("")
  const [costNote, setCostNote] = useState("")
  const [savingCost, setSavingCost] = useState(false)

  // Delete Dialog state
  const [deleteTarget, setDeleteTarget] = useState<MasterProduct | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    if (!session?.access_token) return
    setLoading(true)
    try {
      setProducts(await getMasterProducts(session.access_token))
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Produk gagal dimuat."
      )
    } finally {
      setLoading(false)
    }
  }, [session?.access_token])

  useEffect(() => {
    void load()
  }, [load])

  const categories = useMemo(() => {
    const set = new Set<string>()
    for (const p of products) {
      if (p.kategori?.trim()) set.add(p.kategori.trim())
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "id"))
  }, [products])

  const stats = useMemo(() => {
    let missingHpp = 0
    let low = 0
    let empty = 0
    for (const p of products) {
      if (p.hpp_aktif === null || p.hpp_aktif === undefined) missingHpp += 1
      const threshold = Math.max(
        Number(p.reorder_point ?? 0),
        Number(p.minimum_stok ?? 0),
        5
      )
      if (p.stok === 0) empty += 1
      else if (p.stok <= threshold) low += 1
    }
    return { total: products.length, missingHpp, low, empty }
  }, [products])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return products.filter((product) => {
      if (hppFilter === "missing_hpp" && product.hpp_aktif != null) return false
      if (
        categoryFilter !== "all" &&
        (product.kategori ?? "").trim() !== categoryFilter
      ) {
        return false
      }
      if (!q) return true
      return [product.nama_barang, product.brand, product.kategori].some(
        (value) => value?.toLowerCase().includes(q)
      )
    })
  }, [products, search, categoryFilter, hppFilter])

  function openCreate() {
    setEditing(null)
    setForm(emptyForm)
    setSheetOpen(true)
  }

  function openEdit(product: MasterProduct) {
    setEditing(product)
    setForm(toForm(product))
    setSheetOpen(true)
  }

  function openCostDialog(product: MasterProduct) {
    setCostTarget(product)
    setCostValue(
      product.hpp_aktif !== null && product.hpp_aktif !== undefined
        ? String(product.hpp_aktif)
        : String(Math.round(Number(product.harga || 0) * 0.65))
    )
    setCostNote("")
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!session?.access_token) return
    setSaving(true)
    try {
      const payload = toPayload(form)
      const saved = editing
        ? await updateMasterProduct(
            session.access_token,
            editing.product_id,
            payload
          )
        : await createMasterProduct(session.access_token, payload)
      setProducts((current) =>
        editing
          ? current.map((item) =>
              item.product_id === saved.product_id ? saved : item
            )
          : [saved, ...current]
      )
      setSheetOpen(false)
      toast.success(editing ? "Produk diperbarui." : "Produk ditambahkan.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Produk gagal disimpan."
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleSaveCost(event: FormEvent) {
    event.preventDefault()
    if (!session?.access_token || !costTarget) return
    const numCost = Number(costValue)
    if (!Number.isFinite(numCost) || numCost < 0) {
      toast.error("Nominal HPP tidak valid.")
      return
    }
    setSavingCost(true)
    try {
      await setMasterProductCost(session.access_token, costTarget.product_id, {
        harga_beli: numCost,
        catatan: costNote.trim() || undefined,
      })
      toast.success(`HPP untuk ${costTarget.nama_barang} diperbarui.`)
      setCostTarget(null)
      await load()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "HPP gagal disimpan."
      )
    } finally {
      setSavingCost(false)
    }
  }

  async function handleDelete() {
    if (!session?.access_token || !deleteTarget) return
    setDeleting(true)
    try {
      await deleteMasterProduct(session.access_token, deleteTarget.product_id)
      setProducts((current) =>
        current.filter((item) => item.product_id !== deleteTarget.product_id)
      )
      toast.success("Produk dihapus.")
      setDeleteTarget(null)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Produk gagal dihapus."
      )
    } finally {
      setDeleting(false)
    }
  }

  const previewCostMargin = useMemo(() => {
    if (!costTarget) return null
    const sell = Number(costTarget.harga || 0)
    const buy = Number(costValue || 0)
    if (!sell || Number.isNaN(buy)) return null
    return ((sell - buy) / sell) * 100
  }, [costTarget, costValue])

  return (
    <main className="grid gap-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Master Data Produk
          </h1>
          <p className="text-sm text-muted-foreground">
            Kelola katalog produk, harga jual, HPP aktif, serta batas stok &amp;
            ROP.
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
          <Button onClick={openCreate}>
            <PlusIcon data-icon="inline-start" />
            Tambah Produk
          </Button>
        </div>
      </div>

      {/* 4 Summary KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card
          className={cn(
            "cursor-pointer transition-colors hover:border-primary/40",
            hppFilter === "all" && "border-primary/50 ring-1 ring-primary/20"
          )}
          onClick={() => setHppFilter("all")}
        >
          <CardContent className="flex items-center gap-3 p-5">
            <div className="rounded-lg bg-primary/10 p-2.5 text-primary">
              <PackageIcon className="size-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Total Produk</p>
              <p className="text-2xl font-semibold tabular-nums">
                {stats.total}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card
          className={cn(
            "cursor-pointer transition-colors hover:border-amber-500/40",
            hppFilter === "missing_hpp" &&
              "border-amber-500/60 ring-1 ring-amber-500/20"
          )}
          onClick={() => setHppFilter("missing_hpp")}
        >
          <CardContent className="flex items-center gap-3 p-5">
            <div className="rounded-lg bg-amber-500/15 p-2.5 text-amber-700 dark:text-amber-400">
              <DollarSignIcon className="size-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Belum Ada HPP</p>
              <p className="text-2xl font-semibold text-amber-700 tabular-nums dark:text-amber-400">
                {stats.missingHpp}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <div className="rounded-lg bg-sky-500/15 p-2.5 text-sky-700 dark:text-sky-400">
              <AlertTriangleIcon className="size-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Stok Menipis</p>
              <p className="text-2xl font-semibold text-sky-700 tabular-nums dark:text-sky-400">
                {stats.low}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <div className="rounded-lg bg-destructive/10 p-2.5 text-destructive">
              <PackageXIcon className="size-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Stok Habis</p>
              <p className="text-2xl font-semibold text-destructive tabular-nums">
                {stats.empty}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CardTitle>Katalog Produk</CardTitle>
              <Badge variant="secondary" className="tabular-nums">
                {visible.length}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <InputGroup className="w-full sm:w-64">
                <InputGroupAddon>
                  <SearchIcon className="size-4 text-muted-foreground" />
                </InputGroupAddon>
                <InputGroupInput
                  placeholder="Cari produk, brand, kategori..."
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
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="grid gap-3">
              {Array.from({ length: 5 }).map((_, index) => (
                <Skeleton key={index} className="h-12 w-full rounded-lg" />
              ))}
            </div>
          ) : visible.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <PackageIcon />
                </EmptyMedia>
                <EmptyTitle>Produk tidak ditemukan</EmptyTitle>
                <EmptyDescription>
                  Sesuaikan filter atau tambahkan produk baru ke katalog.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSearch("")
                    setCategoryFilter("all")
                    setHppFilter("all")
                  }}
                >
                  Reset Filter
                </Button>
              </EmptyContent>
            </Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produk</TableHead>
                  <TableHead>Kategori &amp; Brand</TableHead>
                  <TableHead className="text-right">Harga Jual</TableHead>
                  <TableHead className="text-right">HPP Aktif</TableHead>
                  <TableHead className="text-right">Stok / ROP</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((product) => {
                  const sell = Number(product.harga || 0)
                  const hasHpp =
                    product.hpp_aktif !== null &&
                    product.hpp_aktif !== undefined
                  const marginPct =
                    hasHpp && sell > 0
                      ? ((sell - Number(product.hpp_aktif)) / sell) * 100
                      : null

                  return (
                    <TableRow key={product.product_id}>
                      <TableCell>
                        <div className="font-medium">
                          {product.nama_barang}
                        </div>
                        <div className="max-w-xs truncate text-xs text-muted-foreground">
                          {product.deskripsi || "-"}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div>{product.kategori}</div>
                        <div className="text-xs text-muted-foreground">
                          {product.brand || "Tanpa brand"}
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {currency.format(sell)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {hasHpp ? (
                          <div>
                            <div className="font-medium">
                              {currency.format(Number(product.hpp_aktif))}
                            </div>
                            {marginPct !== null && (
                              <div className="text-xs text-muted-foreground">
                                Margin {marginPct.toFixed(1)}%
                              </div>
                            )}
                          </div>
                        ) : (
                          <Badge
                            variant="outline"
                            className="border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                          >
                            Belum diatur
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        <span className="font-semibold">{product.stok}</span>
                        <span className="text-xs text-muted-foreground">
                          {" "}
                          / ROP {product.reorder_point ?? 10}
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openCostDialog(product)}
                          >
                            Atur HPP
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Edit produk"
                            onClick={() => openEdit(product)}
                          >
                            <PencilIcon className="size-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Hapus produk"
                            onClick={() => setDeleteTarget(product)}
                          >
                            <Trash2Icon className="size-4 text-destructive" />
                          </Button>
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

      {/* Right Sheet: Tambah / Edit Produk */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-lg"
        >
          <SheetHeader className="border-b px-6 py-4">
            <SheetTitle>
              {editing ? "Edit Produk" : "Tambah Produk"}
            </SheetTitle>
            <SheetDescription>
              Lengkapi detail katalog, harga jual, serta batas minimum &amp;
              reorder point stok.
            </SheetDescription>
          </SheetHeader>

          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
            <ScrollArea className="min-h-0 flex-1">
              <div className="px-6 py-5">
                <FieldGroup>
                  <Field>
                    <FieldLabel>Nama Produk</FieldLabel>
                    <Input
                      value={form.nama_barang}
                      onChange={(event) =>
                        setForm({ ...form, nama_barang: event.target.value })
                      }
                      required
                    />
                  </Field>

                  <div className="grid grid-cols-2 gap-3">
                    <Field>
                      <FieldLabel>Kategori</FieldLabel>
                      <Input
                        value={form.kategori}
                        onChange={(event) =>
                          setForm({ ...form, kategori: event.target.value })
                        }
                        required
                      />
                    </Field>
                    <Field>
                      <FieldLabel>Brand</FieldLabel>
                      <Input
                        value={form.brand}
                        onChange={(event) =>
                          setForm({ ...form, brand: event.target.value })
                        }
                      />
                    </Field>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <Field>
                      <FieldLabel>Harga Jual (Rp)</FieldLabel>
                      <Input
                        type="number"
                        min="0"
                        value={form.harga}
                        onChange={(event) =>
                          setForm({ ...form, harga: event.target.value })
                        }
                        required
                      />
                    </Field>
                    <Field>
                      <FieldLabel>Stok</FieldLabel>
                      <Input
                        type="number"
                        min="0"
                        value={form.stok}
                        onChange={(event) =>
                          setForm({ ...form, stok: event.target.value })
                        }
                        required
                      />
                    </Field>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <Field>
                      <FieldLabel>Minimum Stok</FieldLabel>
                      <Input
                        type="number"
                        min="0"
                        value={form.minimum_stok}
                        onChange={(event) =>
                          setForm({ ...form, minimum_stok: event.target.value })
                        }
                      />
                    </Field>
                    <Field>
                      <FieldLabel>Reorder Point (ROP)</FieldLabel>
                      <Input
                        type="number"
                        min="0"
                        value={form.reorder_point}
                        onChange={(event) =>
                          setForm({
                            ...form,
                            reorder_point: event.target.value,
                          })
                        }
                      />
                    </Field>
                  </div>

                  <Field>
                    <FieldLabel>Tags (pisahkan dengan koma)</FieldLabel>
                    <Input
                      placeholder="dress, formal, automatic"
                      value={form.tags}
                      onChange={(event) =>
                        setForm({ ...form, tags: event.target.value })
                      }
                    />
                  </Field>

                  <Field>
                    <FieldLabel>URL Gambar</FieldLabel>
                    <Input
                      type="url"
                      value={form.gambar_url}
                      onChange={(event) =>
                        setForm({ ...form, gambar_url: event.target.value })
                      }
                    />
                  </Field>

                  <Field>
                    <FieldLabel>Deskripsi</FieldLabel>
                    <Textarea
                      className="min-h-24"
                      value={form.deskripsi}
                      onChange={(event) =>
                        setForm({ ...form, deskripsi: event.target.value })
                      }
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
              <Button type="submit" disabled={saving}>
                {saving ? "Menyimpan..." : "Simpan Produk"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Dialog Atur HPP */}
      <Dialog
        open={Boolean(costTarget)}
        onOpenChange={(open) => {
          if (!open) setCostTarget(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Atur HPP — {costTarget?.nama_barang}</DialogTitle>
            <DialogDescription>
              Harga jual saat ini:{" "}
              <strong>
                {currency.format(Number(costTarget?.harga || 0))}
              </strong>
              . HPP digunakan oleh MIS Profitability &amp; Inventory Valuation.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveCost} className="grid gap-4">
            <Field>
              <FieldLabel>Harga Beli / HPP Satuan (Rp)</FieldLabel>
              <Input
                type="number"
                min="0"
                step="any"
                value={costValue}
                onChange={(event) => setCostValue(event.target.value)}
                required
              />
              {previewCostMargin !== null && (
                <FieldDescription>
                  Estimasi Margin Kotor:{" "}
                  <strong className="text-foreground tabular-nums">
                    {previewCostMargin.toFixed(1)}%
                  </strong>
                </FieldDescription>
              )}
            </Field>
            <Field>
              <FieldLabel>Catatan (opsional)</FieldLabel>
              <Textarea
                className="min-h-20"
                value={costNote}
                onChange={(event) => setCostNote(event.target.value)}
                placeholder="Contoh: Harga beli terbaru dari distributor resmi."
              />
            </Field>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCostTarget(null)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={savingCost}>
                {savingCost ? "Menyimpan..." : "Simpan HPP"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Hapus Produk */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Produk?</DialogTitle>
            <DialogDescription>
              Produk <strong>{deleteTarget?.nama_barang}</strong> akan dihapus
              permanen dari katalog.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleting}
              onClick={() => void handleDelete()}
            >
              {deleting ? "Menghapus..." : "Ya, Hapus"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  )
}
