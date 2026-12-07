import { useCallback, useEffect, useMemo, useState } from "react"
import { ActivityIcon, RefreshCwIcon, SearchIcon, XIcon } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "cn"
import {
  formatActionLabel,
  formatModuleLabel,
  formatRoleLabel,
  formatStatusLabel,
  getModuleBadgeClass,
  getRoleTone,
  getStatusBadgeClass,
} from "../../../lib/formatters"
import { getActivityLogs, type ActivityLog } from "../../../lib/api"
import { useAuth } from "../../auth/AuthContext"

export default function ActivityLogsPage() {
  const { session, can } = useAuth()
  const canView = can("oas.activity_logs.view")

  const [logs, setLogs] = useState<ActivityLog[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<"all" | "success" | "failed">("all")

  const load = useCallback(async () => {
    if (!session?.access_token || !canView) return
    setLoading(true)
    try {
      setLogs(await getActivityLogs(session.access_token, { limit: 200 }))
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Activity log gagal dimuat."
      )
    } finally {
      setLoading(false)
    }
  }, [session?.access_token, canView])

  useEffect(() => {
    void load()
  }, [load])

  const filteredLogs = useMemo(() => {
    const q = search.toLowerCase().trim()
    return logs.filter((log) => {
      if (statusFilter !== "all" && log.status !== statusFilter) return false
      if (!q) return true
      return [
        log.description,
        formatModuleLabel(log.module),
        formatActionLabel(log.action),
        formatRoleLabel(log.actor_role),
      ].some((field) => field.toLowerCase().includes(q))
    })
  }, [logs, statusFilter, search])

  if (!canView) return null

  return (
    <main className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Activity Log</h1>
          <p className="text-sm text-muted-foreground">
            Jejak audit aktivitas penting lintas modul internal.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-10 px-4"
          onClick={() => void load()}
          disabled={loading}
        >
          <RefreshCwIcon
            data-icon="inline-start"
            className={loading ? "animate-spin" : undefined}
          />
          Refresh
        </Button>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2">
              <span>Aktivitas Terbaru</span>
              <Badge variant="secondary" className="tabular-nums">
                {filteredLogs.length}
              </Badge>
            </CardTitle>

            <div className="w-full sm:w-72">
              <InputGroup className="h-10">
                <InputGroupAddon align="inline-start">
                  <SearchIcon />
                </InputGroupAddon>
                <InputGroupInput
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Cari modul, aksi, atau deskripsi..."
                  aria-label="Cari activity log"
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

          <ToggleGroup
            value={[statusFilter]}
            onValueChange={(values) => {
              const next = values.find((v) => v !== statusFilter) ?? values[0]
              if (next) setStatusFilter(next as typeof statusFilter)
            }}
            variant="outline"
            className="flex flex-wrap gap-1.5"
          >
            <ToggleGroupItem value="all" className="h-9 px-3.5 text-sm">
              Semua Status
            </ToggleGroupItem>
            <ToggleGroupItem value="success" className="h-9 px-3.5 text-sm">
              Berhasil
            </ToggleGroupItem>
            <ToggleGroupItem value="failed" className="h-9 px-3.5 text-sm">
              Gagal
            </ToggleGroupItem>
          </ToggleGroup>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="flex flex-col gap-3">
              {[1, 2, 3, 4].map((idx) => (
                <Skeleton key={idx} className="h-12 w-full" />
              ))}
            </div>
          ) : filteredLogs.length === 0 ? (
            <Empty className="border-0 py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ActivityIcon />
                </EmptyMedia>
                <EmptyTitle>Belum ada aktivitas</EmptyTitle>
                <EmptyDescription>
                  {search || statusFilter !== "all"
                    ? "Coba ubah filter status atau kata kunci pencarian."
                    : "Riwayat aktivitas sistem akan tercatat di sini."}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Waktu</TableHead>
                    <TableHead>Modul</TableHead>
                    <TableHead>Aksi</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Deskripsi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredLogs.map((log) => (
                    <TableRow key={log.activity_id}>
                      <TableCell className="whitespace-nowrap tabular-nums text-xs text-muted-foreground">
                        {new Date(log.created_at).toLocaleString("id-ID")}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={cn(
                            "font-medium",
                            getModuleBadgeClass(log.module)
                          )}
                        >
                          {formatModuleLabel(log.module)}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-medium">
                        {formatActionLabel(log.action)}
                      </TableCell>
                      <TableCell>
                        {log.actor_role ? (
                          <Badge
                            variant="outline"
                            className={cn(
                              "font-medium",
                              getRoleTone(log.actor_role).badge
                            )}
                          >
                            {formatRoleLabel(log.actor_role)}
                          </Badge>
                        ) : (
                          "-"
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={cn(
                            "font-medium",
                            getStatusBadgeClass(log.status)
                          )}
                        >
                          {formatStatusLabel(log.status)}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-md">{log.description}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </main>
  )
}
