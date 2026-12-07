/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { getKpiPerformance, type KpiPerformance } from "../../lib/api"
import { formatStatusLabel, getStatusBadgeClass } from "../../lib/formatters"
import { useAuth } from "../../src/auth/AuthContext"

const money = (value: number) =>
  `Rp ${Math.round(value).toLocaleString("id-ID")}`

function displayValue(item: KpiPerformance) {
  if (item.satuan === "IDR") return money(item.actual)
  if (item.satuan === "percent") return `${item.actual.toFixed(1)}%`
  return item.actual.toLocaleString("id-ID")
}

function displayTarget(item: KpiPerformance) {
  if (item.target === null) return "Belum ditetapkan"
  if (item.satuan === "IDR") return money(item.target)
  if (item.satuan === "percent") return `${item.target.toLocaleString("id-ID")}%`
  return item.target.toLocaleString("id-ID")
}

export function KpiGrid({
  dateFrom,
  dateTo,
}: {
  dateFrom: string
  dateTo: string
}) {
  const { session } = useAuth()
  const [items, setItems] = useState<KpiPerformance[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    if (!session) return
    setLoading(true)
    try {
      const response = await getKpiPerformance(session.access_token, {
        date_from: dateFrom,
        date_to: dateTo,
      })
      setItems(response.items)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "KPI gagal dimuat."
      )
    } finally {
      setLoading(false)
    }
  }, [session, dateFrom, dateTo])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <section className="grid gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold tracking-tight">
          Performa KPI Periode Ini
        </h2>
      </div>
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, index) => (
            <Skeleton key={index} className="h-32 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {items.map((item) => {
            const pct =
              item.achievement_percentage !== null
                ? Math.min(100, Math.max(0, Math.round(item.achievement_percentage)))
                : null
            return (
              <Card key={item.kpi_id}>
                <CardContent className="grid gap-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-medium text-muted-foreground">
                      {item.nama_kpi}
                    </p>
                    <Badge
                      variant="outline"
                      className={getStatusBadgeClass(item.status)}
                    >
                      {formatStatusLabel(item.status)}
                    </Badge>
                  </div>
                  <p className="text-xl font-semibold tracking-tight tabular-nums">
                    {displayValue(item)}
                  </p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    Target: {displayTarget(item)}
                  </p>
                  {pct !== null && (
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </section>
  )
}
