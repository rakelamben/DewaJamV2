import { useCallback, useEffect, useState, type FormEvent } from "react"
import { Link, useParams } from "react-router"
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  CheckIcon,
  PackagePlusIcon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldLabel } from "@/components/ui/field"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { decideDssResult, getDssRun } from "../../../../lib/dss-api"
import type { DssResult, DssRun } from "../../../../lib/dss-types"
import {
  formatColumnLabel,
  formatEnumValue,
  formatStatusLabel,
  getStatusBadgeClass,
} from "../../../../lib/formatters"
import { useAuth } from "../../../auth/AuthContext"

function displayValue(value: unknown) {
  if (value === null || value === undefined || value === "") return "-"
  if (typeof value === "number") {
    return Number.isInteger(value)
      ? value.toLocaleString("id-ID")
      : value.toFixed(2)
  }
  if (typeof value === "string") return formatEnumValue(value)
  return String(value)
}

export default function DssRunDetailPage() {
  const { runId } = useParams()
  const { session, can } = useAuth()
  const canDecide = can("dss.decide")
  const canViewPurchases = can("tps.purchases.view")

  const [run, setRun] = useState<DssRun | null>(null)
  const [loading, setLoading] = useState(true)

  // Decision Dialog state
  const [decisionTarget, setDecisionTarget] = useState<{
    result: DssResult
    decision: "accepted" | "rejected"
  } | null>(null)
  const [decisionNote, setDecisionNote] = useState("")
  const [submitting, setSubmitting] = useState(false)

  const load = useCallback(async () => {
    if (!session || !runId) return
    setLoading(true)
    try {
      setRun(await getDssRun(session.access_token, runId))
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Run DSS gagal dimuat."
      )
    } finally {
      setLoading(false)
    }
  }, [session, runId])

  useEffect(() => {
    void load()
  }, [load])

  function openDecisionDialog(
    result: DssResult,
    decision: "accepted" | "rejected"
  ) {
    setDecisionTarget({ result, decision })
    setDecisionNote("")
  }

  async function handleDecisionSubmit(event: FormEvent) {
    event.preventDefault()
    if (!session || !decisionTarget?.result.result_id) return
    if (decisionTarget.decision === "rejected" && !decisionNote.trim()) {
      toast.error("Alasan penolakan wajib diisi.")
      return
    }
    setSubmitting(true)
    try {
      await decideDssResult(
        session.access_token,
        decisionTarget.result.result_id,
        decisionTarget.decision,
        decisionNote.trim() || null
      )
      toast.success("Keputusan rekomendasi DSS tersimpan.")
      setDecisionTarget(null)
      setDecisionNote("")
      await load()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Keputusan gagal disimpan."
      )
    } finally {
      setSubmitting(false)
    }
  }

  const recommendationKeys = Array.from(
    new Set(
      (run?.results ?? []).flatMap((item) => Object.keys(item.recommendation))
    )
  ).sort()

  return (
    <main className="grid gap-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
            to={`/internal/dss/${run?.scenario ?? "RESTOCK"}`}
          >
            <ArrowLeftIcon className="size-4" /> Kembali ke Skenario
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">
            Detail Run DSS
          </h1>
          <p className="text-sm text-muted-foreground">
            Skenario {run?.scenario ?? "..."} ·{" "}
            {run?.persisted ? "Tersimpan" : "Simulasi"}
          </p>
        </div>

        {run?.scenario === "RESTOCK" && canViewPurchases && (
          <Button
            variant="outline"
            render={<Link to="/internal/tps/purchases" />}
          >
            <PackagePlusIcon data-icon="inline-start" />
            Buka PO Supplier
          </Button>
        )}
      </div>

      {loading && !run ? (
        <Skeleton className="h-72 w-full rounded-xl" />
      ) : (
        run && (
          <>
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline" className="tabular-nums">
                CR {Number(run.weight_set.cr).toFixed(4)}
              </Badge>
              <Badge variant="secondary" className="tabular-nums">
                {run.results.length} hasil rekomendasi
              </Badge>
            </div>

            {run.warnings.map((warning, index) => (
              <Alert
                key={index}
                className="border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200"
              >
                <AlertTriangleIcon className="size-4" />
                <AlertTitle>Peringatan Analisis</AlertTitle>
                <AlertDescription className="text-current/85">
                  {String(warning.pesan ?? "Peringatan analisis.")}
                </AlertDescription>
              </Alert>
            ))}

            <Card>
              <CardHeader>
                <CardTitle>Hasil Rekomendasi</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-16">Rank</TableHead>
                      <TableHead>Alternatif</TableHead>
                      <TableHead className="text-right">Skor</TableHead>
                      <TableHead>Status</TableHead>
                      {recommendationKeys.map((key) => (
                        <TableHead key={key}>
                          {formatColumnLabel(key)}
                        </TableHead>
                      ))}
                      <TableHead>Keputusan</TableHead>
                      {canDecide && (
                        <TableHead className="text-right">Aksi</TableHead>
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {run.results.map((item) => {
                      const decisionKey = item.decision ?? "pending"
                      return (
                        <TableRow key={item.result_id ?? item.id}>
                          <TableCell className="font-semibold tabular-nums">
                            #{item.ranking}
                          </TableCell>
                          <TableCell className="font-medium">
                            {item.label}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {Number(item.skor).toFixed(4)}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{item.status}</Badge>
                          </TableCell>
                          {recommendationKeys.map((key) => (
                            <TableCell
                              key={key}
                              className="text-xs text-muted-foreground tabular-nums"
                            >
                              {displayValue(item.recommendation[key])}
                            </TableCell>
                          ))}
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={getStatusBadgeClass(decisionKey)}
                            >
                              {formatStatusLabel(decisionKey)}
                            </Badge>
                          </TableCell>
                          {canDecide && (
                            <TableCell className="text-right">
                              {item.result_id && decisionKey === "pending" && (
                                <div className="flex justify-end gap-1.5">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      openDecisionDialog(item, "rejected")
                                    }
                                  >
                                    <XIcon data-icon="inline-start" />
                                    Tolak
                                  </Button>
                                  <Button
                                    size="sm"
                                    onClick={() =>
                                      openDecisionDialog(item, "accepted")
                                    }
                                  >
                                    <CheckIcon data-icon="inline-start" />
                                    Terima
                                  </Button>
                                </div>
                              )}
                            </TableCell>
                          )}
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </>
        )
      )}

      {/* Decision Confirmation Dialog */}
      <Dialog
        open={Boolean(decisionTarget)}
        onOpenChange={(open) => {
          if (!open) setDecisionTarget(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {decisionTarget?.decision === "accepted"
                ? `Terima Rekomendasi — ${decisionTarget.result.label}`
                : `Tolak Rekomendasi — ${decisionTarget?.result.label}`}
            </DialogTitle>
            <DialogDescription>
              {decisionTarget?.decision === "accepted"
                ? "Catat alasan/tindak lanjut penerimaan rekomendasi ini (opsional)."
                : "Tuliskan alasan penolakan rekomendasi ini (wajib)."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleDecisionSubmit} className="grid gap-4">
            <Field>
              <FieldLabel>
                {decisionTarget?.decision === "rejected"
                  ? "Alasan Penolakan (wajib)"
                  : "Catatan Keputusan (opsional)"}
              </FieldLabel>
              <Textarea
                className="min-h-24"
                value={decisionNote}
                onChange={(event) => setDecisionNote(event.target.value)}
                placeholder={
                  decisionTarget?.decision === "rejected"
                    ? "Contoh: Anggaran bulan ini dialihkan ke model lain."
                    : "Contoh: Disetujui untuk dibuatkan PO supplier minggu ini."
                }
                required={decisionTarget?.decision === "rejected"}
              />
            </Field>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDecisionTarget(null)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant={
                  decisionTarget?.decision === "rejected"
                    ? "destructive"
                    : "default"
                }
                disabled={
                  submitting ||
                  (decisionTarget?.decision === "rejected" &&
                    !decisionNote.trim())
                }
              >
                {submitting
                  ? "Menyimpan..."
                  : decisionTarget?.decision === "accepted"
                  ? "Ya, Terima"
                  : "Ya, Tolak"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  )
}
