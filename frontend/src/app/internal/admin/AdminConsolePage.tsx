import { useCallback, useEffect, useState } from "react"
import { Link } from "react-router"
import {
  ActivityIcon,
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckCircle2Icon,
  DatabaseZapIcon,
  GitPullRequestIcon,
  RefreshCwIcon,
  ServerIcon,
  ShieldCheckIcon,
  UsersIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "cn"
import { getAdminSystemOverview, type AdminSystemOverview } from "../../../../lib/admin-api"
import { syncEisEtl } from "../../../../lib/eis-api"
import {
  formatActionLabel,
  formatModuleLabel,
  formatRoleLabel,
  formatStatusLabel,
  getRoleTone,
  getStatusBadgeClass,
} from "../../../../lib/formatters"
import { syncMisData } from "../../../../lib/api"
import { useAuth } from "../../../auth/AuthContext"

export default function AdminConsolePage() {
  const { session, can } = useAuth()
  const [data, setData] = useState<AdminSystemOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [syncingMis, setSyncingMis] = useState(false)
  const [syncingEis, setSyncingEis] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!session?.access_token) return
    setLoading(true)
    setError(null)
    try {
      setData(await getAdminSystemOverview(session.access_token))
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal memuat System Console."
      setError(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }, [session?.access_token])

  useEffect(() => {
    void load()
  }, [load])

  async function handleSyncMis() {
    if (!session?.access_token) return
    setSyncingMis(true)
    try {
      await syncMisData(session.access_token)
      toast.success("Sinkronisasi ringkasan MIS selesai.")
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sinkronisasi MIS gagal.")
    } finally {
      setSyncingMis(false)
    }
  }

  async function handleSyncEis() {
    if (!session?.access_token) return
    setSyncingEis(true)
    try {
      await syncEisEtl(session.access_token, {
        run_kpi_refresh: true,
        run_exception_scan: true,
        run_rfm_snapshot: true,
      })
      toast.success("Sinkronisasi ETL EIS, KPI, dan Exception selesai.")
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sinkronisasi ETL EIS gagal.")
    } finally {
      setSyncingEis(false)
    }
  }

  const healthyCount = (data?.schemas ?? []).filter((s) => s.healthy).length
  const totalSchemas = (data?.schemas ?? []).length || 7

  return (
    <main className="grid gap-6 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-5">
        <div className="max-w-2xl space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
              System Admin Console
            </h1>
            <Badge
              variant="outline"
              className="border-rose-500/35 bg-rose-500/15 text-rose-800 dark:text-rose-300"
            >
              IT Governance &amp; IAM
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Pusat tata kelola sistem Dewa Jam: manajemen akun &amp; role internal, matriks RBAC,
            kesehatan 7 skema database, pemeliharaan pipeline MIS/EIS, dan audit log.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => void load()} disabled={loading}>
            <RefreshCwIcon data-icon="inline-start" className={cn(loading && "animate-spin")} />
            Refresh
          </Button>
          {can("core.users.manage") && (
            <Button render={<Link to="/internal/admin/users" />}>
              <UsersIcon data-icon="inline-start" />
              Kelola Akun &amp; Role
            </Button>
          )}
        </div>
      </header>

      {loading && !data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i}>
              <CardContent className="grid gap-2 pt-6">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-7 w-24" />
                <Skeleton className="h-3 w-36" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : error ? (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle>Gagal Memuat System Console</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-4">
            <span>{error}</span>
            <Button type="button" size="sm" variant="outline" onClick={() => void load()}>
              Coba Lagi
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Akun Internal Aktif</CardDescription>
                <CardTitle className="text-2xl tabular-nums">
                  {data?.accounts.active ?? 0} / {data?.accounts.total ?? 0}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground tabular-nums">
                {data?.accounts.disabled ?? 0} akun nonaktif / belum terhubung Auth
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Kesehatan Skema Database</CardDescription>
                <CardTitle className="text-2xl tabular-nums">
                  {healthyCount} / {totalSchemas} Sehat
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Core, TPS, OAS, KMS, MIS, ISS, EIS
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Pipeline Data MIS &amp; EIS</CardDescription>
                <CardTitle className="text-lg tabular-nums">
                  {data?.pipelines.eis_latest_etl
                    ? formatStatusLabel(data.pipelines.eis_latest_etl.status)
                    : "Belum Sinkron"}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground tabular-nums">
                MIS terbaru: {data?.pipelines.mis_latest?.summary_date ?? "-"}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Antrean &amp; Kegagalan Workflow</CardDescription>
                <CardTitle className="text-2xl tabular-nums">
                  {data?.workflows.pending_count ?? 0} Pending · {data?.workflows.failed_count ?? 0} Gagal
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Button size="sm" variant="ghost" render={<Link to="/internal/oas/workflows" />}>
                  Buka Workflow Override
                  <ArrowRightIcon data-icon="inline-end" />
                </Button>
              </CardContent>
            </Card>
          </section>

          <section className="grid gap-6 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <DatabaseZapIcon className="size-4" />
                  Pemeliharaan Pipeline Data
                </CardTitle>
                <CardDescription>
                  Jalankan sinkronisasi manual bila ada koreksi transaksi atau backfill data mart.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 text-sm">
                <div className="rounded-lg border bg-muted/20 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">MIS Summary Sync</span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {data?.pipelines.mis_latest?.summary_date ?? "-"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Menghitung ulang agregasi harian &amp; produk dari TPS ke MIS.
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-3 w-full"
                    onClick={() => void handleSyncMis()}
                    disabled={syncingMis}
                  >
                    {syncingMis ? "Menyinkronkan MIS..." : "Sinkronkan MIS Sekarang"}
                  </Button>
                </div>

                <div className="rounded-lg border bg-muted/20 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">EIS ETL Data Mart</span>
                    {data?.pipelines.eis_latest_etl && (
                      <Badge
                        variant="outline"
                        className={getStatusBadgeClass(data.pipelines.eis_latest_etl.status)}
                      >
                        {formatStatusLabel(data.pipelines.eis_latest_etl.status)}
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                    ETL terakhir:{" "}
                    {data?.pipelines.eis_latest_etl?.finished_at
                      ? new Date(data.pipelines.eis_latest_etl.finished_at).toLocaleString("id-ID")
                      : "Belum pernah"}
                  </p>
                  <Button
                    size="sm"
                    className="mt-3 w-full"
                    onClick={() => void handleSyncEis()}
                    disabled={syncingEis}
                  >
                    {syncingEis ? "Menyinkronkan EIS..." : "Jalankan ETL EIS Sekarang"}
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <ServerIcon className="size-4" />
                  Status 7 Skema Database
                </CardTitle>
                <CardDescription>
                  Verifikasi konektivitas PostgREST ke seluruh skema modular.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-2 text-sm">
                {(data?.schemas ?? []).map((sc) => (
                  <div
                    key={sc.schema}
                    className="flex items-center justify-between rounded-md border px-3 py-2"
                  >
                    <div>
                      <p className="font-medium">{sc.label}</p>
                      <p className="font-mono text-xs text-muted-foreground">{sc.schema}</p>
                    </div>
                    <Badge
                      variant="outline"
                      className={
                        sc.healthy
                          ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                          : "border-rose-500/35 bg-rose-500/15 text-rose-800 dark:text-rose-300"
                      }
                    >
                      <CheckCircle2Icon className="mr-1 size-3" />
                      {sc.healthy ? "Terhubung" : "Gangguan"}
                    </Badge>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShieldCheckIcon className="size-4" />
                  Pintasan Tata Kelola Sistem
                </CardTitle>
                <CardDescription>
                  Akses cepat manajemen akun, keamanan RBAC, master data, dan audit.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-2">
                <Button variant="outline" className="justify-between" render={<Link to="/internal/admin/users" />}>
                  <span>Manajemen Akun &amp; Role (IAM)</span>
                  <ArrowRightIcon data-icon="inline-end" />
                </Button>
                <Button variant="outline" className="justify-between" render={<Link to="/internal/admin/rbac" />}>
                  <span>Matriks RBAC &amp; Sync Katalog</span>
                  <ArrowRightIcon data-icon="inline-end" />
                </Button>
                <Button variant="outline" className="justify-between" render={<Link to="/internal/oas/activity-logs" />}>
                  <span>Audit Activity Log Lengkap</span>
                  <ArrowRightIcon data-icon="inline-end" />
                </Button>
                <Button variant="outline" className="justify-between" render={<Link to="/internal/tps/stores" />}>
                  <span>Master Store &amp; Cabang</span>
                  <ArrowRightIcon data-icon="inline-end" />
                </Button>
                <Button variant="outline" className="justify-between" render={<Link to="/internal/es" />}>
                  <span>Rule Base Sistem Pakar</span>
                  <ArrowRightIcon data-icon="inline-end" />
                </Button>
                <Button variant="outline" className="justify-between" render={<Link to="/internal/oas/workflows" />}>
                  <span className="flex items-center gap-1.5">
                    <GitPullRequestIcon className="size-4" />
                    Break-Glass Workflow Approval
                  </span>
                  <ArrowRightIcon data-icon="inline-end" />
                </Button>
              </CardContent>
            </Card>
          </section>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <ActivityIcon className="size-4" />
                  Jejak Audit Aktivitas Terbaru
                </CardTitle>
                <CardDescription>10 aktivitas terakhir lintas seluruh modul.</CardDescription>
              </div>
              <Button size="sm" variant="ghost" render={<Link to="/internal/oas/activity-logs" />}>
                Lihat Semua
                <ArrowRightIcon data-icon="inline-end" />
              </Button>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Waktu</TableHead>
                    <TableHead>Aktor</TableHead>
                    <TableHead>Modul</TableHead>
                    <TableHead>Aksi</TableHead>
                    <TableHead>Deskripsi</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data?.recent_logs ?? []).map((log) => (
                    <TableRow key={log.log_id}>
                      <TableCell className="text-xs text-muted-foreground tabular-nums">
                        {new Date(log.created_at).toLocaleString("id-ID")}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium">{log.actor_name ?? "Sistem"}</span>
                          {log.actor_role && (
                            <Badge variant="outline" className={getRoleTone(log.actor_role).badge}>
                              {formatRoleLabel(log.actor_role)}
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>{formatModuleLabel(log.module)}</TableCell>
                      <TableCell>{formatActionLabel(log.action)}</TableCell>
                      <TableCell className="max-w-md truncate text-sm text-muted-foreground">
                        {log.description ?? "-"}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={getStatusBadgeClass(log.status)}>
                          {formatStatusLabel(log.status)}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </main>
  )
}
