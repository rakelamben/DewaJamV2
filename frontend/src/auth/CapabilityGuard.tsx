import type { ReactNode } from "react"
import { Link } from "react-router"
import { ShieldAlert } from "lucide-react"
import { useAuth } from "./AuthContext"
import { getInternalHomePath } from "@/src/config/navigation"
import { formatRoleLabel } from "@/lib/formatters"
import { Button } from "@/components/ui/button"

type CapabilityGuardProps = {
  capability: string
  children: ReactNode
}

export function CapabilityGuard({ capability, children }: CapabilityGuardProps) {
  const { profile, loading, can } = useAuth()

  if (loading || !profile) {
    return null
  }

  if (!can(capability)) {
    const homePath = getInternalHomePath(profile.role)
    return (
      <main className="grid min-h-[60vh] place-items-center p-6">
        <div className="flex max-w-md flex-col items-center gap-3 rounded-xl border bg-card p-8 text-center shadow-xs">
          <ShieldAlert className="size-10 text-destructive" />
          <h1 className="text-xl font-semibold">403 — Akses Ditolak</h1>
          <p className="text-sm text-muted-foreground">
            Role <span className="font-medium text-foreground">{formatRoleLabel(profile.role)}</span> tidak memiliki izin untuk mengakses halaman ini.
          </p>
          <Button className="mt-2" render={<Link to={homePath} />}>
            Kembali ke Beranda
          </Button>
        </div>
      </main>
    )
  }

  return <>{children}</>
}
