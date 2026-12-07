import { useState } from "react"
import { Link, useNavigate } from "react-router"
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  MinusIcon,
  PlusIcon,
  ShoppingBagIcon,
  SparklesIcon,
  Trash2Icon,
  WatchIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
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
import { Separator } from "@/components/ui/separator"
import { MarketplaceFooter, MarketplaceHeader } from "@/components/marketplace-header"
import { CustomerLoginDialog } from "@/components/customer-login-dialog"
import { CheckoutStepper } from "@/components/storefront/checkout-stepper"
import { useMarketplaceCart, type MarketplaceCartItem } from "../../lib/marketplace"
import { useCustomerAuth } from "../../auth/CustomerAuthContext"

const currency = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
})

export default function CartPage() {
  const navigate = useNavigate()
  const { items, count, add, change, remove, clear } = useMarketplaceCart()
  const { profile, loading } = useCustomerAuth()
  const [loginDialog, setLoginDialog] = useState(true)
  const total = items.reduce((sum, item) => sum + Number(item.product.harga) * item.qty, 0)

  // UI Principle #5 (User control & freedom): immediate removal with Undo toast
  function handleRemoveItem(item: MarketplaceCartItem) {
    remove(item.product.product_id)
    toast(`${item.product.nama_barang} dihapus dari keranjang.`, {
      action: {
        label: "Urungkan",
        onClick: () => add(item.product, item.qty),
      },
    })
  }

  if (!loading && !profile) {
    return (
      <>
        <MarketplaceHeader />
        <main className="mx-auto max-w-3xl px-4 py-12">
          <Card>
            <CardContent className="p-8">
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <ShoppingBagIcon />
                  </EmptyMedia>
                  <EmptyTitle>Masuk untuk melihat keranjang</EmptyTitle>
                  <EmptyDescription>
                    Login ke akun customer untuk mengelola item keranjang dan melanjutkan checkout.
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button onClick={() => setLoginDialog(true)}>Masuk Sekarang</Button>
                </EmptyContent>
              </Empty>
            </CardContent>
          </Card>
        </main>
        <MarketplaceFooter />
        <CustomerLoginDialog
          open={loginDialog}
          from="/cart"
          onClose={() => setLoginDialog(false)}
        />
      </>
    )
  }

  return (
    <>
      <MarketplaceHeader />
      <main className="mx-auto max-w-6xl px-4 py-8">
        <CheckoutStepper currentStep={1} />

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <Button variant="ghost" size="sm" className="-ml-2 mb-1" render={<Link to="/" />}>
              <ArrowLeftIcon data-icon="inline-start" />
              Lanjut Belanja
            </Button>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Keranjang Belanja
            </h1>
          </div>
          {items.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive"
              onClick={() => {
                clear()
                toast("Keranjang dikosongkan.")
              }}
            >
              <Trash2Icon data-icon="inline-start" />
              Kosongkan Keranjang
            </Button>
          )}
        </div>

        {items.length === 0 ? (
          <Card>
            <CardContent className="p-10">
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <ShoppingBagIcon />
                  </EmptyMedia>
                  <EmptyTitle>Keranjang Anda masih kosong</EmptyTitle>
                  <EmptyDescription>
                    Jelajahi koleksi jam tangan kami atau gunakan Konsultan Horologi untuk
                    menemukan model yang paling cocok.
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent className="flex flex-row flex-wrap justify-center gap-2">
                  <Button onClick={() => navigate("/")}>Mulai Belanja</Button>
                  <Button variant="outline" render={<Link to="/advisor" />}>
                    <SparklesIcon data-icon="inline-start" />
                    Konsultan Horologi
                  </Button>
                </EmptyContent>
              </Empty>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
            <Card>
              <CardHeader>
                <CardTitle className="tabular-nums">{count} item di keranjang</CardTitle>
                <CardDescription>
                  Periksa jumlah produk sebelum melanjutkan ke tahap pengiriman & alamat.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                {items.map((item, idx) => (
                  <div key={item.product.product_id} className="flex flex-col gap-4">
                    {idx > 0 && <Separator />}
                    <div className="flex gap-4">
                      <Link
                        to={`/product/${item.product.product_id}`}
                        className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted sm:size-24"
                      >
                        {item.product.gambar_url ? (
                          <img
                            src={item.product.gambar_url}
                            alt={item.product.nama_barang}
                            className="size-full object-cover"
                          />
                        ) : (
                          <WatchIcon className="size-8 text-muted-foreground/60" />
                        )}
                      </Link>

                      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                        <div>
                          <p className="text-xs uppercase tracking-wider text-muted-foreground">
                            {item.product.brand || item.product.kategori || "Dewa Jam"}
                          </p>
                          <Link
                            to={`/product/${item.product.product_id}`}
                            className="line-clamp-1 font-medium hover:underline"
                          >
                            {item.product.nama_barang}
                          </Link>
                          <p className="text-sm text-muted-foreground tabular-nums">
                            {currency.format(Number(item.product.harga))} / unit
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="inline-flex items-center rounded-lg border bg-background">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              aria-label="Kurangi jumlah"
                              onClick={() => change(item.product.product_id, item.qty - 1)}
                            >
                              <MinusIcon />
                            </Button>
                            <span className="w-8 text-center text-sm font-medium tabular-nums">
                              {item.qty}
                            </span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              aria-label="Tambah jumlah"
                              disabled={item.qty >= item.product.stok}
                              onClick={() =>
                                change(
                                  item.product.product_id,
                                  Math.min(item.qty + 1, item.product.stok)
                                )
                              }
                            >
                              <PlusIcon />
                            </Button>
                          </div>

                          <div className="flex items-center gap-3">
                            <p className="font-semibold tabular-nums">
                              {currency.format(Number(item.product.harga) * item.qty)}
                            </p>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              className="text-destructive"
                              aria-label="Hapus produk"
                              onClick={() => handleRemoveItem(item)}
                            >
                              <Trash2Icon />
                            </Button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card className="h-fit lg:sticky lg:top-20">
              <CardHeader>
                <CardTitle>Ringkasan Belanja</CardTitle>
                <CardDescription className="tabular-nums">
                  {count} item dipilih dalam keranjang
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="font-medium tabular-nums">{currency.format(total)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Pengiriman</span>
                  <span className="text-muted-foreground">Dipilih saat checkout</span>
                </div>
                <Separator />
                <div className="flex justify-between text-base font-semibold">
                  <span>Estimasi Total</span>
                  <span className="tabular-nums">{currency.format(total)}</span>
                </div>
              </CardContent>
              <CardFooter>
                <Button className="w-full" size="lg" onClick={() => navigate("/checkout")}>
                  Lanjut ke Checkout
                  <ArrowRightIcon data-icon="inline-end" />
                </Button>
              </CardFooter>
            </Card>
          </div>
        )}
      </main>
      <MarketplaceFooter />
    </>
  )
}
