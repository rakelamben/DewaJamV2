import { useCallback, useEffect, useState } from "react"
import { Link, useNavigate } from "react-router"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { useAuth } from "../../../auth/AuthContext"
import {
  getEisExceptions,
  scanEisExceptions,
  updateEisExceptionStatus,
} from "../../../../lib/eis-api"
import type { EisExceptionItem } from "../../../../lib/eis-types"
import { formatSeverityLabel, formatStatusLabel, formatTableSourceLabel } from "../../../../lib/formatters"
import { toast } from "sonner"

export default function EisExceptionsPage() {
  const { session, can } = useAuth()
  const canManageExceptions = can("eis.exception.manage")
  const canManageDecisions = can("eis.decision.manage")
  const navigate = useNavigate()
  const [statusFilter, setStatusFilter] = useState("")
  const [severityFilter, setSeverityFilter] = useState("")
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
        status: statusFilter || undefined,
        severity: severityFilter || undefined,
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
      toast.success(`Pemindaian selesai: ${res.new_or_updated} exception terdeteksi/diperbarui.`)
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
      toast.success(`Status exception diperbarui menjadi ${nextStatus}.`)
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui status exception.")
    }
  }

  return (
    <main className="grid gap-6 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-5">
        <div className="max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
            EIS / Exception Reporting & Tindak Lanjut
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            Deteksi Penyimpangan & Anomali Eksekutif
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Memantau penyimpangan kritis (stok rendah, margin negatif, pembatalan tinggi, workflow tertunda,
            dan keterlambatan PO supplier) serta menghubungkannya ke Sistem Pakar, DSS, dan Decision Log.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label htmlFor="exc-severity" className="mb-1 block text-xs text-muted-foreground">
              Severity
            </label>
            <select
              id="exc-severity"
              className="h-10 rounded-md border bg-background px-3 text-sm"
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
            >
              <option value="">Semua Severity</option>
              <option value="critical">Critical</option>
              <option value="warning">Warning</option>
              <option value="info">Info</option>
            </select>
          </div>
          <div>
            <label htmlFor="exc-status" className="mb-1 block text-xs text-muted-foreground">
              Status
            </label>
            <select
              id="exc-status"
              className="h-10 rounded-md border bg-background px-3 text-sm"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">Semua Status</option>
              <option value="open">Open</option>
              <option value="acknowledged">Acknowledged</option>
              <option value="resolved">Resolved</option>
              <option value="dismissed">Dismissed</option>
            </select>
          </div>
          {canManageExceptions && (
            <Button type="button" onClick={() => void handleScan()} disabled={scanning} className="min-h-10">
              {scanning ? "Memindai..." : "Jalankan Deteksi Exception"}
            </Button>
          )}
        </div>
      </header>

      {loading ? (
        <div className="grid gap-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <CardContent className="h-28 animate-pulse bg-muted/40" />
            </Card>
          ))}
        </div>
      ) : error ? (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardHeader>
            <CardTitle className="text-base text-destructive">Gagal Memuat Exceptions</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between gap-4 text-sm">
            <p className="text-muted-foreground">{error}</p>
            <Button type="button" variant="outline" onClick={() => void load()}>
              Coba Lagi
            </Button>
          </CardContent>
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="grid gap-3 p-8 text-center text-sm text-muted-foreground">
            <p>Belum ada temuan exception yang cocok dengan filter saat ini.</p>
            {canManageExceptions && (
              <div className="flex justify-center">
                <Button type="button" variant="outline" onClick={() => void handleScan()}>
                  Pindai Penyimpangan Sekarang
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <section className="grid gap-3" aria-label="Daftar exception EIS">
          {items.map((exc) => (
            <Card key={exc.exception_id} className={exc.severity === "critical" ? "border-destructive/40" : ""}>
              <CardContent className="grid gap-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={exc.severity === "critical" ? "destructive" : "secondary"}>
                        {formatSeverityLabel(exc.severity)}
                      </Badge>
                      <Badge variant="outline">{formatStatusLabel(exc.status)}</Badge>
                      {exc.reference_table && (
                        <span className="text-xs text-muted-foreground">
                          {formatTableSourceLabel(exc.reference_table)}
                        </span>
                      )}
                    </div>
                    <h2 className="mt-1.5 text-base font-semibold">{exc.title}</h2>
                    <p className="mt-0.5 text-sm text-muted-foreground">{exc.description}</p>
                  </div>
                  <span className="font-mono text-xs text-muted-foreground">
                    {new Date(exc.detected_at).toLocaleString("id-ID")}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                  <div className="flex flex-wrap gap-2">
                    {canManageExceptions && exc.status === "open" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleTransition(exc.exception_id, "acknowledged")}
                      >
                        Acknowledge
                      </Button>
                    )}
                    {canManageExceptions && exc.status !== "resolved" && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => void handleTransition(exc.exception_id, "resolved")}
                      >
                        Tandai Selesai (Resolve)
                      </Button>
                    )}
                    {canManageExceptions && exc.status !== "dismissed" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => void handleTransition(exc.exception_id, "dismissed")}
                      >
                        Abaikan (Dismiss)
                      </Button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Link
                      to={
                        exc.reference_table === "toko_jam.workflow_requests"
                          ? "/internal/es/MGR_WORKFLOW_APPROVAL"
                          : "/internal/es/MGR_KPI_DIAGNOSTIC"
                      }
                    >
                      <Button type="button" size="sm" variant="secondary">
                        Diagnosa di Sistem Pakar
                      </Button>
                    </Link>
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
