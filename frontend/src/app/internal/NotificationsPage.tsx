import { useCallback, useEffect, useMemo, useState } from "react"
import { Link } from "react-router"
import {
  ArrowUpRightIcon,
  BellIcon,
  CheckCheckIcon,
  RefreshCwIcon,
} from "lucide-react"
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
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "cn"
import { formatSeverityLabel } from "../../../lib/formatters"
import {
  getInternalNotifications,
  markAllInternalNotificationsRead,
  markInternalNotificationRead,
  type InternalNotification,
} from "../../../lib/api"
import { useAuth } from "../../auth/AuthContext"

function resolveTargetLink(
  referenceTable: string | null,
  can: (cap: string) => boolean
): { to: string; label: string } | null {
  if (!referenceTable) return null
  const table = referenceTable.toLowerCase()
  if (table.includes("workflow") && can("oas.workflows.view")) {
    return { to: "/internal/oas/workflows", label: "Buka Workflow" }
  }
  if (table.includes("correspondence") && can("oas.correspondence.view")) {
    return { to: "/internal/oas/correspondence", label: "Buka Persuratan" }
  }
  if (table.includes("transaction") && can("tps.pos.view")) {
    return { to: "/internal/tps/pos/sales", label: "Lihat Sales Harian" }
  }
  if (table.includes("stock_movement") && can("tps.warehouse.view")) {
    return { to: "/internal/tps/warehouse", label: "Buka Warehouse" }
  }
  return null
}

function severityBadgeVariant(
  severity: InternalNotification["severity"]
): "default" | "secondary" | "destructive" | "outline" {
  if (severity === "critical") return "destructive"
  if (severity === "warning") return "default"
  if (severity === "success") return "secondary"
  return "outline"
}

export default function NotificationsPage() {
  const { session, can } = useAuth()
  const [items, setItems] = useState<InternalNotification[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<"all" | "unread">("all")

  const syncHeaderBadge = (nextItems: InternalNotification[]) => {
    const unreadCount = nextItems.filter((entry) => !entry.is_read).length
    window.dispatchEvent(
      new CustomEvent("internal-notifications-updated", {
        detail: { unreadCount },
      })
    )
  }

  const load = useCallback(async () => {
    if (!session?.access_token) return
    setLoading(true)
    try {
      const data = await getInternalNotifications(session.access_token)
      setItems(data)
      syncHeaderBadge(data)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Notifikasi gagal dimuat."
      )
    } finally {
      setLoading(false)
    }
  }, [session?.access_token])

  useEffect(() => {
    void load()
  }, [load])

  async function markRead(item: InternalNotification) {
    if (!session?.access_token || item.is_read) return
    try {
      await markInternalNotificationRead(
        session.access_token,
        item.notification_id
      )
      setItems((current) => {
        const next = current.map((entry) =>
          entry.notification_id === item.notification_id
            ? { ...entry, is_read: true, read_at: new Date().toISOString() }
            : entry
        )
        syncHeaderBadge(next)
        return next
      })
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Notifikasi gagal diperbarui."
      )
    }
  }

  async function markAllRead() {
    if (!session?.access_token) return
    try {
      await markAllInternalNotificationsRead(session.access_token)
      setItems((current) => {
        const next = current.map((item) => ({
          ...item,
          is_read: true,
          read_at: new Date().toISOString(),
        }))
        syncHeaderBadge(next)
        return next
      })
      toast.success("Semua notifikasi ditandai sudah dibaca.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Notifikasi gagal diperbarui."
      )
    }
  }

  const unreadCount = useMemo(
    () => items.filter((item) => !item.is_read).length,
    [items]
  )

  const visibleItems = useMemo(
    () => (filter === "unread" ? items.filter((item) => !item.is_read) : items),
    [items, filter]
  )

  return (
    <main className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Notifikasi Internal
          </h1>
          <p className="text-sm text-muted-foreground">
            Pemberitahuan operasional dari POS, gudang, dan persetujuan.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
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
          {unreadCount > 0 && (
            <Button
              type="button"
              variant="outline"
              className="h-10 px-4"
              onClick={() => void markAllRead()}
            >
              <CheckCheckIcon data-icon="inline-start" />
              Tandai Semua Dibaca
            </Button>
          )}
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2">
            <span>Daftar Notifikasi</span>
            <Badge variant="secondary" className="tabular-nums">
              {unreadCount} belum dibaca
            </Badge>
          </CardTitle>

          <ToggleGroup
            value={[filter]}
            onValueChange={(values) => {
              const next = values.find((v) => v !== filter) ?? values[0]
              if (next) setFilter(next as typeof filter)
            }}
            variant="outline"
            className="flex gap-1.5"
          >
            <ToggleGroupItem value="all" className="h-9 px-3.5 text-sm">
              Semua ({items.length})
            </ToggleGroupItem>
            <ToggleGroupItem value="unread" className="h-9 px-3.5 text-sm">
              Belum Dibaca ({unreadCount})
            </ToggleGroupItem>
          </ToggleGroup>
        </CardHeader>

        <CardContent className="flex flex-col gap-3">
          {loading ? (
            <div className="flex flex-col gap-3">
              {[1, 2, 3].map((idx) => (
                <Skeleton key={idx} className="h-20 w-full" />
              ))}
            </div>
          ) : visibleItems.length === 0 ? (
            <Empty className="border-0 py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <BellIcon />
                </EmptyMedia>
                <EmptyTitle>
                  {filter === "unread"
                    ? "Semua notifikasi sudah dibaca"
                    : "Belum ada notifikasi"}
                </EmptyTitle>
                <EmptyDescription>
                  Pemberitahuan baru dari aktivitas toko akan muncul di sini.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            visibleItems.map((item) => {
              const target = resolveTargetLink(item.reference_table, can)
              return (
                <div
                  key={item.notification_id}
                  onClick={() => void markRead(item)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault()
                      void markRead(item)
                    }
                  }}
                  className={cn(
                    "flex cursor-pointer flex-col gap-2 rounded-lg border p-4 transition-colors hover:bg-accent/40",
                    item.severity === "critical" && "border-destructive/40",
                    !item.is_read ? "bg-accent/25" : "bg-card opacity-75"
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium">{item.title}</p>
                        {!item.is_read && <Badge>Baru</Badge>}
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {item.message}
                      </p>
                    </div>
                    <Badge variant={severityBadgeVariant(item.severity)}>
                      {formatSeverityLabel(item.severity)}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {new Date(item.created_at).toLocaleString("id-ID")}
                      {!item.is_read && " · Belum dibaca"}
                    </span>
                    {target && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8"
                        onClick={(event) => event.stopPropagation()}
                        render={<Link to={target.to} />}
                      >
                        {target.label}
                        <ArrowUpRightIcon data-icon="inline-end" />
                      </Button>
                    )}
                  </div>
                </div>
              )
            })
          )}
        </CardContent>
      </Card>
    </main>
  )
}
