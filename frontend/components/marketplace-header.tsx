import { useEffect, useRef, useState } from "react"
import { Link, NavLink, useNavigate } from "react-router"
import {
  LogInIcon,
  LogOutIcon,
  MapPinIcon,
  MenuIcon,
  PackageIcon,
  SearchIcon,
  ShieldCheckIcon,
  ShoppingBagIcon,
  SparklesIcon,
  StoreIcon,
  UserRoundIcon,
  WatchIcon,
} from "lucide-react"
import { cn } from "cn"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { useMarketplaceCart } from "../src/lib/marketplace"
import { useCustomerAuth } from "../src/auth/CustomerAuthContext"
import { CustomerLoginDialog } from "./customer-login-dialog"
import { StoreCommandSearch } from "./storefront/store-command-search"
import { ThemeToggle } from "./storefront/theme-toggle"

function initials(name?: string | null) {
  if (!name) return "DJ"
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("")
}

export function MarketplaceHeader() {
  const navigate = useNavigate()
  const { count } = useMarketplaceCart()
  const { profile, signOut } = useCustomerAuth()
  const [loginDialog, setLoginDialog] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [cartPop, setCartPop] = useState(false)
  const prevCountRef = useRef(count)

  // UI Principle #15 (Change blindness): subtle one-shot pop on cart count increase
  useEffect(() => {
    if (count > prevCountRef.current) {
      setCartPop(true)
      const timer = window.setTimeout(() => setCartPop(false), 220)
      prevCountRef.current = count
      return () => window.clearTimeout(timer)
    }
    prevCountRef.current = count
  }, [count])

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      "text-sm font-medium transition-colors",
      isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground"
    )

  return (
    <>
      {/* Sticky Main Navigation */}
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur-md print:hidden">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-6">
            {/* Mobile Sheet Menu */}
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="md:hidden"
                    aria-label="Buka menu navigasi"
                  />
                }
              >
                <MenuIcon />
              </SheetTrigger>
              <SheetContent side="left">
                <SheetHeader>
                  <SheetTitle className="flex items-center gap-2">
                    <WatchIcon className="size-4" />
                    Dewa Jam
                  </SheetTitle>
                  <SheetDescription>
                    Navigasi katalog dan akun pelanggan.
                  </SheetDescription>
                </SheetHeader>
                <div className="flex flex-col gap-2 p-4">
                  <Button
                    variant="ghost"
                    className="justify-start"
                    onClick={() => {
                      setMobileOpen(false)
                      navigate("/")
                    }}
                  >
                    Katalog Produk
                  </Button>
                  <Button
                    variant="ghost"
                    className="justify-start"
                    onClick={() => {
                      setMobileOpen(false)
                      navigate("/advisor")
                    }}
                  >
                    <SparklesIcon data-icon="inline-start" />
                    Konsultan Horologi
                  </Button>
                  <Separator className="my-2" />
                  {profile ? (
                    <>
                      <Button
                        variant="ghost"
                        className="justify-start"
                        onClick={() => {
                          setMobileOpen(false)
                          navigate("/profile")
                        }}
                      >
                        <UserRoundIcon data-icon="inline-start" />
                        Profil ({profile.nama})
                      </Button>
                      <Button
                        variant="ghost"
                        className="justify-start"
                        onClick={() => {
                          setMobileOpen(false)
                          navigate("/profile/addresses")
                        }}
                      >
                        <MapPinIcon data-icon="inline-start" />
                        Alamat Pengiriman
                      </Button>
                      <Button
                        variant="ghost"
                        className="justify-start"
                        onClick={() => {
                          setMobileOpen(false)
                          navigate("/orders")
                        }}
                      >
                        <PackageIcon data-icon="inline-start" />
                        Pesanan Saya
                      </Button>
                      <Button
                        variant="ghost"
                        className="justify-start text-destructive"
                        onClick={() => {
                          setMobileOpen(false)
                          void signOut().then(() => navigate("/"))
                        }}
                      >
                        <LogOutIcon data-icon="inline-start" />
                        Keluar
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setMobileOpen(false)
                          navigate("/login")
                        }}
                      >
                        Masuk
                      </Button>
                      <Button
                        onClick={() => {
                          setMobileOpen(false)
                          navigate("/signup")
                        }}
                      >
                        Daftar Akun
                      </Button>
                    </>
                  )}
                </div>
              </SheetContent>
            </Sheet>

            {/* Brand */}
            <Link to="/" className="flex items-center gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <WatchIcon className="size-4" />
              </span>
              <span className="text-base font-semibold tracking-tight sm:text-lg">
                Dewa Jam
              </span>
            </Link>

            {/* Desktop Nav */}
            <nav className="hidden items-center gap-5 md:flex">
              <NavLink to="/" end className={navLinkClass}>
                Katalog
              </NavLink>
              <NavLink to="/advisor" className={navLinkClass}>
                Konsultan Horologi
              </NavLink>
              {profile && (
                <NavLink to="/orders" className={navLinkClass}>
                  Pesanan
                </NavLink>
              )}
            </nav>
          </div>

          {/* Right Utilities: Command Search, Theme Toggle, Cart, Profile */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="hidden w-52 justify-between text-muted-foreground lg:inline-flex"
              onClick={() => setSearchOpen(true)}
            >
              <span className="inline-flex items-center gap-2">
                <SearchIcon className="size-3.5" />
                Cari produk...
              </span>
              <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                ⌘K
              </kbd>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="lg:hidden"
              aria-label="Cari produk"
              onClick={() => setSearchOpen(true)}
            >
              <SearchIcon />
            </Button>

            <ThemeToggle />

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="relative"
              aria-label="Keranjang belanja"
              onClick={() => (profile ? navigate("/cart") : setLoginDialog(true))}
            >
              <ShoppingBagIcon data-icon="inline-start" />
              <span className="hidden sm:inline">Keranjang</span>
              {profile && count > 0 && (
                <Badge
                  variant="default"
                  className={cn(
                    "ml-0.5 h-5 min-w-5 justify-center px-1.5 text-[10px] tabular-nums transition-transform duration-200",
                    cartPop && "scale-115"
                  )}
                  aria-live="polite"
                >
                  {count}
                </Badge>
              )}
            </Button>

            {profile ? (
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="sm"
                      className="gap-2 px-1.5"
                      aria-label="Menu akun"
                    />
                  }
                >
                  <Avatar className="size-7">
                    <AvatarFallback className="text-xs font-medium">
                      {initials(profile.nama)}
                    </AvatarFallback>
                  </Avatar>
                  <span className="hidden max-w-24 truncate text-sm font-medium sm:inline">
                    {profile.nama}
                  </span>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuGroup>
                    <DropdownMenuLabel className="flex flex-col gap-0.5">
                      <span className="truncate font-medium text-foreground">
                        {profile.nama}
                      </span>
                      <span className="truncate text-xs font-normal text-muted-foreground">
                        {profile.email ?? profile.no_hp}
                      </span>
                    </DropdownMenuLabel>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuItem onClick={() => navigate("/profile")}>
                      <UserRoundIcon />
                      Profil Saya
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => navigate("/profile/addresses")}>
                      <MapPinIcon />
                      Alamat Pengiriman
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => navigate("/orders")}>
                      <PackageIcon />
                      Pesanan Saya
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => void signOut().then(() => navigate("/"))}
                    >
                      <LogOutIcon />
                      Keluar
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <div className="hidden items-center gap-1.5 sm:flex">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate("/login")}
                >
                  <LogInIcon data-icon="inline-start" />
                  Masuk
                </Button>
                <Button size="sm" onClick={() => navigate("/signup")}>
                  Daftar
                </Button>
              </div>
            )}
          </div>
        </div>
      </header>

      <StoreCommandSearch open={searchOpen} onOpenChange={setSearchOpen} />
      <CustomerLoginDialog
        open={loginDialog}
        from="/cart"
        onClose={() => setLoginDialog(false)}
      />
    </>
  )
}

export function MarketplaceFooter() {
  return (
    <footer className="mt-20 border-t bg-muted/30 print:hidden">
      <div className="mx-auto max-w-7xl px-4 py-12">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <WatchIcon className="size-4" />
              </span>
              <span className="text-base font-semibold tracking-tight">
                Dewa Jam
              </span>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Butik horologi modern dengan kurasi jam tangan mekanikal, klasik,
              luxury, hingga smartwatch resmi.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 text-sm">
            <p className="font-semibold text-foreground">Jelajahi</p>
            <Link to="/" className="w-fit text-muted-foreground transition hover:text-foreground">
              Katalog Produk
            </Link>
            <Link to="/advisor" className="w-fit text-muted-foreground transition hover:text-foreground">
              Konsultan Horologi (ES)
            </Link>
            <Link to="/cart" className="w-fit text-muted-foreground transition hover:text-foreground">
              Keranjang Belanja
            </Link>
          </div>

          <div className="flex flex-col gap-2.5 text-sm">
            <p className="font-semibold text-foreground">Akun & Pesanan</p>
            <Link to="/profile" className="w-fit text-muted-foreground transition hover:text-foreground">
              Profil Pelanggan
            </Link>
            <Link to="/profile/addresses" className="w-fit text-muted-foreground transition hover:text-foreground">
              Daftar Alamat
            </Link>
            <Link to="/orders" className="w-fit text-muted-foreground transition hover:text-foreground">
              Riwayat Pesanan
            </Link>
          </div>

          <div className="flex flex-col gap-2.5 text-sm text-muted-foreground">
            <p className="font-semibold text-foreground">Jaminan Layanan</p>
            <p className="flex items-center gap-2">
              <ShieldCheckIcon className="size-4 shrink-0 text-foreground" />
              100% Produk Original & Bergaransi
            </p>
            <p className="flex items-center gap-2">
              <StoreIcon className="size-4 shrink-0 text-foreground" />
              Opsi Pickup di Butik & Delivery
            </p>
            <p className="flex items-center gap-2">
              <SparklesIcon className="size-4 shrink-0 text-foreground" />
              Rekomendasi Personal Sistem Pakar
            </p>
          </div>
        </div>

        <Separator className="my-8" />

        <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-muted-foreground">
          <p>© {new Date().getFullYear()} Dewa Jam. Hak cipta dilindungi.</p>
          <p>Pembayaran aman: Virtual Account, E-Wallet & Bayar di Toko</p>
        </div>
      </div>
    </footer>
  )
}
