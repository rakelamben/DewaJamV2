import { useCallback, useEffect, useMemo, useState } from "react"
import {
  AlertTriangleIcon,
  CheckIcon,
  DatabaseZapIcon,
  MinusIcon,
  RefreshCwIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  getAdminRbacMatrix,
  syncAdminRbacToDb,
  type AdminRbacMatrix,
} from "../../../../lib/admin-api"
import { formatRoleLabel, getRoleTone } from "../../../../lib/formatters"
import { useAuth } from "../../../auth/AuthContext"

const ROLE_ORDER = ["admin", "executive", "manager", "staf_operasional", "staf_gudang"]

const MODULE_LABELS: Record<string, string> = {
  all: "Semua Modul",
  core: "Core & IAM",
  tps: "TPS (Transaksi)",
  oas: "OAS (Kolaborasi)",
  kms: "KMS (Pengetahuan)",
  mis: "MIS (Pelaporan)",
  dss: "DSS (Keputusan)",
  es: "ES (Sistem Pakar)",
  eis: "EIS (Eksekutif)",
}

export default function AdminRbacPage() {
  const { session } = useAuth()
  const [data, setData] = useState<AdminRbacMatrix | null>(null)
  const [moduleFilter, setModuleFilter] = useState("all")
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!session?.access_token) return
    setLoading(true)
    setError(null)
    try {
      setData(await getAdminRbacMatrix(session.access_token))
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal memuat matriks RBAC."
      setError(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }, [session?.access_token])

  useEffect(() => {
    void load()
  }, [load])

  async function handleSyncDb() {
    if (!session?.access_token) return
    setSyncing(true)
    try {
      const res = await syncAdminRbacToDb(session.access_token)
      toast.success(
        `Berhasil menyinkronkan ${res.capabilities_synced} capability dan ${res.role_mappings_synced} pemetaan role.`
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyinkronkan RBAC.")
    } finally {
      setSyncing(false)
    }
  }

  const rows = useMemo(() => {
    if (!data) return []
    const entries = Object.entries(data.modules).filter(
      ([mod]) => moduleFilter === "all" || mod === moduleFilter
    )
    return entries.flatMap(([mod, caps]) => caps.map((c) => ({ ...c, module: mod })))
  }, [data, moduleFilter])

  const roleSetMap = useMemo(() => {
    const out: Record<string, Set<string>> = {}
    if (!data) return out
    for (const r of ROLE_ORDER) {
      out[r] = new Set(data.roles[r] ?? [])
    }
    return out
  }, [data])

  return (
    <main className="grid gap-6 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-5">
        <div className="max-w-2xl space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">
            Matriks Hak Akses &amp; RBAC Governance
          </h1>
          <p className="text-sm text-muted-foreground">
            Perbandingan pemisahan tugas (*Separation of Duties*) lintas 5 role internal dari{" "}
            <code className="text-xs">permissions.py</code> beserta sinkronisasi ke tabel referensi database.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={moduleFilter} onValueChange={(v) => v && setModuleFilter(v)}>
            <SelectTrigger className="h-9 w-44">
              <SelectValue>{MODULE_LABELS[moduleFilter] ?? moduleFilter}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {Object.entries(MODULE_LABELS).map(([k, label]) => (
                  <SelectItem key={k} value={k}>
                    {label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>

          <Button variant="outline" onClick={() => void load()} disabled={loading}>
            <RefreshCwIcon data-icon="inline-start" className={loading ? "animate-spin" : ""} />
            Refresh
          </Button>
          <Button onClick={() => void handleSyncDb()} disabled={syncing}>
            <DatabaseZapIcon data-icon="inline-start" />
            {syncing ? "Menyinkronkan..." : "Sinkronkan ke Database"}
          </Button>
        </div>
      </header>

      {loading && !data ? (
        <Card>
          <CardContent className="grid gap-3 pt-6">
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-64 w-full" />
          </CardContent>
        </Card>
      ) : error ? (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle>Gagal Memuat Matriks RBAC</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-base">
              Katalog Capability ({rows.length} dari {data?.total_capabilities ?? 0})
            </CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Modul</TableHead>
                  <TableHead>Capability &amp; Deskripsi</TableHead>
                  {ROLE_ORDER.map((r) => (
                    <TableHead key={r} className="text-center">
                      <Badge variant="outline" className={getRoleTone(r).badge}>
                        {formatRoleLabel(r)}
                      </Badge>
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((cap) => (
                  <TableRow key={cap.code}>
                    <TableCell className="text-xs font-medium uppercase text-muted-foreground">
                      {cap.module}
                    </TableCell>
                    <TableCell>
                      <p className="font-medium">{cap.name}</p>
                      <p className="text-xs text-muted-foreground">
                        <code className="mr-1.5 text-[11px]">{cap.code}</code> · {cap.description}
                      </p>
                    </TableCell>
                    {ROLE_ORDER.map((r) => {
                      const has = roleSetMap[r]?.has(cap.code)
                      return (
                        <TableCell key={r} className="text-center">
                          {has ? (
                            <span className="inline-flex size-6 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                              <CheckIcon className="size-3.5" />
                            </span>
                          ) : (
                            <span className="inline-flex size-6 items-center justify-center text-muted-foreground/40">
                              <MinusIcon className="size-3.5" />
                            </span>
                          )}
                        </TableCell>
                      )
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </main>
  )
}
