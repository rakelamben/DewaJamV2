import { Link, useLocation } from "react-router"
import { MapPinIcon, PackageIcon, UserRoundIcon } from "lucide-react"
import { Button } from "@/components/ui/button"

const ACCOUNT_LINKS = [
  { label: "Profil Saya", path: "/profile", icon: UserRoundIcon },
  { label: "Alamat Pengiriman", path: "/profile/addresses", icon: MapPinIcon },
  { label: "Pesanan Saya", path: "/orders", icon: PackageIcon },
]

export function AccountNav() {
  const { pathname } = useLocation()

  return (
    <nav aria-label="Navigasi akun" className="mb-6 flex flex-wrap gap-2 border-b pb-4">
      {ACCOUNT_LINKS.map((item) => {
        const Icon = item.icon
        const active =
          item.path === "/profile"
            ? pathname === "/profile"
            : pathname === item.path || pathname.startsWith(`${item.path}/`)
        return (
          <Button
            key={item.path}
            size="sm"
            variant={active ? "default" : "outline"}
            render={<Link to={item.path} />}
          >
            <Icon data-icon="inline-start" />
            {item.label}
          </Button>
        )
      })}
    </nav>
  )
}
