/* eslint-disable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */
import { useEffect, useMemo, useState, type FormEvent } from "react"
import {
  CheckCircle2Icon,
  ClockIcon,
  MapPinIcon,
  PackageCheckIcon,
  PhoneIcon,
  RefreshCwIcon,
  SearchIcon,
  StoreIcon,
  TruckIcon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "cn"
import {
  getOrderFulfillments,
  updateOrderFulfillment,
  type OrderFulfillment,
} from "../../../lib/api"
import {
  formatStatusLabel,
  getFulfillmentStatusBadgeClass,
  getStatusBadgeClass,
} from "../../../lib/formatters"
import { useAuth } from "../../auth/AuthContext"

type StatusFilter = "all" | "pending" | "in_progress" | "completed"

const currency = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
})

const DELIVERY_OPTIONS = [
  { value: "pending", label: "Menunggu Dikemas" },
  { value: "ready", label: "Siap Dikirim (Selesai Kemas)" },
  { value: "shipped", label: "Dikirim Kurir" },
  { value: "delivered", label: "Terkirim ke Pelanggan" },
]

const PICKUP_OPTIONS = [
  { value: "pending", label: "Menunggu Disiapkan" },
  { value: "ready", label: "Siap Diambil di Toko" },
  { value: "picked_up", label: "Sudah Diambil Pelanggan" },
]

export default function FulfillmentPage() {
  const { session, can } = useAuth()
  const canManage = can("tps.fulfillment.manage")

  const [rows, setRows] = useState<OrderFulfillment[]>([])
  const [loading, setLoading] = useState(true)

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
  const [methodFilter, setMethodFilter] = useState<"all" | "delivery" | "pickup">("all")
  const [search, setSearch] = useState("")

  // Process Sheet state
  const [activeTarget, setActiveTarget] = useState<OrderFulfillment | null>(null)
  const [nextStatus, setNextStatus] = useState("")
  const [trackingNumber, setTrackingNumber] = useState("")
  const [notes, setNotes] = useState("")
  const [saving, setSaving] = useState(false)

  async function load() {
    if (!session) return
    setLoading(true)
    try {
      const data = await getOrderFulfillments(session.access_token)
      setRows(data)
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Data pengiriman online gagal dimuat."
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [session])

  const counts = useMemo(() => {
    let pending = 0
    let inProgress = 0
    let completed = 0
    for (const row of rows) {
      if (row.status === "pending") pending += 1
      else if (row.status === "ready" || row.status === "shipped") {
        inProgress += 1
      } else if (row.status === "delivered" || row.status === "picked_up") {
        completed += 1
      }
    }
    return {
      total: rows.length,
      pending,
      inProgress,
      completed,
    }
  }, [rows])

  const visibleRows = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return rows.filter((row) => {
      if (statusFilter === "pending" && row.status !== "pending") return false
      if (
        statusFilter === "in_progress" &&
        row.status !== "ready" &&
        row.status !== "shipped"
      ) {
        return false
      }
      if (
        statusFilter === "completed" &&
        row.status !== "delivered" &&
        row.status !== "picked_up"
      ) {
        return false
      }
      if (methodFilter !== "all" && row.method !== methodFilter) return false
      if (!keyword) return true
      const itemsText = row.items.map((i) => i.nama_barang_snapshot).join(" ")
      const haystack = `${row.transaction?.no_invoice ?? ""} ${
        row.recipient_name ?? row.transaction?.buyer_name_snapshot ?? ""
      } ${row.tracking_number ?? ""} ${row.store?.name ?? ""} ${itemsText}`.toLowerCase()
      return haystack.includes(keyword)
    })
  }, [rows, statusFilter, methodFilter, search])

  function openProcessSheet(row: OrderFulfillment) {
    setActiveTarget(row)
    const defaultNext =
      row.status === "pending"
        ? "ready"
        : row.status === "ready"
        ? row.method === "delivery"
          ? "shipped"
          : "picked_up"
        : row.status === "shipped"
        ? "delivered"
        : row.status
    setNextStatus(defaultNext)
    setTrackingNumber(row.tracking_number ?? "")
    setNotes(row.notes ?? "")
  }

  const activeStatusOptions = useMemo(() => {
    if (!activeTarget) return []
    return activeTarget.method === "delivery" ? DELIVERY_OPTIONS : PICKUP_OPTIONS
  }, [activeTarget])

  const selectedStatusLabel = useMemo(() => {
    return (
      activeStatusOptions.find((o) => o.value === nextStatus)?.label ??
      formatStatusLabel(nextStatus)
    )
  }, [activeStatusOptions, nextStatus])

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    if (!session || !activeTarget || !canManage) return
    setSaving(true)
    try {
      await updateOrderFulfillment(
        session.access_token,
        activeTarget.fulfillment_id,
        {
          status: nextStatus,
          tracking_number: trackingNumber.trim() || undefined,
          notes: notes.trim() || undefined,
        }
      )
      toast.success(
        `Status pengiriman ${
          activeTarget.transaction?.no_invoice ?? ""
        } berhasil diperbarui.`
      )
      setActiveTarget(null)
      await load()
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Gagal memperbarui status pengiriman."
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="grid gap-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Pengiriman Online
          </h1>
          <p className="text-sm text-muted-foreground">
            Kemas pesanan marketplace, input nomor resi kurir, dan pantau
            pengambilan pesanan di toko.
          </p>
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCwIcon
            data-icon="inline-start"
            className={cn(loading && "animate-spin")}
          />
          Refresh
        </Button>
      </div>

      {/* 4 Interactive KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card
          className={cn(
            "cursor-pointer transition-colors hover:border-primary/40",
            statusFilter === "all" && "border-primary/50 ring-1 ring-primary/20"
          )}
          onClick={() => setStatusFilter("all")}
        >
          <CardContent className="flex items-center gap-3 p-5">
            <div className="rounded-lg bg-primary/10 p-2.5 text-primary">
              <PackageCheckIcon className="size-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Total Pesanan</p>
              <p className="text-2xl font-semibold tabular-nums">
                {counts.total}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card
          className={cn(
            "cursor-pointer transition-colors hover:border-amber-500/40",
            statusFilter === "pending" &&
              "border-amber-500/60 ring-1 ring-amber-500/20"
          )}
          onClick={() => setStatusFilter("pending")}
        >
          <CardContent className="flex items-center gap-3 p-5">
            <div className="rounded-lg bg-amber-500/15 p-2.5 text-amber-700 dark:text-amber-400">
              <ClockIcon className="size-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Perlu Dikemas</p>
              <p className="text-2xl font-semibold text-amber-700 tabular-nums dark:text-amber-400">
                {counts.pending}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card
          className={cn(
            "cursor-pointer transition-colors hover:border-sky-500/40",
            statusFilter === "in_progress" &&
              "border-sky-500/60 ring-1 ring-sky-500/20"
          )}
          onClick={() => setStatusFilter("in_progress")}
        >
          <CardContent className="flex items-center gap-3 p-5">
            <div className="rounded-lg bg-sky-500/15 p-2.5 text-sky-700 dark:text-sky-400">
              <TruckIcon className="size-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">
                Siap / Dalam Kirim
              </p>
              <p className="text-2xl font-semibold text-sky-700 tabular-nums dark:text-sky-400">
                {counts.inProgress}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card
          className={cn(
            "cursor-pointer transition-colors hover:border-emerald-500/40",
            statusFilter === "completed" &&
              "border-emerald-500/60 ring-1 ring-emerald-500/20"
          )}
          onClick={() => setStatusFilter("completed")}
        >
          <CardContent className="flex items-center gap-3 p-5">
            <div className="rounded-lg bg-emerald-500/15 p-2.5 text-emerald-700 dark:text-emerald-400">
              <CheckCircle2Icon className="size-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Selesai</p>
              <p className="text-2xl font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                {counts.completed}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Queue Card */}
      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CardTitle>Antrean Pengiriman & Pengambilan</CardTitle>
              <Badge variant="secondary" className="tabular-nums">
                {visibleRows.length}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <InputGroup className="w-full sm:w-64">
                <InputGroupAddon>
                  <SearchIcon className="size-4 text-muted-foreground" />
                </InputGroupAddon>
                <InputGroupInput
                  placeholder="Cari invoice, penerima, resi..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
                {search && (
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton
                      size="icon-xs"
                      aria-label="Hapus pencarian"
                      onClick={() => setSearch("")}
                    >
                      <XIcon />
                    </InputGroupButton>
                  </InputGroupAddon>
                )}
              </InputGroup>

              <Select
                value={methodFilter}
                onValueChange={(value) =>
                  setMethodFilter((value as "all" | "delivery" | "pickup") ?? "all")
                }
              >
                <SelectTrigger className="w-44">
                  <SelectValue>
                    {methodFilter === "all"
                      ? "Semua metode"
                      : methodFilter === "delivery"
                      ? "Pengiriman Kurir"
                      : "Ambil di Toko"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="all">Semua metode</SelectItem>
                    <SelectItem value="delivery">Pengiriman Kurir</SelectItem>
                    <SelectItem value="pickup">Ambil di Toko</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          </div>

          <ToggleGroup
            value={[statusFilter]}
            onValueChange={(values) => {
              const next = values[0] as StatusFilter | undefined
              if (next) setStatusFilter(next)
            }}
            variant="outline"
            className="flex-wrap justify-start"
          >
            <ToggleGroupItem value="all">Semua ({counts.total})</ToggleGroupItem>
            <ToggleGroupItem value="pending">
              Perlu Dikemas ({counts.pending})
            </ToggleGroupItem>
            <ToggleGroupItem value="in_progress">
              Siap / Dikirim ({counts.inProgress})
            </ToggleGroupItem>
            <ToggleGroupItem value="completed">
              Selesai ({counts.completed})
            </ToggleGroupItem>
          </ToggleGroup>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="grid gap-3">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-28 w-full rounded-xl" />
              ))}
            </div>
          ) : visibleRows.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <PackageCheckIcon />
                </EmptyMedia>
                <EmptyTitle>Belum ada pesanan online</EmptyTitle>
                <EmptyDescription>
                  Pesanan marketplace yang perlu dikemas atau dikirim akan muncul
                  di sini.
                </EmptyDescription>
              </EmptyHeader>
              {(search || statusFilter !== "all" || methodFilter !== "all") && (
                <EmptyContent>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearch("")
                      setStatusFilter("all")
                      setMethodFilter("all")
                    }}
                  >
                    Reset Filter
                  </Button>
                </EmptyContent>
              )}
            </Empty>
          ) : (
            <div className="grid gap-4">
              {visibleRows.map((row) => {
                const tx = row.transaction
                const isPaid = tx?.payment_status === "paid"
                const recipient =
                  row.recipient_name || tx?.buyer_name_snapshot || "Pelanggan"
                const phone =
                  row.recipient_phone || tx?.buyer_phone_snapshot || null
                const isDone =
                  row.status === "delivered" || row.status === "picked_up"

                return (
                  <div
                    key={row.fulfillment_id}
                    className="grid gap-3 rounded-xl border bg-card p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold">
                          {tx?.no_invoice || row.transaction_id}
                        </span>
                        <Badge variant="secondary" className="gap-1">
                          {row.method === "delivery" ? (
                            <TruckIcon className="size-3" />
                          ) : (
                            <StoreIcon className="size-3" />
                          )}
                          {row.method === "delivery"
                            ? `Kurir${row.shipping_method ? ` (${row.shipping_method})` : ""}`
                            : "Ambil di Toko"}
                        </Badge>
                        {tx?.payment_status && (
                          <Badge
                            variant="outline"
                            className={getStatusBadgeClass(tx.payment_status)}
                          >
                            {formatStatusLabel(tx.payment_status)}
                          </Badge>
                        )}
                      </div>

                      <Badge
                        variant="outline"
                        className={getFulfillmentStatusBadgeClass(row.status)}
                      >
                        {formatStatusLabel(row.status)}
                      </Badge>
                    </div>

                    <div className="grid gap-1 text-sm text-muted-foreground sm:grid-cols-2">
                      <div className="flex items-center gap-1.5 text-foreground">
                        <span className="font-medium">{recipient}</span>
                        {phone && (
                          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                            <PhoneIcon className="size-3" />
                            {phone}
                          </span>
                        )}
                      </div>
                      <div className="flex items-start gap-1.5 text-xs">
                        <MapPinIcon className="mt-0.5 size-3.5 shrink-0" />
                        <span>
                          {row.method === "pickup"
                            ? row.store?.name
                              ? `Cabang: ${row.store.name}`
                              : "Pengambilan di toko"
                            : row.address || "-"}
                        </span>
                      </div>
                    </div>

                    {row.items.length > 0 && (
                      <div className="divide-y rounded-lg border bg-muted/25">
                        {row.items.map((item) => (
                          <div
                            key={item.item_id}
                            className="flex items-center justify-between gap-4 px-3.5 py-2 text-sm"
                          >
                            <span className="font-medium">
                              {item.nama_barang_snapshot}
                            </span>
                            <span className="shrink-0 text-muted-foreground tabular-nums">
                              × {item.qty} unit
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {(row.tracking_number || row.notes) && (
                      <div className="flex flex-wrap gap-x-6 gap-y-1 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                        {row.tracking_number && (
                          <span>
                            No. Resi:{" "}
                            <strong className="font-mono text-foreground">
                              {row.tracking_number}
                            </strong>
                          </span>
                        )}
                        {row.notes && (
                          <span>
                            Catatan:{" "}
                            <span className="text-foreground">{row.notes}</span>
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
                        <span className="tabular-nums">
                          Total item: {row.item_count} unit
                        </span>
                        {tx?.total_harga !== undefined && (
                          <span className="font-medium text-foreground tabular-nums">
                            Total:{" "}
                            {currency.format(Number(tx.total_harga || 0))}
                          </span>
                        )}
                        <span>
                          Dibuat:{" "}
                          {new Date(row.created_at).toLocaleString("id-ID")}
                        </span>
                      </div>

                      {canManage && !isDone && (
                        <Button
                          size="sm"
                          disabled={!isPaid}
                          onClick={() => openProcessSheet(row)}
                        >
                          <PackageCheckIcon data-icon="inline-start" />
                          {isPaid ? "Proses Pengiriman" : "Menunggu Bayar"}
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Right Sheet: Proses Pengiriman */}
      <Sheet
        open={Boolean(activeTarget)}
        onOpenChange={(open) => {
          if (!open) setActiveTarget(null)
        }}
      >
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
        >
          <SheetHeader className="border-b px-6 py-4">
            <SheetTitle>
              Proses Pengiriman — {activeTarget?.transaction?.no_invoice}
            </SheetTitle>
            <SheetDescription>
              Perbarui tahap pengemasan atau pengiriman pesanan pelanggan.
            </SheetDescription>
          </SheetHeader>

          <form
            onSubmit={handleSave}
            className="flex min-h-0 flex-1 flex-col"
          >
            <ScrollArea className="min-h-0 flex-1">
              <div className="grid gap-5 px-6 py-5">
                <Alert className="border-sky-500/40 bg-sky-500/10 text-sky-900 dark:text-sky-200">
                  {activeTarget?.method === "delivery" ? (
                    <TruckIcon className="size-4" />
                  ) : (
                    <StoreIcon className="size-4" />
                  )}
                  <AlertTitle>
                    {activeTarget?.method === "delivery"
                      ? "Pengiriman Kurir"
                      : "Ambil di Toko (Pickup)"}
                  </AlertTitle>
                  <AlertDescription className="text-current/80">
                    {activeTarget?.method === "delivery"
                      ? activeTarget.address || "Alamat pengiriman"
                      : activeTarget?.store?.name || "Cabang pickup"}
                  </AlertDescription>
                </Alert>

                <FieldGroup>
                  <Field>
                    <FieldLabel>Status Pengiriman</FieldLabel>
                    <Select
                      value={nextStatus}
                      onValueChange={(value) => setNextStatus(value ?? "")}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue>{selectedStatusLabel}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {activeStatusOptions.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>

                  {activeTarget?.method === "delivery" && (
                    <Field>
                      <FieldLabel>Nomor Resi (Tracking Number)</FieldLabel>
                      <Input
                        value={trackingNumber}
                        onChange={(event) =>
                          setTrackingNumber(event.target.value)
                        }
                        placeholder="Contoh: JNE-8829103456"
                      />
                      <FieldDescription>
                        Isi nomor resi saat paket diserahkan ke kurir.
                      </FieldDescription>
                    </Field>
                  )}

                  <Field>
                    <FieldLabel>Catatan Gudang (opsional)</FieldLabel>
                    <Textarea
                      className="min-h-24"
                      value={notes}
                      onChange={(event) => setNotes(event.target.value)}
                      placeholder="Contoh: Paket sudah dibungkus bubble wrap tebal & kartu garansi."
                    />
                  </Field>
                </FieldGroup>
              </div>
            </ScrollArea>

            <SheetFooter className="flex-row justify-end gap-2 border-t px-6 py-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setActiveTarget(null)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={saving || !nextStatus}>
                {saving ? "Menyimpan..." : "Simpan Status"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </main>
  )
}
