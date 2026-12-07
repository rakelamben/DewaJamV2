import { useCallback, useEffect, useState } from "react"
import { Link, useNavigate } from "react-router"
import {
  AlertTriangleIcon,
  CheckIcon,
  ClipboardPlusIcon,
  EyeIcon,
  ScanSearchIcon,
  ShieldCheckIcon,
  StethoscopeIcon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "cn"
import {
  formatSeverityLabel,
  formatStatusLabel,
  formatTableSourceLabel,
  getSeverityBadgeClass,
  getStatusBadgeClass,
} from "../../../../lib/formatters"
import {
  getEisExceptions,
  scanEisExceptions,
  updateEisExceptionStatus,
} from "../../../../lib/eis-api"
import type { EisExceptionItem } from "../../../../lib/eis-types"
import { useAuth } from "../../../auth/AuthContext"

const SEVERITY_FILTER_LABELS: Record<string, string> = {
  all: "Semua Severity",
  critical: "Kritis",
  warning: "Peringatan",
  info: "Info",
}

const STATUS_FILTER_LABELS: Record<string, string> = {
  all: "Semua Status",
  open: "Terbuka",
  acknowledged: "Ditinjau",
  resolved: "Terselesaikan",
  dismissed: "Diabaikan",
}

export default function EisExceptionsPage() {
  const { session, can } = useAuth()
  const canManageExceptions = can("eis.exception.manage")
  const canManageDecisions = can("eis.decision.manage")
  const navigate = useNavigate()
  const [statusFilter, setStatusFilter] = useState("all")
  const [severityFilter, setSeverityFilter] = useState("all")
  const [items, setItems] = useState<EisExceptionItem[]>([])
  const [loading, setLoading] = useState(true)
  const [scanning, setScanning] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!session) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await getEisExceptions(session.access_token, {
        status: statusFilter === "all" ? undefined : statusFilter,
        severity: severityFilter === "all" ? undefined : severityFilter,
      })
      setItems(res.items)
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal memuat daftar exception EIS."
      setError(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }, [session, statusFilter, severityFilter])

  useEffect(() => {
    void load()
  }, [load])

  async function handleScan() {
    if (!session) return
    setScanning(true)
    try {
      const res = await scanEisExceptions(session.access_token)
      toast.success(`Pemindaian selesai: ${res.new_or_updated} exception terdeteksi atau diperbarui.`)
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Pemindaian exception gagal.")
    } finally {
      setScanning(false)
    }
  }

  async function handleTransition(
    id: string,
    nextStatus: "acknowledged" | "resolved" | "dismissed"
  ) {
    if (!session) return
    try {
      await updateEisExceptionStatus(session.access_token, id, nextStatus)
      toast.success(`Status exception diperbarui menjadi ${formatStatusLabel(nextStatus)}.`)
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui status exception.")
    }
  }

  return (
    <main className="grid gap-6 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-5">
        <div className="max-w-2xl space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">
            Deteksi Penyimpangan &amp; Anomali Eksekutif
          </h1>
          <p className="text-sm text-muted-foreground">
            Memantau penyimpangan kritis (stok rendah, margin negatif, pembatalan tinggi, workflow
            tertunda, dan keterlambatan PO supplier) serta menghubungkannya ke Sistem Pakar dan Decision Log.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div className="grid gap-1">
            <span className="text-xs text-muted-foreground">Severity</span>
            <Select value={severityFilter} onValueChange={(v) => v && setSeverityFilter(v)}>
              <SelectTrigger className="h-9 w-40">
                <SelectValue>{SEVERITY_FILTER_LABELS[severityFilter]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="all">Semua Severity</SelectItem>
                  <SelectItem value="critical">Kritis</SelectItem>
                  <SelectItem value="warning">Peringatan</SelectItem>
                  <SelectItem value="info">Info</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1">
            <span className="text-xs text-muted-foreground">Status</span>
            <Select value={statusFilter} onValueChange={(v) => v && setStatusFilter(v)}>
              <SelectTrigger className="h-9 w-40">
                <SelectValue>{STATUS_FILTER_LABELS[statusFilter]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="all">Semua Status</SelectItem>
                  <SelectItem value="open">Terbuka</SelectItem>
                  <SelectItem value="acknowledged">Ditinjau</SelectItem>
                  <SelectItem value="resolved">Terselesaikan</SelectItem>
                  <SelectItem value="dismissed">Diabaikan</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
          {canManageExceptions && (
            <Button type="button" onClick={() => void handleScan()} disabled={scanning}>
              <ScanSearchIcon data-icon="inline-start" />
              {scanning ? "Memindai..." : "Jalankan Deteksi Exception"}
            </Button>
          )}
        </div>
      </header>

      {loading ? (
        <div className="grid gap-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <CardContent className="grid gap-2 pt-6">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-5 w-72" />
                <Skeleton className="h-4 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : error ? (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle>Gagal Memuat Exceptions</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-4">
            <span>{error}</span>
            <Button type="button" size="sm" variant="outline" onClick={() => void load()}>
              Coba Lagi
            </Button>
          </AlertDescription>
        </Alert>
      ) : items.length === 0 ? (
        <Empty className="border py-10">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ShieldCheckIcon />
            </EmptyMedia>
            <EmptyTitle>Tidak Ada Exception</EmptyTitle>
            <EmptyDescription>
              Belum ada temuan penyimpangan yang cocok dengan filter saat ini.
            </EmptyDescription>
          </EmptyHeader>
          {canManageExceptions && (
            <EmptyContent>
              <Button type="button" variant="outline" onClick={() => void handleScan()} disabled={scanning}>
                <ScanSearchIcon data-icon="inline-start" />
                Pindai Penyimpangan Sekarang
              </Button>
            </EmptyContent>
          )}
        </Empty>
      ) : (
        <section className="grid gap-3" aria-label="Daftar exception EIS">
          {items.map((exc) => (
            <Card key={exc.exception_id} className={exc.severity === "critical" ? "border-destructive/40" : ""}>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant="outline"
                        className={cn("font-medium", getSeverityBadgeClass(exc.severity))}
                      >
                        {formatSeverityLabel(exc.severity)}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={cn("font-medium", getStatusBadgeClass(exc.status))}
                      >
                        {formatStatusLabel(exc.status)}
                      </Badge>
                      {exc.reference_table && (
                        <span className="text-xs text-muted-foreground">
                          {formatTableSourceLabel(exc.reference_table)}
                        </span>
                      )}
                    </div>
                    <CardTitle className="text-base">{exc.title}</CardTitle>
                  </div>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {new Date(exc.detected_at).toLocaleString("id-ID")}
                  </span>
                </div>
              </CardHeader>
              <CardContent className="grid gap-3">
                <p className="text-sm text-muted-foreground">{exc.description}</p>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                  <div className="flex flex-wrap gap-2">
                    {canManageExceptions && exc.status === "open" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleTransition(exc.exception_id, "acknowledged")}
                      >
                        <EyeIcon data-icon="inline-start" />
                        Tandai Ditinjau
                      </Button>
                    )}
                    {canManageExceptions && exc.status !== "resolved" && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => void handleTransition(exc.exception_id, "resolved")}
                      >
                        <CheckIcon data-icon="inline-start" />
                        Tandai Selesai
                      </Button>
                    )}
                    {canManageExceptions && exc.status !== "dismissed" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => void handleTransition(exc.exception_id, "dismissed")}
                      >
                        <XIcon data-icon="inline-start" />
                        Abaikan
                      </Button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      render={
                        <Link
                          to={
                            exc.reference_table === "oas_toko_jam.workflow_requests" ||
                            exc.reference_table === "toko_jam.workflow_requests"
                              ? "/internal/es/MGR_WORKFLOW_APPROVAL"
                              : "/internal/es/MGR_KPI_DIAGNOSTIC"
                          }
                        />
                      }
                    >
                      <StethoscopeIcon data-icon="inline-start" />
                      Diagnosa di Sistem Pakar
                    </Button>
                    {canManageDecisions && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          navigate(
                            `/internal/eis/decisions?ref_table=eis_toko_jam.exceptions&ref_id=${exc.exception_id}&title=${encodeURIComponent(`Tindak Lanjut: ${exc.title}`)}`
                          )
                        }
                      >
                        <ClipboardPlusIcon data-icon="inline-start" />
                        Catat ke Decision Log
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </section>
      )}
    </main>
  )
}
