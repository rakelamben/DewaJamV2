import { useCallback, useEffect, useMemo, useState } from "react"
import {
  BanknoteIcon,
  CheckCircle2Icon,
  CreditCardIcon,
  MinusIcon,
  PencilIcon,
  PlusIcon,
  PrinterIcon,
  QrCodeIcon,
  RotateCcwIcon,
  SearchIcon,
  ShoppingBagIcon,
  ShoppingCartIcon,
  Trash2Icon,
  UserIcon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardFooter,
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
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "cn"
import { useAuth } from "../../auth/AuthContext"
import {
  createPosTransaction,
  getPosProducts,
  type PosCartItem,
  type PosProduct,
  type PosTransaction,
} from "../../../lib/api"

const DEFAULT_BUYER_NAME = "Pelanggan Walk-in"
const DEFAULT_BUYER_PHONE = "9999"

const currency = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
})
const formatCurrency = (value: number | string) => currency.format(Number(value || 0))

export default function POSPage() {
  const { session } = useAuth()
  const [products, setProducts] = useState<PosProduct[]>([])
  const [loadingProducts, setLoadingProducts] = useState(true)
  const [cart, setCart] = useState<PosCartItem[]>([])
  const [search, setSearch] = useState("")
  const [selectedCategory, setSelectedCategory] = useState("Semua")

  // Buyer identity (editable anytime via 1 tap, no gatekeeper)
  const [buyerName, setBuyerName] = useState(DEFAULT_BUYER_NAME)
  const [buyerPhone, setBuyerPhone] = useState(DEFAULT_BUYER_PHONE)
  const [buyerDialogOpen, setBuyerDialogOpen] = useState(false)
  const [draftBuyerName, setDraftBuyerName] = useState(DEFAULT_BUYER_NAME)
  const [draftBuyerPhone, setDraftBuyerPhone] = useState(DEFAULT_BUYER_PHONE)

  // Portrait/mobile cart sheet & payment dialog
  const [mobileCartOpen, setMobileCartOpen] = useState(false)
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState("tunai")
  const [paidAmount, setPaidAmount] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [completed, setCompleted] = useState<PosTransaction | null>(null)

  const loadProducts = useCallback(async () => {
    if (!session?.access_token) return
    setLoadingProducts(true)
    try {
      const data = await getPosProducts(session.access_token)
      setProducts(data)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Katalog produk gagal dimuat."
      )
    } finally {
      setLoadingProducts(false)
    }
  }, [session?.access_token])

  useEffect(() => {
    void loadProducts()
  }, [loadProducts])

  const categories = useMemo(() => {
    const unique = new Set<string>()
    for (const p of products) {
      if (p.kategori?.trim()) unique.add(p.kategori.trim())
    }
    return ["Semua", ...Array.from(unique).sort((a, b) => a.localeCompare(b, "id"))]
  }, [products])

  const filteredProducts = useMemo(() => {
    const query = search.toLowerCase().trim()
    return products.filter((product) => {
      const matchesCategory =
        selectedCategory === "Semua" ||
        product.kategori?.trim() === selectedCategory
      const matchesQuery =
        !query ||
        [product.nama_barang, product.kategori, product.brand].some((value) =>
          value?.toLowerCase().includes(query)
        )
      return matchesCategory && matchesQuery
    })
  }, [products, selectedCategory, search])

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>()
    for (const item of cart) {
      map.set(item.product.product_id, item.qty)
    }
    return map
  }, [cart])

  const total = useMemo(
    () =>
      cart.reduce((sum, item) => sum + Number(item.product.harga) * item.qty, 0),
    [cart]
  )
  const totalItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.qty, 0),
    [cart]
  )
  const parsedPaid = Number(paidAmount || 0)
  const change = Math.max(0, parsedPaid - total)

  function addProduct(product: PosProduct) {
    if (product.stok < 1) return
    setCart((current) => {
      const existing = current.find(
        (item) => item.product.product_id === product.product_id
      )
      if (!existing) return [...current, { product, qty: 1 }]
      if (existing.qty >= product.stok) {
        toast.error("Jumlah melebihi stok yang tersedia.")
        return current
      }
      return current.map((item) =>
        item.product.product_id === product.product_id
          ? { ...item, qty: item.qty + 1 }
          : item
      )
    })
  }

  function changeQuantity(productId: string, delta: number) {
    const target = cart.find((item) => item.product.product_id === productId)
    if (!target) return
    const nextQty = target.qty + delta
    if (nextQty <= 0) {
      removeItemWithUndo(target)
      return
    }
    if (nextQty > target.product.stok) {
      toast.error("Jumlah melebihi stok yang tersedia.")
      return
    }
    setCart((current) =>
      current.map((item) =>
        item.product.product_id === productId ? { ...item, qty: nextQty } : item
      )
    )
  }

  function removeItemWithUndo(target: PosCartItem) {
    setCart((current) =>
      current.filter((item) => item.product.product_id !== target.product.product_id)
    )
    toast(`${target.product.nama_barang} dihapus dari keranjang.`, {
      duration: 5000,
      action: {
        label: "Urungkan",
        onClick: () => {
          setCart((current) => {
            const exists = current.some(
              (item) => item.product.product_id === target.product.product_id
            )
            return exists ? current : [...current, target]
          })
        },
      },
    })
  }

  function clearCartWithUndo() {
    if (!cart.length) return
    const snapshot = [...cart]
    setCart([])
    toast(`${snapshot.length} produk dikosongkan dari keranjang.`, {
      duration: 5000,
      action: {
        label: "Urungkan",
        onClick: () => setCart(snapshot),
      },
    })
  }

  function openBuyerEditor() {
    setDraftBuyerName(buyerName)
    setDraftBuyerPhone(buyerPhone)
    setBuyerDialogOpen(true)
  }

  function saveBuyerIdentity(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBuyerName(draftBuyerName.trim() || DEFAULT_BUYER_NAME)
    setBuyerPhone(draftBuyerPhone.trim() || DEFAULT_BUYER_PHONE)
    setBuyerDialogOpen(false)
  }

  function openCheckout() {
    if (!cart.length) return
    setMobileCartOpen(false)
    setPaidAmount(paymentMethod === "tunai" ? String(total) : String(total))
    setPaymentDialogOpen(true)
  }

  async function submitPayment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!session?.access_token || !cart.length) return
    const paid = paymentMethod === "tunai" ? Number(paidAmount) : total
    if (!Number.isFinite(paid) || paid < total) {
      toast.error("Nominal pembayaran kurang dari total transaksi.")
      return
    }
    setSubmitting(true)
    try {
      const result = await createPosTransaction(session.access_token, {
        buyer_name: buyerName.trim() || DEFAULT_BUYER_NAME,
        buyer_phone: buyerPhone.trim() || DEFAULT_BUYER_PHONE,
        items: cart.map((item) => ({
          product_id: item.product.product_id,
          qty: item.qty,
        })),
        payment_method: paymentMethod,
        paid_amount: paid,
      })
      setCompleted(result)
      setCart([])
      setPaymentDialogOpen(false)
      toast.success("Pembayaran berhasil dikonfirmasi.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Transaksi gagal diproses."
      )
    } finally {
      setSubmitting(false)
    }
  }

  function newTransaction() {
    setCompleted(null)
    setBuyerName(DEFAULT_BUYER_NAME)
    setBuyerPhone(DEFAULT_BUYER_PHONE)
    setPaymentMethod("tunai")
    setPaidAmount("")
    void loadProducts()
  }

  if (!session) return null

  if (completed) {
    return (
      <Receipt
        transaction={completed}
        onPrint={() => window.print()}
        onNew={newTransaction}
      />
    )
  }

  const cartPanelProps = {
    cart,
    total,
    totalItems,
    buyerName,
    buyerPhone,
    onEditBuyer: openBuyerEditor,
    onChangeQty: changeQuantity,
    onRemoveItem: removeItemWithUndo,
    onClearCart: clearCartWithUndo,
    onCheckout: openCheckout,
  }

  return (
    <div className="grid gap-4 p-4 pb-24 lg:grid-cols-[minmax(0,1fr)_360px] lg:pb-4 xl:grid-cols-[minmax(0,1fr)_400px]">
      <section className="flex min-w-0 flex-col gap-4" aria-label="Katalog produk POS">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">POS Kasir</h1>
            <p className="text-sm text-muted-foreground">
              Ketuk kartu produk untuk menambahkan ke keranjang.
            </p>
          </div>
          <div className="w-full sm:w-80">
            <InputGroup className="h-11">
              <InputGroupAddon align="inline-start">
                <SearchIcon />
              </InputGroupAddon>
              <InputGroupInput
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari jam tangan, brand, kategori..."
                aria-label="Cari produk POS"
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

        {/* Horizontal touch category chips (Illusion of completeness: scroll-snap) */}
        <div
          className="flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Filter kategori produk"
        >
          {categories.map((category) => {
            const active = selectedCategory === category
            return (
              <Button
                key={category}
                type="button"
                role="tab"
                aria-selected={active}
                variant={active ? "default" : "outline"}
                className="h-11 shrink-0 snap-start rounded-full px-4 text-sm"
                onClick={() => setSelectedCategory(category)}
              >
                {category}
              </Button>
            )
          })}
        </div>

        {loadingProducts ? (
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((idx) => (
              <Card key={idx} className="overflow-hidden">
                <Skeleton className="aspect-square w-full rounded-none" />
                <CardContent className="flex flex-col gap-2 p-4">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                  <Skeleton className="mt-2 h-11 w-full" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <Empty className="border bg-card py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ShoppingBagIcon />
              </EmptyMedia>
              <EmptyTitle>Produk tidak ditemukan</EmptyTitle>
              <EmptyDescription>
                Coba ubah kata kunci pencarian atau pilih kategori lain.
              </EmptyDescription>
            </EmptyHeader>
            {(search || selectedCategory !== "Semua") && (
              <Button
                type="button"
                variant="outline"
                className="h-11 px-5"
                onClick={() => {
                  setSearch("")
                  setSelectedCategory("Semua")
                }}
              >
                Tampilkan Semua Produk
              </Button>
            )}
          </Empty>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.product_id}
                product={product}
                inCartQty={cartQtyMap.get(product.product_id) ?? 0}
                onAdd={() => addProduct(product)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Desktop & Tablet Landscape sticky split-pane Cart */}
      <aside className="hidden lg:block" aria-label="Keranjang belanja kasir">
        <CartPanel
          {...cartPanelProps}
          className="sticky top-4 max-h-[calc(100dvh-var(--header-height)-2rem)]"
        />
      </aside>

      {/* Portrait Tablet & Mobile Sticky Bottom Bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 p-3 backdrop-blur-sm lg:hidden">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">
              <span className="tabular-nums font-medium text-foreground">
                {totalItems}
              </span>{" "}
              item · {buyerName}
            </p>
            <p className="truncate text-lg font-bold tabular-nums">
              {formatCurrency(total)}
            </p>
          </div>
          <Button
            type="button"
            className="h-12 shrink-0 px-5 text-base font-semibold"
            onClick={() => setMobileCartOpen(true)}
          >
            <ShoppingCartIcon data-icon="inline-start" />
            Keranjang ({totalItems})
          </Button>
        </div>
      </div>

      {/* Portrait Tablet & Mobile Cart Sheet */}
      <Sheet open={mobileCartOpen} onOpenChange={setMobileCartOpen}>
        <SheetContent side="right" className="flex w-full flex-col p-0 sm:max-w-md">
          <SheetHeader className="border-b px-4 py-3">
            <SheetTitle>Keranjang Kasir</SheetTitle>
          </SheetHeader>
          <div className="flex-1 overflow-hidden">
            <CartPanel {...cartPanelProps} embedded />
          </div>
        </SheetContent>
      </Sheet>

      {/* Buyer Identity Dialog */}
      <BuyerDialog
        open={buyerDialogOpen}
        onOpenChange={setBuyerDialogOpen}
        name={draftBuyerName}
        phone={draftBuyerPhone}
        onNameChange={setDraftBuyerName}
        onPhoneChange={setDraftBuyerPhone}
        onResetWalkIn={() => {
          setBuyerName(DEFAULT_BUYER_NAME)
          setBuyerPhone(DEFAULT_BUYER_PHONE)
          setBuyerDialogOpen(false)
        }}
        onSubmit={saveBuyerIdentity}
      />

      {/* Payment Confirmation Dialog */}
      <PaymentDialog
        open={paymentDialogOpen}
        onOpenChange={setPaymentDialogOpen}
        total={total}
        method={paymentMethod}
        paidAmount={paidAmount}
        change={change}
        submitting={submitting}
        onMethodChange={(nextMethod) => {
          setPaymentMethod(nextMethod)
          setPaidAmount(String(total))
        }}
        onPaidChange={setPaidAmount}
        onSubmit={submitPayment}
      />
    </div>
  )
}

function ProductCard({
  product,
  inCartQty,
  onAdd,
}: {
  product: PosProduct
  inCartQty: number
  onAdd: () => void
}) {
  const outOfStock = product.stok < 1
  const reachedMax = inCartQty >= product.stok && product.stok > 0

  return (
    <Card
      className={cn(
        "flex flex-col overflow-hidden transition-transform duration-150",
        !outOfStock && "cursor-pointer active:scale-[0.98]",
        inCartQty > 0 && "ring-2 ring-primary/50"
      )}
      onClick={() => {
        if (!outOfStock) onAdd()
      }}
      role="button"
      tabIndex={outOfStock ? -1 : 0}
      aria-disabled={outOfStock}
      aria-label={`Tambah ${product.nama_barang} ke keranjang`}
      onKeyDown={(event) => {
        if (!outOfStock && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault()
          onAdd()
        }
      }}
    >
      <div className="relative aspect-square w-full bg-muted overflow-hidden">
        {product.gambar_url ? (
          <img
            className="size-full object-cover"
            src={product.gambar_url}
            alt={product.nama_barang}
            loading="lazy"
          />
        ) : (
          <div className="grid size-full place-items-center">
            <ShoppingBagIcon className="size-10 text-muted-foreground" />
          </div>
        )}
        {inCartQty > 0 && (
          <Badge className="absolute top-2.5 right-2.5 px-2.5 py-1 text-xs font-semibold tabular-nums shadow-sm">
            {inCartQty} di keranjang
          </Badge>
        )}
        {outOfStock && (
          <Badge variant="destructive" className="absolute top-2.5 left-2.5">
            Stok Habis
          </Badge>
        )}
      </div>

      <CardContent className="flex flex-1 flex-col gap-1.5">
        <p className="line-clamp-2 font-medium leading-snug">
          {product.nama_barang}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {product.brand || product.kategori || "Jam Tangan"}
        </p>
        <div className="mt-auto flex items-baseline justify-between gap-2 pt-2">
          <p className="text-base font-semibold tabular-nums">
            {formatCurrency(product.harga)}
          </p>
          <p className="text-xs text-muted-foreground tabular-nums">
            Stok {product.stok}
          </p>
        </div>
      </CardContent>

      <CardFooter className="p-4 pt-0">
        <Button
          type="button"
          variant={inCartQty > 0 ? "secondary" : "default"}
          className="h-11 w-full text-sm font-medium"
          disabled={outOfStock || reachedMax}
          onClick={(event) => {
            event.stopPropagation()
            onAdd()
          }}
        >
          {outOfStock ? (
            "Habis"
          ) : reachedMax ? (
            "Maksimum Stok"
          ) : (
            <>
              <PlusIcon data-icon="inline-start" />
              Tambah
            </>
          )}
        </Button>
      </CardFooter>
    </Card>
  )
}

function CartPanel({
  cart,
  total,
  totalItems,
  buyerName,
  buyerPhone,
  onEditBuyer,
  onChangeQty,
  onRemoveItem,
  onClearCart,
  onCheckout,
  className,
  embedded = false,
}: {
  cart: PosCartItem[]
  total: number
  totalItems: number
  buyerName: string
  buyerPhone: string
  onEditBuyer: () => void
  onChangeQty: (id: string, delta: number) => void
  onRemoveItem: (item: PosCartItem) => void
  onClearCart: () => void
  onCheckout: () => void
  className?: string
  embedded?: boolean
}) {
  const content = (
    <div className="flex h-full flex-col">
      {/* Buyer Identity Bar */}
      <div className="flex items-center justify-between gap-2 border-b bg-muted/30 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="grid size-9 shrink-0 place-items-center rounded-full bg-background border">
            <UserIcon className="size-4 text-muted-foreground" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{buyerName}</p>
            <p className="truncate text-xs text-muted-foreground tabular-nums">
              {buyerPhone}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-10 shrink-0 px-3"
          onClick={onEditBuyer}
        >
          <PencilIcon data-icon="inline-start" />
          Ubah
        </Button>
      </div>

      {/* Cart Items */}
      <ScrollArea className="flex-1">
        <div className="flex flex-col gap-3 p-4">
          {cart.length === 0 ? (
            <Empty className="border-0 py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ShoppingCartIcon />
                </EmptyMedia>
                <EmptyTitle>Keranjang kosong</EmptyTitle>
                <EmptyDescription>
                  Ketuk kartu produk di sebelah kiri untuk mulai transaksi.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            cart.map((item) => (
              <div
                key={item.product.product_id}
                className="flex flex-col gap-2.5 rounded-lg border bg-card p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium leading-snug">
                      {item.product.nama_barang}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {formatCurrency(item.product.harga)} / unit
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    className="size-11 shrink-0 text-destructive hover:text-destructive"
                    aria-label={`Hapus ${item.product.nama_barang}`}
                    onClick={() => onRemoveItem(item)}
                  >
                    <Trash2Icon />
                  </Button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="size-11"
                      aria-label={`Kurangi ${item.product.nama_barang}`}
                      onClick={() => onChangeQty(item.product.product_id, -1)}
                    >
                      <MinusIcon />
                    </Button>
                    <span className="min-w-8 text-center text-base font-semibold tabular-nums">
                      {item.qty}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      className="size-11"
                      aria-label={`Tambah ${item.product.nama_barang}`}
                      disabled={item.qty >= item.product.stok}
                      onClick={() => onChangeQty(item.product.product_id, 1)}
                    >
                      <PlusIcon />
                    </Button>
                  </div>

                  <p className="text-base font-semibold tabular-nums">
                    {formatCurrency(Number(item.product.harga) * item.qty)}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </ScrollArea>

      {/* Checkout Footer */}
      <div className="flex flex-col gap-3 border-t bg-card p-4">
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>Jumlah item</span>
          <span className="tabular-nums font-medium text-foreground">
            {totalItems} item
          </span>
        </div>
        <div className="flex items-baseline justify-between">
          <span className="text-base font-semibold">Total</span>
          <span className="text-2xl font-bold tracking-tight tabular-nums">
            {formatCurrency(total)}
          </span>
        </div>
        <div className="flex gap-2">
          {cart.length > 0 && (
            <Button
              type="button"
              variant="outline"
              className="h-12 shrink-0 px-3.5"
              onClick={onClearCart}
              aria-label="Kosongkan keranjang"
            >
              <Trash2Icon />
            </Button>
          )}
          <Button
            type="button"
            className="h-12 flex-1 text-base font-semibold"
            disabled={!cart.length}
            onClick={onCheckout}
          >
            Bayar · {formatCurrency(total)}
          </Button>
        </div>
      </div>
    </div>
  )

  if (embedded) return content

  return (
    <Card className={cn("flex flex-col overflow-hidden p-0", className)}>
      <CardHeader className="flex flex-row items-center justify-between border-b px-4 py-3">
        <CardTitle className="text-base">Keranjang Kasir</CardTitle>
        <Badge variant="secondary" className="tabular-nums">
          {totalItems} item
        </Badge>
      </CardHeader>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {content}
      </div>
    </Card>
  )
}

function BuyerDialog({
  open,
  onOpenChange,
  name,
  phone,
  onNameChange,
  onPhoneChange,
  onResetWalkIn,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  name: string
  phone: string
  onNameChange: (v: string) => void
  onPhoneChange: (v: string) => void
  onResetWalkIn: () => void
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Identitas Pembeli</DialogTitle>
          <DialogDescription>
            Opsional untuk transaksi walk-in. Kosongkan jika ingin memakai
            identitas default.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="pos-buyer-name">Nama pembeli</FieldLabel>
              <Input
                id="pos-buyer-name"
                className="h-11"
                value={name}
                onChange={(event) => onNameChange(event.target.value)}
                placeholder={DEFAULT_BUYER_NAME}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="pos-buyer-phone">Nomor HP pembeli</FieldLabel>
              <Input
                id="pos-buyer-phone"
                type="tel"
                className="h-11 tabular-nums"
                value={phone}
                onChange={(event) => onPhoneChange(event.target.value)}
                placeholder={DEFAULT_BUYER_PHONE}
              />
            </Field>
          </FieldGroup>
          <DialogFooter className="gap-2 sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              className="h-11"
              onClick={onResetWalkIn}
            >
              Pakai Walk-in
            </Button>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-11"
                onClick={() => onOpenChange(false)}
              >
                Batal
              </Button>
              <Button type="submit" className="h-11 px-5">
                Simpan Pembeli
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function PaymentDialog({
  open,
  onOpenChange,
  total,
  method,
  paidAmount,
  change,
  submitting,
  onMethodChange,
  onPaidChange,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  total: number
  method: string
  paidAmount: string
  change: number
  submitting: boolean
  onMethodChange: (method: string) => void
  onPaidChange: (value: string) => void
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void
}) {
  const quickCashValues = useMemo(() => {
    const round50k = Math.ceil(total / 50000) * 50000
    const round100k = Math.ceil(total / 100000) * 100000
    const candidates = [
      { label: "Uang Pas", amount: total },
      ...(round50k > total ? [{ label: formatCurrency(round50k), amount: round50k }] : []),
      ...(round100k > round50k ? [{ label: formatCurrency(round100k), amount: round100k }] : []),
      { label: "+Rp 50 rb", amount: total + 50000 },
      { label: "+Rp 100 rb", amount: total + 100000 },
      { label: "+Rp 500 rb", amount: total + 500000 },
    ]
    const seen = new Set<number>()
    return candidates.filter((item) => {
      if (seen.has(item.amount)) return false
      seen.add(item.amount)
      return true
    })
  }, [total])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Konfirmasi Pembayaran</DialogTitle>
          <DialogDescription>
            Pilih metode pembayaran dan pastikan nominal sesuai.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="flex flex-col gap-5">
          <div className="rounded-lg border bg-muted/40 p-4">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Total Tagihan
            </p>
            <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums">
              {formatCurrency(total)}
            </p>
          </div>

          <FieldGroup>
            <Field>
              <FieldLabel>Metode pembayaran</FieldLabel>
              <ToggleGroup
                value={[method]}
                onValueChange={(values) => {
                  const next = values.find((v) => v !== method) ?? values[0]
                  if (next) onMethodChange(next)
                }}
                variant="outline"
                className="grid w-full grid-cols-3 gap-2"
              >
                <ToggleGroupItem value="tunai" className="h-12 gap-2 text-sm font-medium">
                  <BanknoteIcon data-icon="inline-start" />
                  Tunai
                </ToggleGroupItem>
                <ToggleGroupItem value="QRIS" className="h-12 gap-2 text-sm font-medium">
                  <QrCodeIcon data-icon="inline-start" />
                  QRIS
                </ToggleGroupItem>
                <ToggleGroupItem value="debit" className="h-12 gap-2 text-sm font-medium">
                  <CreditCardIcon data-icon="inline-start" />
                  Debit
                </ToggleGroupItem>
              </ToggleGroup>
            </Field>

            {method === "tunai" && (
              <>
                <Field>
                  <div className="flex items-center justify-between gap-2">
                    <FieldLabel htmlFor="paid-amount">Nominal dibayar</FieldLabel>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 px-2 text-xs"
                      onClick={() => onPaidChange("")}
                    >
                      <RotateCcwIcon data-icon="inline-start" />
                      Reset
                    </Button>
                  </div>
                  <Input
                    id="paid-amount"
                    type="number"
                    min={total}
                    className="h-12 text-lg font-semibold tabular-nums"
                    value={paidAmount}
                    onChange={(event) => onPaidChange(event.target.value)}
                    required
                  />
                </Field>

                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    Nominal Cepat (Sentuh)
                  </span>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {quickCashValues.map((preset) => (
                      <Button
                        key={preset.label}
                        type="button"
                        variant={
                          Number(paidAmount) === preset.amount ? "default" : "outline"
                        }
                        className="h-11 text-sm tabular-nums"
                        onClick={() => onPaidChange(String(preset.amount))}
                      >
                        {preset.label}
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-lg border bg-card px-4 py-3">
                  <span className="text-sm font-medium text-muted-foreground">
                    Kembalian
                  </span>
                  <span className="text-xl font-bold tabular-nums">
                    {formatCurrency(change)}
                  </span>
                </div>
              </>
            )}
          </FieldGroup>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-12 px-5"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Kembali
            </Button>
            <Button
              type="submit"
              className="h-12 flex-1 px-6 text-base font-semibold"
              disabled={submitting}
            >
              {submitting ? "Memproses..." : "Konfirmasi Pembayaran"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function Receipt({
  transaction,
  onPrint,
  onNew,
}: {
  transaction: PosTransaction
  onPrint: () => void
  onNew: () => void
}) {
  const paid = Number(transaction.paid_amount ?? transaction.total_harga)
  const change = Number(transaction.change_amount ?? 0)

  return (
    <div className="mx-auto max-w-xl p-4 sm:p-6">
      <Card className="print:border-0 print:shadow-none">
        <CardHeader className="items-center text-center">
          <CheckCircle2Icon className="size-12 text-primary" />
          <CardTitle className="text-xl">Pembayaran Berhasil</CardTitle>
          <p className="font-mono text-sm text-muted-foreground">
            {transaction.no_invoice}
          </p>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-1 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Pembeli</span>
              <span className="font-medium">{transaction.buyer_name_snapshot}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">No. HP</span>
              <span className="tabular-nums">{transaction.buyer_phone_snapshot}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Metode</span>
              <span className="uppercase font-medium">{transaction.payment_method}</span>
            </div>
          </div>

          <Separator />

          <div className="flex flex-col gap-2">
            {transaction.items?.map((item) => (
              <div className="flex justify-between gap-4 text-sm" key={item.item_id}>
                <span>
                  {item.nama_barang_snapshot} ×{" "}
                  <span className="tabular-nums">{item.qty}</span>
                </span>
                <span className="shrink-0 tabular-nums">
                  {formatCurrency(item.subtotal)}
                </span>
              </div>
            ))}
          </div>

          <Separator />

          <div className="flex flex-col gap-1.5 text-sm">
            <div className="flex justify-between text-base font-bold">
              <span>Total</span>
              <span className="tabular-nums">
                {formatCurrency(transaction.total_harga)}
              </span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>Dibayar</span>
              <span className="tabular-nums">{formatCurrency(paid)}</span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>Kembalian</span>
              <span className="tabular-nums font-medium text-foreground">
                {formatCurrency(change)}
              </span>
            </div>
          </div>
        </CardContent>

        <CardFooter className="flex flex-wrap justify-end gap-2 print:hidden">
          <Button
            type="button"
            variant="outline"
            className="h-12 flex-1 sm:flex-initial px-5"
            onClick={onPrint}
          >
            <PrinterIcon data-icon="inline-start" />
            Cetak / PDF
          </Button>
          <Button
            type="button"
            className="h-12 flex-1 sm:flex-initial px-6 font-semibold"
            onClick={onNew}
          >
            Transaksi Baru
          </Button>
        </CardFooter>
      </Card>
    </div>
  )
}
