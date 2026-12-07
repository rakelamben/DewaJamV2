import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Link } from "react-router"
import {
  AlertCircleIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  LayoutGridIcon,
  ListIcon,
  RotateCcwIcon,
  SearchIcon,
  ShieldCheckIcon,
  ShoppingBagIcon,
  SlidersHorizontalIcon,
  StoreIcon,
  TruckIcon,
  WatchIcon,
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "cn"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { MarketplaceFooter, MarketplaceHeader } from "@/components/marketplace-header"
import { CustomerLoginDialog } from "@/components/customer-login-dialog"
import { HeroBento } from "@/components/storefront/hero-bento"
import { getMarketplaceProducts, type PosProduct } from "../../../lib/api"
import { useMarketplaceCart } from "../../lib/marketplace"
import { useCustomerAuth } from "../../auth/CustomerAuthContext"

const currency = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
})

const SORT_LABELS: Record<string, string> = {
  newest: "Terbaru",
  "price-asc": "Harga terendah",
  "price-desc": "Harga tertinggi",
}

const INITIAL_BRAND_LIMIT = 6

export default function ShopPage() {
  const [products, setProducts] = useState<PosProduct[]>([])
  const [search, setSearch] = useState("")
  const [category, setCategory] = useState("all")
  const [selectedBrands, setSelectedBrands] = useState<string[]>([])
  const [showAllBrands, setShowAllBrands] = useState(false)
  const [stockOnly, setStockOnly] = useState(false)
  const [sort, setSort] = useState("newest")
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid")
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false)
  const [loginDialog, setLoginDialog] = useState(false)
  const [addedProductId, setAddedProductId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { add } = useMarketplaceCart()
  const { profile } = useCustomerAuth()
  const brandTrackRef = useRef<HTMLDivElement | null>(null)
  const brandScrollAnimRef = useRef<number | null>(null)
  const [canScrollBrandsLeft, setCanScrollBrandsLeft] = useState(false)
  const [canScrollBrandsRight, setCanScrollBrandsRight] = useState(false)

  useEffect(() => {
    void getMarketplaceProducts()
      .then(setProducts)
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Katalog gagal dimuat.")
      )
      .finally(() => setLoading(false))
  }, [])

  const categoryCards = useMemo(() => {
    const map = new Map<string, { name: string; count: number; image: string | null }>()
    for (const product of products) {
      if (!product.kategori) continue
      const existing = map.get(product.kategori)
      if (!existing) {
        map.set(product.kategori, {
          name: product.kategori,
          count: 1,
          image: product.gambar_url,
        })
      } else {
        existing.count += 1
        if (!existing.image && product.gambar_url) existing.image = product.gambar_url
      }
    }
    return [...map.values()]
  }, [products])

  const brands = useMemo(() => {
    const counts = new Map<string, number>()
    for (const product of products) {
      if (!product.brand) continue
      counts.set(product.brand, (counts.get(product.brand) ?? 0) + 1)
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count }))
  }, [products])

  const visible = useMemo(
    () =>
      products
        .filter((product) => {
          const textMatch = [
            product.nama_barang,
            product.brand,
            product.kategori,
            ...(product.tags ?? []),
          ].some((value) => value?.toLowerCase().includes(search.toLowerCase()))
          const categoryMatch = category === "all" || product.kategori === category
          const brandMatch =
            selectedBrands.length === 0 ||
            (product.brand !== null && selectedBrands.includes(product.brand))
          return textMatch && categoryMatch && brandMatch && (!stockOnly || product.stok > 0)
        })
        .sort((a, b) =>
          sort === "price-asc"
            ? Number(a.harga) - Number(b.harga)
            : sort === "price-desc"
              ? Number(b.harga) - Number(a.harga)
              : sort === "newest"
                ? String(b.updated_at ?? "").localeCompare(String(a.updated_at ?? ""))
                : 0
        ),
    [products, search, category, selectedBrands, stockOnly, sort]
  )

  const hasFilters = Boolean(
    search || category !== "all" || selectedBrands.length > 0 || stockOnly
  )

  function toggleBrand(brandName: string) {
    setSelectedBrands((current) =>
      current.includes(brandName)
        ? current.filter((item) => item !== brandName)
        : [...current, brandName]
    )
  }

  function resetFilters() {
    setSearch("")
    setCategory("all")
    setSelectedBrands([])
    setStockOnly(false)
    setSort("newest")
  }

  function handleAddToCart(product: PosProduct) {
    if (!profile) {
      setLoginDialog(true)
      return
    }
    add(product)
    setAddedProductId(product.product_id)
    window.setTimeout(() => {
      setAddedProductId((current) =>
        current === product.product_id ? null : current
      )
    }, 1100)
    toast.success(`${product.nama_barang} ditambahkan ke keranjang.`)
  }

  const displayedBrands = showAllBrands
    ? brands
    : brands.slice(0, INITIAL_BRAND_LIMIT)
  const hiddenBrandCount = Math.max(0, brands.length - INITIAL_BRAND_LIMIT)

  const syncBrandScrollButtons = useCallback(() => {
    const el = brandTrackRef.current
    if (!el) return
    setCanScrollBrandsLeft(el.scrollLeft > 4)
    setCanScrollBrandsRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
  }, [])

  useEffect(() => {
    syncBrandScrollButtons()
    window.addEventListener("resize", syncBrandScrollButtons)
    return () => {
      window.removeEventListener("resize", syncBrandScrollButtons)
      if (brandScrollAnimRef.current !== null) {
        cancelAnimationFrame(brandScrollAnimRef.current)
      }
    }
  }, [brands.length, syncBrandScrollButtons])

  function scrollBrands(direction: "prev" | "next") {
    const el = brandTrackRef.current
    if (!el) return

    if (brandScrollAnimRef.current !== null) {
      cancelAnimationFrame(brandScrollAnimRef.current)
      brandScrollAnimRef.current = null
    }

    const offset = Math.max(260, Math.round(el.clientWidth * 0.7))
    const start = el.scrollLeft
    const maxScroll = el.scrollWidth - el.clientWidth
    const target = Math.max(
      0,
      Math.min(maxScroll, start + (direction === "next" ? offset : -offset))
    )
    const distance = target - start
    if (Math.abs(distance) < 1) return

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (reduceMotion) {
      el.scrollLeft = target
      return
    }

    const duration = 420
    const startTime = performance.now()
    const prevSnap = el.style.scrollSnapType
    el.style.scrollSnapType = "none"

    const step = (now: number) => {
      const elapsed = now - startTime
      const progress = Math.min(1, elapsed / duration)
      const eased = 1 - Math.pow(1 - progress, 3)
      el.scrollLeft = start + distance * eased
      if (progress < 1) {
        brandScrollAnimRef.current = requestAnimationFrame(step)
      } else {
        el.style.scrollSnapType = prevSnap
        brandScrollAnimRef.current = null
        syncBrandScrollButtons()
      }
    }

    brandScrollAnimRef.current = requestAnimationFrame(step)
  }

  const filterSidebarContent = (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold">Filter Katalog</span>
        {hasFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs text-destructive"
            onClick={resetFilters}
          >
            <RotateCcwIcon data-icon="inline-start" />
            Reset
          </Button>
        )}
      </div>

      <Separator />

      {/* Category RadioGroup */}
      <div className="flex flex-col gap-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Kategori
        </p>
        <RadioGroup
          value={category}
          onValueChange={(value) => setCategory(String(value))}
        >
          <div className="flex items-center gap-2.5">
            <RadioGroupItem value="all" id="cat-all" />
            <Label htmlFor="cat-all" className="flex-1 cursor-pointer text-sm font-normal">
              Semua Kategori
            </Label>
            <span className="text-xs text-muted-foreground tabular-nums">
              {products.length}
            </span>
          </div>
          {categoryCards.map((item) => (
            <div key={item.name} className="flex items-center gap-2.5">
              <RadioGroupItem value={item.name} id={`cat-${item.name}`} />
              <Label
                htmlFor={`cat-${item.name}`}
                className="flex-1 cursor-pointer truncate text-sm font-normal"
              >
                {item.name}
              </Label>
              <span className="text-xs text-muted-foreground tabular-nums">
                {item.count}
              </span>
            </div>
          ))}
        </RadioGroup>
      </div>

      {/* Brands Checkbox List with Progressive Disclosure (#16) */}
      {brands.length > 0 && (
        <>
          <Separator />
          <div className="flex flex-col gap-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Brand
            </p>
            <ScrollArea className={cn(showAllBrands && brands.length > 8 && "h-56 pr-3")}>
              <div className="flex flex-col gap-2.5">
                {displayedBrands.map((item) => {
                  const checked = selectedBrands.includes(item.name)
                  return (
                    <label
                      key={item.name}
                      className="flex cursor-pointer items-center gap-2.5 text-sm"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => toggleBrand(item.name)}
                      />
                      <span className="flex-1 truncate">{item.name}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {item.count}
                      </span>
                    </label>
                  )
                })}
              </div>
            </ScrollArea>
            {hiddenBrandCount > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-fit px-1 text-xs text-muted-foreground"
                onClick={() => setShowAllBrands((current) => !current)}
              >
                {showAllBrands
                  ? "Tampilkan lebih sedikit"
                  : `Tampilkan ${hiddenBrandCount} brand lainnya`}
              </Button>
            )}
          </div>
        </>
      )}

      <Separator />

      {/* Availability */}
      <div className="flex flex-col gap-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Ketersediaan
        </p>
        <label className="flex cursor-pointer items-center gap-2.5 text-sm">
          <Checkbox
            checked={stockOnly}
            onCheckedChange={(checked) => setStockOnly(Boolean(checked))}
          />
          <span>Stok tersedia saja</span>
        </label>
      </div>
    </div>
  )

  return (
    <>
      <MarketplaceHeader />
      <main className="mx-auto flex max-w-7xl flex-col gap-12 px-4 pt-6">
        <HeroBento onSelectCategory={(nextCategory) => setCategory(nextCategory)} />

        {/* 2. Shop by Categories Strip (UI Principle #12: Illusion of Completeness) */}
        {categoryCards.length > 0 && (
          <section aria-label="Belanja berdasarkan kategori" className="flex flex-col gap-4">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
                  Belanja per Kategori
                </h2>
                <p className="text-sm text-muted-foreground">
                  Pilih kategori untuk langsung menyaring katalog.
                </p>
              </div>
              {category !== "all" && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCategory("all")}
                >
                  Lihat Semua
                </Button>
              )}
            </div>

            <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2">
              {categoryCards.map((item) => {
                const active = category === item.name
                return (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => {
                      setCategory(active ? "all" : item.name)
                      document.getElementById("katalog")?.scrollIntoView({ behavior: "smooth" })
                    }}
                    className={cn(
                      "group flex w-36 shrink-0 snap-start flex-col items-center gap-2.5 rounded-xl border p-3 text-center transition-colors",
                      active
                        ? "border-primary bg-primary/5"
                        : "border-border bg-card hover:bg-muted/50"
                    )}
                  >
                    <div className="flex size-20 items-center justify-center overflow-hidden rounded-full bg-muted">
                      {item.image ? (
                        <img
                          src={item.image}
                          alt={item.name}
                          className="size-full object-cover transition-transform duration-200 group-hover:scale-105"
                        />
                      ) : (
                        <WatchIcon className="size-7 text-muted-foreground" />
                      )}
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="line-clamp-1 text-xs font-medium">
                        {item.name}
                      </span>
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        {item.count} produk
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          </section>
        )}

        {/* 3. Shop by Brands Carousel */}
        {brands.length > 0 && (
          <section aria-label="Brand unggulan" className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
                Brand Pilihan
              </h2>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  aria-label="Geser brand ke kiri"
                  disabled={!canScrollBrandsLeft}
                  onClick={() => scrollBrands("prev")}
                >
                  <ChevronLeftIcon />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  aria-label="Geser brand ke kanan"
                  disabled={!canScrollBrandsRight}
                  onClick={() => scrollBrands("next")}
                >
                  <ChevronRightIcon />
                </Button>
              </div>
            </div>
            <div
              ref={brandTrackRef}
              onScroll={syncBrandScrollButtons}
              className="flex snap-x snap-proximity gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {brands.map((item) => {
                const active = selectedBrands.includes(item.name)
                return (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => toggleBrand(item.name)}
                    className={cn(
                      "flex min-w-32 shrink-0 snap-start flex-col items-center justify-center gap-0.5 rounded-xl border px-4 py-3 transition-colors",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-foreground hover:bg-muted/50"
                    )}
                  >
                    <span className="text-sm font-semibold tracking-tight">
                      {item.name}
                    </span>
                    <span
                      className={cn(
                        "text-[11px] tabular-nums",
                        active ? "text-primary-foreground/80" : "text-muted-foreground"
                      )}
                    >
                      {item.count} model
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        )}

        {/* 4. Catalog Section with Shopix Sidebar + Grid/List Switcher */}
        <section id="katalog" className="flex flex-col gap-6 scroll-mt-20">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">
                Semua Produk
              </h2>
              <p className="text-sm text-muted-foreground tabular-nums">
                Menampilkan {visible.length} dari {products.length} produk
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Mobile Filter Sheet Trigger */}
              <Sheet open={mobileFilterOpen} onOpenChange={setMobileFilterOpen}>
                <SheetTrigger
                  render={
                    <Button variant="outline" size="sm" className="lg:hidden" />
                  }
                >
                  <SlidersHorizontalIcon data-icon="inline-start" />
                  Filter
                  {hasFilters && (
                    <Badge variant="secondary" className="ml-1 px-1.5 text-[10px]">
                      Aktif
                    </Badge>
                  )}
                </SheetTrigger>
                <SheetContent side="left">
                  <SheetHeader>
                    <SheetTitle>Filter Katalog</SheetTitle>
                    <SheetDescription>
                      Saring produk berdasarkan kategori, brand, dan ketersediaan stok.
                    </SheetDescription>
                  </SheetHeader>
                  <div className="p-4">{filterSidebarContent}</div>
                </SheetContent>
              </Sheet>

              {/* Inline Search using shadcn InputGroup */}
              <div className="w-full sm:w-64">
                <InputGroup>
                  <InputGroupAddon align="inline-start">
                    <SearchIcon />
                  </InputGroupAddon>
                  <InputGroupInput
                    placeholder="Cari model atau brand..."
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </InputGroup>
              </div>

              {/* Sort Select */}
              <Select value={sort} onValueChange={(val) => setSort(String(val))}>
                <SelectTrigger className="w-44">
                  <SelectValue>{SORT_LABELS[sort] ?? "Terbaru"}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="newest">Terbaru</SelectItem>
                    <SelectItem value="price-asc">Harga terendah</SelectItem>
                    <SelectItem value="price-desc">Harga tertinggi</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>

              {/* Grid / List View Switcher */}
              <ToggleGroup
                value={[viewMode]}
                onValueChange={(values) => {
                  const next = values[0]
                  if (next === "grid" || next === "list") setViewMode(next)
                }}
                variant="outline"
                size="sm"
              >
                <ToggleGroupItem value="grid" aria-label="Tampilan grid">
                  <LayoutGridIcon />
                </ToggleGroupItem>
                <ToggleGroupItem value="list" aria-label="Tampilan daftar">
                  <ListIcon />
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
            {/* Desktop Filter Sidebar */}
            <aside className="hidden lg:block">
              <Card className="sticky top-20">
                <CardContent className="p-5">{filterSidebarContent}</CardContent>
              </Card>
            </aside>

            {/* Product Grid / List */}
            <div>
              {loading ? (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {[1, 2, 3, 4, 5, 6].map((item) => (
                    <Card key={item} className="overflow-hidden">
                      <Skeleton className="aspect-square w-full rounded-none" />
                      <CardContent className="flex flex-col gap-2.5 p-4">
                        <Skeleton className="h-3.5 w-20" />
                        <Skeleton className="h-5 w-4/5" />
                        <Skeleton className="h-5 w-1/2" />
                        <Skeleton className="mt-1 h-8 w-full" />
                      </CardContent>
                    </Card>
                  ))}
                </div>
              ) : error ? (
                <Alert variant="destructive">
                  <AlertCircleIcon />
                  <AlertTitle>Katalog gagal dimuat</AlertTitle>
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              ) : visible.length === 0 ? (
                <Card>
                  <CardContent className="p-6">
                    <Empty>
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <WatchIcon />
                        </EmptyMedia>
                        <EmptyTitle>Produk tidak ditemukan</EmptyTitle>
                        <EmptyDescription>
                          Tidak ada jam tangan yang cocok dengan filter atau kata kunci saat ini.
                        </EmptyDescription>
                      </EmptyHeader>
                      {hasFilters && (
                        <EmptyContent>
                          <Button variant="outline" size="sm" onClick={resetFilters}>
                            <RotateCcwIcon data-icon="inline-start" />
                            Reset Semua Filter
                          </Button>
                        </EmptyContent>
                      )}
                    </Empty>
                  </CardContent>
                </Card>
              ) : viewMode === "grid" ? (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {visible.map((product) => {
                    const outOfStock = product.stok < 1
                    const lowStock = product.stok > 0 && product.stok <= 3
                    const justAdded = addedProductId === product.product_id
                    return (
                      <Card
                        key={product.product_id}
                        className="group flex flex-col overflow-hidden transition-shadow hover:shadow-md"
                      >
                        <Link
                          to={`/product/${product.product_id}`}
                          className="relative aspect-square overflow-hidden bg-muted"
                        >
                          {product.gambar_url ? (
                            <img
                              src={product.gambar_url}
                              alt={product.nama_barang}
                              className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                          ) : (
                            <div className="flex size-full items-center justify-center">
                              <WatchIcon className="size-12 text-muted-foreground/60" />
                            </div>
                          )}

                          <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                            {product.kategori && (
                              <Badge variant="secondary" className="bg-background/90 backdrop-blur-xs">
                                {product.kategori}
                              </Badge>
                            )}
                          </div>

                          {outOfStock ? (
                            <Badge variant="destructive" className="absolute right-3 top-3">
                              Habis
                            </Badge>
                          ) : lowStock ? (
                            <Badge variant="outline" className="absolute right-3 top-3 bg-background/90">
                              Sisa {product.stok}
                            </Badge>
                          ) : null}
                        </Link>

                        <CardContent className="flex flex-1 flex-col justify-between gap-3 p-4">
                          <div className="flex flex-col gap-1">
                            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                              {product.brand || "Dewa Jam"}
                            </span>
                            <Link
                              to={`/product/${product.product_id}`}
                              className="line-clamp-2 text-sm font-semibold leading-snug hover:underline"
                            >
                              {product.nama_barang}
                            </Link>
                          </div>

                          <div className="flex flex-col gap-2.5">
                            <p className="text-base font-bold tracking-tight tabular-nums">
                              {currency.format(Number(product.harga))}
                            </p>
                            <Button
                              size="sm"
                              className="w-full"
                              variant={justAdded ? "secondary" : "default"}
                              disabled={outOfStock}
                              onClick={() => handleAddToCart(product)}
                            >
                              {justAdded ? (
                                <>
                                  <CheckIcon data-icon="inline-start" />
                                  Ditambahkan
                                </>
                              ) : (
                                <>
                                  <ShoppingBagIcon data-icon="inline-start" />
                                  {outOfStock ? "Stok Habis" : "Tambah ke Keranjang"}
                                </>
                              )}
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    )
                  })}
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {visible.map((product) => {
                    const outOfStock = product.stok < 1
                    const justAdded = addedProductId === product.product_id
                    return (
                      <Card
                        key={product.product_id}
                        className="overflow-hidden transition-shadow hover:shadow-sm"
                      >
                        <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                          <Link
                            to={`/product/${product.product_id}`}
                            className="relative aspect-square w-full shrink-0 overflow-hidden rounded-lg bg-muted sm:size-28"
                          >
                            {product.gambar_url ? (
                              <img
                                src={product.gambar_url}
                                alt={product.nama_barang}
                                className="size-full object-cover"
                              />
                            ) : (
                              <div className="flex size-full items-center justify-center">
                                <WatchIcon className="size-8 text-muted-foreground/60" />
                              </div>
                            )}
                          </Link>

                          <div className="flex min-w-0 flex-1 flex-col gap-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                {product.brand || "Dewa Jam"}
                              </span>
                              {product.kategori && (
                                <Badge variant="secondary">{product.kategori}</Badge>
                              )}
                              {outOfStock && <Badge variant="destructive">Habis</Badge>}
                            </div>
                            <Link
                              to={`/product/${product.product_id}`}
                              className="truncate text-base font-semibold hover:underline"
                            >
                              {product.nama_barang}
                            </Link>
                            <p className="line-clamp-2 text-sm text-muted-foreground">
                              {product.deskripsi || "Koleksi jam tangan terkurasi Dewa Jam."}
                            </p>
                          </div>

                          <div className="flex shrink-0 flex-row items-center justify-between gap-3 sm:flex-col sm:items-end">
                            <p className="text-lg font-bold tabular-nums">
                              {currency.format(Number(product.harga))}
                            </p>
                            <Button
                              size="sm"
                              variant={justAdded ? "secondary" : "default"}
                              disabled={outOfStock}
                              onClick={() => handleAddToCart(product)}
                            >
                              {justAdded ? (
                                <>
                                  <CheckIcon data-icon="inline-start" />
                                  Ditambahkan
                                </>
                              ) : (
                                <>
                                  <ShoppingBagIcon data-icon="inline-start" />
                                  {outOfStock ? "Stok Habis" : "Tambah"}
                                </>
                              )}
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 5. Trust / Value Proposition Strip (3 Columns ala Shopix) */}
        <section aria-label="Keunggulan layanan" className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardContent className="flex items-start gap-4 p-5">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-foreground">
                <TruckIcon className="size-5" />
              </div>
              <div className="flex flex-col gap-1">
                <p className="font-semibold">Pengiriman & Pickup Butik</p>
                <p className="text-sm text-muted-foreground">
                  Kirim langsung ke alamatmu atau ambil pesanan di cabang Dewa Jam terdekat.
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-start gap-4 p-5">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-foreground">
                <ShieldCheckIcon className="size-5" />
              </div>
              <div className="flex flex-col gap-1">
                <p className="font-semibold">100% Original & Bergaransi</p>
                <p className="text-sm text-muted-foreground">
                  Setiap unit melalui inspeksi kualitas ketat sebelum diserahkan ke pelanggan.
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-start gap-4 p-5">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-foreground">
                <StoreIcon className="size-5" />
              </div>
              <div className="flex flex-col gap-1">
                <p className="font-semibold">Pembayaran Fleksibel</p>
                <p className="text-sm text-muted-foreground">
                  Mendukung Virtual Account, E-Wallet, serta pembayaran langsung di toko.
                </p>
              </div>
            </CardContent>
          </Card>
        </section>
      </main>
      <MarketplaceFooter />
      <CustomerLoginDialog
        open={loginDialog}
        from="/"
        onClose={() => setLoginDialog(false)}
      />
    </>
  )
}
