import { useEffect, useState } from "react"
import { useNavigate } from "react-router"
import {
  CompassIcon,
  HomeIcon,
  MapPinIcon,
  PackageIcon,
  ShoppingBagIcon,
  SparklesIcon,
  UserRoundIcon,
  WatchIcon,
} from "lucide-react"
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command"
import { getMarketplaceProducts, type PosProduct } from "../../lib/api"

const currency = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
})

type StoreCommandSearchProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function StoreCommandSearch({
  open,
  onOpenChange,
}: StoreCommandSearchProps) {
  const navigate = useNavigate()
  const [products, setProducts] = useState<PosProduct[]>([])
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        onOpenChange(!open)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [open, onOpenChange])

  useEffect(() => {
    if (!open || loaded) return
    void getMarketplaceProducts()
      .then((rows) => {
        setProducts(rows)
        setLoaded(true)
      })
      .catch(() => setLoaded(true))
  }, [open, loaded])

  function go(path: string) {
    onOpenChange(false)
    navigate(path)
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Pencarian Katalog Dewa Jam"
      description="Cari jam tangan, brand, kategori, atau buka halaman cepat."
      className="sm:max-w-lg"
    >
      <Command>
        <CommandInput placeholder="Cari jam tangan, brand, atau kategori..." />
        <CommandList>
          <CommandEmpty>Produk atau halaman tidak ditemukan.</CommandEmpty>
          <CommandGroup heading="Navigasi Cepat">
            <CommandItem onSelect={() => go("/")}>
              <HomeIcon />
              <span>Beranda & Katalog</span>
            </CommandItem>
            <CommandItem onSelect={() => go("/advisor")}>
              <SparklesIcon />
              <span>Konsultan Horologi (Sistem Pakar)</span>
            </CommandItem>
            <CommandItem onSelect={() => go("/cart")}>
              <ShoppingBagIcon />
              <span>Keranjang Belanja</span>
            </CommandItem>
            <CommandItem onSelect={() => go("/orders")}>
              <PackageIcon />
              <span>Pesanan Saya</span>
            </CommandItem>
            <CommandItem onSelect={() => go("/profile")}>
              <UserRoundIcon />
              <span>Profil Saya</span>
            </CommandItem>
            <CommandItem onSelect={() => go("/profile/addresses")}>
              <MapPinIcon />
              <span>Alamat Pengiriman</span>
            </CommandItem>
          </CommandGroup>
          {products.length > 0 && (
            <>
              <CommandSeparator />
              <CommandGroup heading="Produk Katalog">
                {products.slice(0, 12).map((product) => (
                  <CommandItem
                    key={product.product_id}
                    value={`${product.nama_barang} ${product.brand ?? ""} ${product.kategori ?? ""}`}
                    onSelect={() => go(`/product/${product.product_id}`)}
                  >
                    <WatchIcon />
                    <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
                      <span className="truncate">{product.nama_barang}</span>
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                        {currency.format(Number(product.harga))}
                      </span>
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}
          <CommandSeparator />
          <CommandGroup heading="Bantuan Memilih">
            <CommandItem onSelect={() => go("/advisor")}>
              <CompassIcon />
              <span>Rekomendasi jam berdasarkan acara & anggaran</span>
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  )
}
