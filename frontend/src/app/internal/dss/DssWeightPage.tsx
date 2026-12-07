import { useEffect, useState } from "react"
import { Link, useParams } from "react-router"
import {
  ArrowLeftIcon,
  CheckIcon,
  SaveIcon,
  SlidersHorizontalIcon,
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
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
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
  activateDssWeight,
  createDssWeight,
  getDssScenarios,
  getDssWeights,
} from "../../../../lib/dss-api"
import type { DssScenario } from "../../../../lib/dss-types"
import { formatStatusLabel, getStatusBadgeClass } from "../../../../lib/formatters"
import { useAuth } from "../../../auth/AuthContext"

const SAATY_OPTIONS = [
  { value: "9", label: "9 — Kriteria pertama mutlak lebih penting" },
  { value: "7", label: "7 — Kriteria pertama jauh lebih penting" },
  { value: "5", label: "5 — Kriteria pertama lebih penting" },
  { value: "3", label: "3 — Kriteria pertama sedikit lebih penting" },
  { value: "1", label: "1 — Sama penting" },
  { value: "0.3333", label: "1/3 — Kriteria kedua sedikit lebih penting" },
  { value: "0.2", label: "1/5 — Kriteria kedua lebih penting" },
  { value: "0.1429", label: "1/7 — Kriteria kedua jauh lebih penting" },
  { value: "0.1111", label: "1/9 — Kriteria kedua mutlak lebih penting" },
] as const

export default function DssWeightPage() {
  const { scenarioCode } = useParams()
  const code = (scenarioCode ?? "").toUpperCase()
  const { session, can } = useAuth()
  const canManage = can("dss.weights.manage")

  const [scenario, setScenario] = useState<DssScenario | null>(null)
  const [pairs, setPairs] = useState<Record<string, string>>({})
  const [name, setName] = useState("Bobot Baru")
  const [weightSets, setWeightSets] = useState<Array<Record<string, unknown>>>(
    []
  )
  const [loadingPage, setLoadingPage] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!session || !code) {
      setLoadingPage(false)
      return
    }
    setLoadingPage(true)
    void Promise.all([
      getDssScenarios(session.access_token),
      getDssWeights(session.access_token, code),
    ])
      .then(([items, weights]) => {
        const found = items.find((item) => item.kode === code) ?? null
        setScenario(found)
        setWeightSets(weights.weight_sets)
        if (found) {
          const sorted = [...found.criteria].sort((a, b) => a.urutan - b.urutan)
          const defaults: Record<string, string> = {}
          for (let i = 0; i < sorted.length; i++) {
            for (let j = i + 1; j < sorted.length; j++) {
              defaults[`${sorted[i].kode}/${sorted[j].kode}`] = "1"
            }
          }
          setPairs(defaults)
        }
      })
      .catch((error) =>
        toast.error(
          error instanceof Error
            ? error.message
            : "Konfigurasi bobot gagal dimuat."
        )
      )
      .finally(() => setLoadingPage(false))
  }, [session, code])

  async function save() {
    if (!session || !scenario || !canManage) return
    const sorted = [...scenario.criteria].sort((a, b) => a.urutan - b.urutan)
    const payload: Record<string, number> = {}
    for (let first = 0; first < sorted.length; first++) {
      for (let second = first + 1; second < sorted.length; second++) {
        const key = `${sorted[first].kode}/${sorted[second].kode}`
        const value = Number(pairs[key] || "1")
        if (!value || value <= 0) {
          toast.error(`Pilih perbandingan untuk ${sorted[first].nama} vs ${sorted[second].nama}.`)
          return
        }
        payload[key] = value
      }
    }
    setSaving(true)
    try {
      await createDssWeight(session.access_token, scenario.kode, {
        nama: name.trim() || "Bobot Baru",
        pairs: payload,
      })
      setWeightSets(
        (await getDssWeights(session.access_token, scenario.kode)).weight_sets
      )
      toast.success("Draft bobot berhasil disimpan.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Draft bobot gagal disimpan."
      )
    } finally {
      setSaving(false)
    }
  }

  async function activate(id: string) {
    if (!session || !canManage) return
    setSaving(true)
    try {
      await activateDssWeight(session.access_token, id)
      const [scenarios, weights] = await Promise.all([
        getDssScenarios(session.access_token),
        getDssWeights(session.access_token, code),
      ])
      setScenario(scenarios.find((item) => item.kode === code) ?? null)
      setWeightSets(weights.weight_sets)
      toast.success("Bobot berhasil diaktifkan.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Bobot gagal diaktifkan."
      )
    } finally {
      setSaving(false)
    }
  }

  const criteria = [...(scenario?.criteria ?? [])].sort(
    (a, b) => a.urutan - b.urutan
  )

  return (
    <main className="grid gap-6 p-6">
      <div>
        <Link
          className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          to={`/internal/dss/${code}`}
        >
          <ArrowLeftIcon className="size-4" /> Kembali ke skenario
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">
          Kelola Bobot AHP — {scenario?.nama ?? code}
        </h1>
        <p className="text-sm text-muted-foreground">
          Tentukan tingkat kepentingan antar kriteria menggunakan Skala Saaty
          (konsisten jika CR ≤ 0.10).
        </p>
      </div>

      {loadingPage ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : (
        <>
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle>Perbandingan Berpasangan Kriteria</CardTitle>
              {scenario?.active_weight_set && (
                <Badge
                  variant="outline"
                  className={
                    Number(scenario.active_weight_set.cr) <= 0.1
                      ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 tabular-nums"
                      : "border-rose-500/35 bg-rose-500/15 text-rose-800 dark:text-rose-300 tabular-nums"
                  }
                >
                  CR Aktif: {Number(scenario.active_weight_set.cr).toFixed(4)}
                </Badge>
              )}
            </CardHeader>
            <CardContent className="grid gap-5">
              <Field className="max-w-md">
                <FieldLabel>Nama Set Bobot</FieldLabel>
                <Input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Contoh: Prioritas Margin Q4"
                />
              </Field>

              <div className="grid gap-4 md:grid-cols-2">
                {criteria.flatMap((first, index) =>
                  criteria.slice(index + 1).map((second) => {
                    const key = `${first.kode}/${second.kode}`
                    const currentVal = pairs[key] ?? "1"
                    const selectedOption = SAATY_OPTIONS.find(
                      (opt) => opt.value === currentVal
                    )
                    return (
                      <div
                        key={key}
                        className="grid gap-2 rounded-xl border p-3.5"
                      >
                        <div className="text-sm font-medium">
                          <span>{first.nama}</span>{" "}
                          <span className="text-muted-foreground">vs</span>{" "}
                          <span>{second.nama}</span>
                        </div>
                        <Select
                          value={currentVal}
                          onValueChange={(val) =>
                            setPairs((current) => ({
                              ...current,
                              [key]: val ?? "1",
                            }))
                          }
                          disabled={!canManage}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue>
                              {selectedOption?.label ?? "1 — Sama penting"}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              {SAATY_OPTIONS.map((opt) => (
                                <SelectItem key={opt.value} value={opt.value}>
                                  {opt.label}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </div>
                    )
                  })
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button
                  onClick={() => void save()}
                  disabled={saving || !canManage}
                >
                  <SaveIcon data-icon="inline-start" />
                  {saving ? "Menyimpan..." : "Simpan Draft Bobot"}
                </Button>
                {!canManage && (
                  <p className="text-sm text-muted-foreground">
                    Hanya manager atau admin yang dapat mengelola bobot AHP.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Riwayat Set Bobot</CardTitle>
              <Badge variant="secondary" className="tabular-nums">
                {weightSets.length}
              </Badge>
            </CardHeader>
            <CardContent>
              {weightSets.length === 0 ? (
                <Empty className="border">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <SlidersHorizontalIcon />
                    </EmptyMedia>
                    <EmptyTitle>Belum ada set bobot</EmptyTitle>
                    <EmptyDescription>
                      Simpan draft bobot di atas untuk mulai menggunakan AHP.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <div className="divide-y rounded-xl border">
                  {weightSets.map((weight) => {
                    const statusStr = String(weight.status ?? "draft")
                    const crVal = Number(weight.cr ?? 0)
                    return (
                      <div
                        key={String(weight.weight_set_id)}
                        className="flex flex-wrap items-center justify-between gap-3 p-4"
                      >
                        <div className="grid gap-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">
                              {String(weight.nama)}
                            </span>
                            <Badge
                              variant="outline"
                              className={getStatusBadgeClass(statusStr)}
                            >
                              {formatStatusLabel(statusStr)}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            Consistency Ratio (CR): {crVal.toFixed(4)} ·{" "}
                            {crVal <= 0.1
                              ? "Konsisten (Layak)"
                              : "Tidak konsisten (> 0.10)"}
                          </p>
                        </div>
                        {statusStr === "draft" && canManage && (
                          <Button
                            size="sm"
                            onClick={() =>
                              void activate(String(weight.weight_set_id))
                            }
                            disabled={saving}
                          >
                            <CheckIcon data-icon="inline-start" />
                            Aktifkan
                          </Button>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </main>
  )
}
