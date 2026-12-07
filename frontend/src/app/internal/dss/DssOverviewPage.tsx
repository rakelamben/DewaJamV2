import { useCallback, useEffect, useState } from "react"
import { Link } from "react-router"
import { ArrowRightIcon, BrainCircuitIcon, RefreshCwIcon } from "lucide-react"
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
import { cn } from "cn"
import { getDssScenarios } from "../../../../lib/dss-api"
import type { DssScenario } from "../../../../lib/dss-types"
import { useAuth } from "../../../auth/AuthContext"

const ALTERNATIVE_LABELS: Record<string, string> = {
  product: "Produk",
  supplier: "Supplier",
}

export default function DssOverviewPage() {
  const { session } = useAuth()
  const [items, setItems] = useState<DssScenario[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    if (!session) return
    setLoading(true)
    try {
      setItems(await getDssScenarios(session.access_token))
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "DSS gagal dimuat."
      )
    } finally {
      setLoading(false)
    }
  }, [session])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <main className="grid gap-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Decision Support System
          </h1>
          <p className="text-sm text-muted-foreground">
            Analisis prioritas untuk keputusan restok,
            promo, dan pemilihan supplier.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => void load()}
          disabled={loading}
        >
          <RefreshCwIcon
            data-icon="inline-start"
            className={cn(loading && "animate-spin")}
          />
          Refresh
        </Button>
      </div>

      {loading && items.length === 0 ? (
        <div className="grid gap-4 md:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <Skeleton key={idx} className="h-56 w-full rounded-xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BrainCircuitIcon />
            </EmptyMedia>
            <EmptyTitle>Belum ada konfigurasi DSS</EmptyTitle>
            <EmptyDescription>
              Skenario AHP &amp; TOPSIS belum tersedia di sistem.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {items.map((item) => {
            const hasWeight = Boolean(item.active_weight_set)
            const cr = hasWeight ? Number(item.active_weight_set!.cr) : null
            const isConsistent = cr !== null && cr <= 0.1
            return (
              <Card key={item.kode} className="flex flex-col justify-between">
                <CardHeader className="gap-2">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <div className="rounded-lg bg-primary/10 p-2 text-primary">
                      <BrainCircuitIcon className="size-4" />
                    </div>
                    {item.nama}
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">
                    {item.deskripsi}
                  </p>
                </CardHeader>
                <CardContent className="grid gap-4">
                  <div className="grid gap-2 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Objek</span>
                      <Badge variant="secondary">
                        {ALTERNATIVE_LABELS[item.alternative_type] ??
                          item.alternative_type}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">
                        Jumlah Kriteria
                      </span>
                      <span className="font-medium tabular-nums">
                        {item.criteria.length}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">
                        Konsistensi Bobot (CR)
                      </span>
                      {cr === null ? (
                        <Badge variant="outline">Belum Ada Bobot</Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className={
                            isConsistent
                              ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                              : "border-rose-500/35 bg-rose-500/15 text-rose-800 dark:text-rose-300"
                          }
                        >
                          {isConsistent ? "Konsisten" : "Perlu Revisi"} (
                          {cr.toFixed(3)})
                        </Badge>
                      )}
                    </div>
                  </div>
                  <Button
                    className="w-full"
                    render={<Link to={`/internal/dss/${item.kode}`} />}
                  >
                    Buka Skenario
                    <ArrowRightIcon data-icon="inline-end" />
                  </Button>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </main>
  )
}
