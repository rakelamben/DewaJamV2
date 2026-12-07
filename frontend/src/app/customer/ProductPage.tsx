import { useEffect, useState } from "react"
import { Link, useNavigate, useParams } from "react-router"
import {
  CheckCircle2Icon,
  MinusIcon,
  PlusIcon,
  ShieldCheckIcon,
  ShoppingBagIcon,
  ShoppingCartIcon,
  WatchIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableRow,
} from "@/components/ui/table"
import { MarketplaceFooter, MarketplaceHeader } from "@/components/marketplace-header"
import { CustomerLoginDialog } from "@/components/customer-login-dialog"
import {
  getMarketplaceProduct,
  getMarketplaceProducts,
  type PosProduct,
} from "../../../lib/api"
import { useMarketplaceCart } from "../../lib/marketplace"
import { useCustomerAuth } from "../../auth/CustomerAuthContext"

const currency = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
})

export default function ProductPage() {
  const { productId = "" } = useParams()
  const navigate = useNavigate()
  const [product, setProduct] = useState<PosProduct | null>(null)
  const [related, setRelated] = useState<PosProduct[]>([])
  const [qty, setQty] = useState(1)
  const [loading, setLoading] = useState(true)
  const [loginDialog, setLoginDialog] = useState(false)
  const { add } = useMarketplaceCart()
  const { profile } = useCustomerAuth()

  useEffect(() => {
    setLoading(true)
    void Promise.all([
      getMarketplaceProduct(productId).catch(() => null),
      getMarketplaceProducts().catch(() => [] as PosProduct[]),
    ])
      .then(([current, all]) => {
        setProduct(current)
        setQty(1)
        if (current) {
          const sameCategory = all.filter(
            (item) =>
              item.product_id !== current.product_id &&
              (item.kategori === current.kategori || item.brand === current.brand)
          )
          setRelated(sameCategory.slice(0, 4))
        } else {
          setRelated([])
        }
      })
      .finally(() => setLoading(false))
  }, [productId])

  function handleAdd(goToCart = false) {
    if (!product) return
    if (!profile) {
      setLoginDialog(true)
      return
    }
    add(product, qty)
    toast.success(`${qty}× ${product.nama_barang} ditambahkan ke keranjang.`)
    if (goToCart) navigate("/cart")
  }

  return (
    <>
      <MarketplaceHeader />
      <main className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-8">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link to="/" />}>Katalog</BreadcrumbLink>
            </BreadcrumbItem>
            {product?.kategori && (
              <>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage>{product.kategori}</BreadcrumbPage>
                </BreadcrumbItem>
              </>
            )}
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage className="max-w-56 truncate">
                {product?.nama_barang ?? "Detail Produk"}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>

        {loading ? (
          <div className="grid gap-8 md:grid-cols-2">
            <Skeleton className="aspect-square w-full rounded-xl" />
            <div className="flex flex-col justify-center gap-4">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-9 w-4/5" />
              <Skeleton className="h-8 w-48" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-10 w-56" />
            </div>
          </div>
        ) : !product ? (
          <Card>
            <CardContent className="p-8">
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <WatchIcon />
                  </EmptyMedia>
                  <EmptyTitle>Produk tidak ditemukan</EmptyTitle>
                  <EmptyDescription>
                    Produk mungkin sudah tidak tersedia atau tautan tidak valid.
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button variant="outline" render={<Link to="/" />}>
                    Kembali ke Katalog
                  </Button>
                </EmptyContent>
              </Empty>
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid gap-10 lg:grid-cols-[1fr_1.05fr]">
              {/* Media Gallery Frame */}
              <div className="relative aspect-square overflow-hidden rounded-2xl border bg-muted">
                {product.gambar_url ? (
                  <img
                    src={product.gambar_url}
                    alt={product.nama_barang}
                    className="size-full object-cover"
                  />
                ) : (
                  <div className="flex size-full items-center justify-center">
                    <WatchIcon className="size-24 text-muted-foreground/50" />
                  </div>
                )}
                {product.stok < 1 && (
                  <Badge variant="destructive" className="absolute right-4 top-4">
                    Stok Habis
                  </Badge>
                )}
              </div>

              {/* Info & Actions */}
              <div className="flex flex-col justify-center gap-5">
                <div className="flex flex-wrap items-center gap-2">
                  {product.brand && (
                    <Badge variant="outline" className="uppercase tracking-wider">
                      {product.brand}
                    </Badge>
                  )}
                  {product.kategori && (
                    <Badge variant="secondary">{product.kategori}</Badge>
                  )}
                </div>

                <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                  {product.nama_barang}
                </h1>

                <div className="flex flex-wrap items-baseline gap-4">
                  <p className="text-3xl font-bold tracking-tight tabular-nums">
                    {currency.format(Number(product.harga))}
                  </p>
                  <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                    <CheckCircle2Icon className="size-4 text-foreground" />
                    {product.stok > 0
                      ? `Stok tersedia (${product.stok} unit)`
                      : "Stok habis"}
                  </span>
                </div>

                <p className="leading-relaxed text-muted-foreground">
                  {product.deskripsi ||
                    "Koleksi jam tangan terkurasi dari Dewa Jam dengan jaminan kualitas dan keaslian resmi."}
                </p>

                {product.tags && product.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {product.tags.map((tag) => (
                      <Badge key={tag} variant="outline" className="font-normal">
                        #{tag}
                      </Badge>
                    ))}
                  </div>
                )}

                <Separator />

                {/* Quantity & Dual CTA */}
                <div className="flex flex-col gap-4">
                  {product.stok > 0 && (
                    <div className="flex items-center gap-4">
                      <span className="text-sm font-medium">Jumlah</span>
                      <div className="inline-flex items-center rounded-lg border bg-background">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          disabled={qty <= 1}
                          onClick={() => setQty((current) => Math.max(1, current - 1))}
                          aria-label="Kurangi jumlah"
                        >
                          <MinusIcon />
                        </Button>
                        <span className="w-10 text-center text-sm font-medium tabular-nums">
                          {qty}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          disabled={qty >= product.stok}
                          onClick={() =>
                            setQty((current) => Math.min(product.stok, current + 1))
                          }
                          aria-label="Tambah jumlah"
                        >
                          <PlusIcon />
                        </Button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-3">
                    <Button
                      size="lg"
                      className="flex-1 sm:flex-none"
                      disabled={product.stok < 1}
                      onClick={() => handleAdd(false)}
                    >
                      <ShoppingCartIcon data-icon="inline-start" />
                      {product.stok < 1 ? "Stok Habis" : "Tambah ke Keranjang"}
                    </Button>
                    {product.stok > 0 && (
                      <Button
                        size="lg"
                        variant="outline"
                        className="flex-1 sm:flex-none"
                        onClick={() => handleAdd(true)}
                      >
                        <ShoppingBagIcon data-icon="inline-start" />
                        Beli Sekarang
                      </Button>
                    )}
                  </div>
                </div>

                <Alert>
                  <ShieldCheckIcon />
                  <AlertTitle>Jaminan Keaslian & Opsi Pengambilan</AlertTitle>
                  <AlertDescription>
                    Produk original bergaransi resmi. Tersedia opsi Pickup langsung di butik
                    atau pengiriman terlacak saat checkout.
                  </AlertDescription>
                </Alert>
              </div>
            </div>

            {/* Key Highlights Table (Shopix Pattern) */}
            <Card>
              <CardHeader>
                <CardTitle>Ringkasan Spesifikasi</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableBody>
                    <TableRow>
                      <TableCell className="w-48 font-medium text-muted-foreground">
                        Nama Produk
                      </TableCell>
                      <TableCell>{product.nama_barang}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="font-medium text-muted-foreground">
                        Brand
                      </TableCell>
                      <TableCell>{product.brand || "Dewa Jam"}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="font-medium text-muted-foreground">
                        Kategori
                      </TableCell>
                      <TableCell>{product.kategori || "-"}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="font-medium text-muted-foreground">
                        Ketersediaan Stok
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {product.stok > 0 ? `${product.stok} unit` : "Habis"}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            {/* Related Products */}
            {related.length > 0 && (
              <section className="flex flex-col gap-4">
                <h2 className="text-xl font-semibold tracking-tight">
                  Anda Mungkin Juga Suka
                </h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {related.map((item) => (
                    <Card
                      key={item.product_id}
                      className="group overflow-hidden transition-shadow hover:shadow-md"
                    >
                      <Link
                        to={`/product/${item.product_id}`}
                        className="block aspect-square overflow-hidden bg-muted"
                      >
                        {item.gambar_url ? (
                          <img
                            src={item.gambar_url}
                            alt={item.nama_barang}
                            className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex size-full items-center justify-center">
                            <WatchIcon className="size-10 text-muted-foreground/50" />
                          </div>
                        )}
                      </Link>
                      <CardContent className="flex flex-col gap-1 p-4">
                        <span className="text-xs uppercase tracking-wider text-muted-foreground">
                          {item.brand || "Dewa Jam"}
                        </span>
                        <Link
                          to={`/product/${item.product_id}`}
                          className="line-clamp-1 text-sm font-semibold hover:underline"
                        >
                          {item.nama_barang}
                        </Link>
                        <p className="mt-1 text-sm font-bold tabular-nums">
                          {currency.format(Number(item.harga))}
                        </p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>
      <MarketplaceFooter />
      <CustomerLoginDialog
        open={loginDialog}
        from={`/product/${productId}`}
        onClose={() => setLoginDialog(false)}
      />
    </>
  )
}
