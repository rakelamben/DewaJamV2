import { useCallback, useEffect, useState } from "react"
import { Link } from "react-router"
import {
  ArrowRightIcon,
  BrainCircuitIcon,
  RefreshCwIcon,
  SlidersHorizontalIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "cn"
import { formatRoleLabel, getRoleTone } from "../../../../lib/formatters"
import { getEsDomains } from "../../../../lib/es-api"
import type { EsDomainSummary } from "../../../../lib/es-types"
import { useAuth } from "../../../auth/AuthContext"

const ENTITY_LABELS: Record<string, string> = {
  product: "Produk & Horologi",
  transaction: "Transaksi POS",
  purchase: "Purchase Order (PO)",
  kpi: "Indikator Kinerja (KPI)",
  workflow: "Persetujuan Workflow",
  general: "Operasional Umum",
}

export default function EsOverviewPage() {
  const { session, can } = useAuth()
  const [domains, setDomains] = useState<EsDomainSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const canManageRules = can("es.rules.manage")

  const loadDomains = useCallback(async () => {
    if (!session?.access_token) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const data = await getEsDomains(session.access_token)
      setDomains(data)
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Gagal memuat daftar domain Sistem Pakar."
      setError(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }, [session?.access_token])

  useEffect(() => {
    void loadDomains()
  }, [loadDomains])

  return (
    <main className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Sistem Pakar (ES)
          </h1>
          <p className="text-sm text-muted-foreground">
            Pilih layanan konsultasi dan diagnosis operasional sesuai kebutuhan
            tugas Anda.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-10 px-4"
          onClick={() => void loadDomains()}
          disabled={loading}
        >
          <RefreshCwIcon
            data-icon="inline-start"
            className={loading ? "animate-spin" : undefined}
          />
          Refresh
        </Button>
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((id) => (
            <Skeleton key={id} className="h-56 w-full rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <Alert variant="destructive">
          <AlertTitle>Gagal Memuat Modul Sistem Pakar</AlertTitle>
          <AlertDescription className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadDomains()}
            >
              Coba Lagi
            </Button>
          </AlertDescription>
        </Alert>
      ) : domains.length === 0 ? (
        <Empty className="border bg-card py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BrainCircuitIcon />
            </EmptyMedia>
            <EmptyTitle>Belum Ada Layanan Sistem Pakar</EmptyTitle>
            <EmptyDescription>
              Akun Anda belum memiliki domain konsultasi aktif saat ini.
            </EmptyDescription>
          </EmptyHeader>
          <Button
            type="button"
            variant="outline"
            className="h-10 px-4"
            onClick={() => void loadDomains()}
          >
            Muat Ulang
          </Button>
        </Empty>
      ) : (
        <section
          aria-label="Daftar domain sistem pakar"
          className="grid gap-4 md:grid-cols-2 lg:grid-cols-3"
        >
          {domains.map((domain) => {
            const roleTone = getRoleTone(domain.target_role)
            return (
              <Card key={domain.kode} className="flex flex-col justify-between">
                <CardHeader className="flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge
                      variant="outline"
                      className={cn("font-medium", roleTone.badge)}
                    >
                      {formatRoleLabel(domain.target_role)}
                    </Badge>
                    <Badge variant="secondary">
                      {ENTITY_LABELS[domain.entity_type] ?? domain.entity_type}
                    </Badge>
                  </div>

                  <CardTitle className="text-lg leading-snug">
                    {domain.nama}
                  </CardTitle>
                  <CardDescription className="line-clamp-3 leading-relaxed">
                    {domain.deskripsi ??
                      "Evaluasi terstruktur untuk membantu pengambilan keputusan operasional."}
                  </CardDescription>
                </CardHeader>

                <CardContent>
                  <div className="flex items-center justify-between rounded-lg border bg-muted/25 px-3.5 py-2.5 text-xs text-muted-foreground tabular-nums">
                    <span>{domain.user_facts_count} pertanyaan observasi</span>
                    <span>{domain.active_rules_count} aturan aktif</span>
                  </div>
                </CardContent>

                <CardFooter className="flex flex-wrap gap-2 pt-0">
                  <Button
                    type="button"
                    className="h-10 flex-1"
                    render={<Link to={`/internal/es/${domain.kode}`} />}
                  >
                    Mulai Diagnosis
                    <ArrowRightIcon data-icon="inline-end" />
                  </Button>
                  {canManageRules && (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-10 px-3"
                      aria-label={`Kelola aturan ${domain.nama}`}
                      render={<Link to={`/internal/es/${domain.kode}/rules`} />}
                    >
                      <SlidersHorizontalIcon />
                    </Button>
                  )}
                </CardFooter>
              </Card>
            )
          })}
        </section>
      )}
    </main>
  )
}
