import { useCallback, useEffect, useMemo, useState } from "react"
import {
  BanIcon,
  BanknoteIcon,
  CreditCardIcon,
  FileTextIcon,
  PrinterIcon,
  QrCodeIcon,
  ReceiptIcon,
  RefreshCwIcon,
  SearchIcon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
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
  getPaymentMethodBadgeClass,
  getStatusBadgeClass,
} from "../../../lib/formatters"
import { useAuth } from "../../auth/AuthContext"
import {
  cancelPosTransaction,
  getPosTransaction,
  getTodayPosTransactions,
  type PosTransaction,
} from "../../../lib/api"

const currency = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
})
const formatCurrency = (value: number | string) => currency.format(Number(value || 0))

const CANCEL_REASON_PRESETS = [
  "Salah input item",
  "Pembeli batal",
  "Salah metode bayar",
] as const

const PAYMENT_METHOD_CARDS = [
  { key: "tunai", label: "Tunai (Laci Kasir)", icon: BanknoteIcon },
  { key: "QRIS", label: "QRIS", icon: QrCodeIcon },
  { key: "debit", label: "Debit (EDC)", icon: CreditCardIcon },
] as const

function getTransactionItemCount(t: PosTransaction): number {
  if (typeof t.item_count === "number") return t.item_count
  return t.items?.reduce((sum, item) => sum + item.qty, 0) ?? 0
}

export default function SalesDailyPage() {
  const { session, can } = useAuth()
  const canCancel = can("tps.pos.create")

  const [transactions, setTransactions] = useState<PosTransaction[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  // Search & touch filters
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<"all" | "completed" | "canceled">("all")
  const [methodFilter, setMethodFilter] = useState<"all" | "tunai" | "QRIS" | "debit">("all")

  // Right-side Detail Sheet
  const [detailOpen, setDetailOpen] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [selected, setSelected] = useState<PosTransaction | null>(null)

  // Cancel confirmation Dialog
  const [cancelTarget, setCancelTarget] = useState<PosTransaction | null>(null)
  const [cancelReason, setCancelReason] = useState("")
  const [cancelTouched, setCancelTouched] = useState(false)
  const [canceling, setCanceling] = useState(false)

  const loadTransactions = useCallback(async () => {
    if (!session?.access_token) return
    setRefreshing(true)
    try {
      setTransactions(await getTodayPosTransactions(session.access_token))
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Sales harian gagal dimuat."
      )
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [session?.access_token])

  useEffect(() => {
    void loadTransactions()
  }, [loadTransactions])

  const completed = useMemo(
    () =>
      transactions.filter(
        (t) => t.payment_status === "paid" && t.status !== "canceled"
      ),
    [transactions]
  )
  const canceled = useMemo(
    () => transactions.filter((t) => t.status === "canceled"),
    [transactions]
  )
  const totalSales = useMemo(
    () => completed.reduce((sum, t) => sum + Number(t.total_harga), 0),
    [completed]
  )
  const totalItems = useMemo(
    () => completed.reduce((sum, t) => sum + getTransactionItemCount(t), 0),
    [completed]
  )

  // Shift reconciliation breakdown by payment method (completed only)
  const methodRecap = useMemo(() => {
    const recap: Record<string, { amount: number; count: number }> = {
      tunai: { amount: 0, count: 0 },
      QRIS: { amount: 0, count: 0 },
      debit: { amount: 0, count: 0 },
    }
    for (const t of completed) {
      const key =
        t.payment_method.toLowerCase() === "qris"
          ? "QRIS"
          : t.payment_method.toLowerCase()
      if (!recap[key]) recap[key] = { amount: 0, count: 0 }
      recap[key].amount += Number(t.total_harga)
      recap[key].count += 1
    }
    return recap
  }, [completed])

  const filteredTransactions = useMemo(() => {
    const query = search.toLowerCase().trim()
    return transactions.filter((t) => {
      if (statusFilter === "completed" && t.status === "canceled") return false
      if (statusFilter === "canceled" && t.status !== "canceled") return false
      if (
        methodFilter !== "all" &&
        t.payment_method.toLowerCase() !== methodFilter.toLowerCase()
      ) {
        return false
      }
      if (!query) return true
      return [t.no_invoice, t.buyer_name_snapshot, t.buyer_phone_snapshot].some(
        (field) => field?.toLowerCase().includes(query)
      )
    })
  }, [transactions, statusFilter, methodFilter, search])

  async function openDetail(transaction: PosTransaction) {
    if (!session?.access_token) return
    setSelected(transaction)
    setDetailOpen(true)
    setDetailLoading(true)
    try {
      const full = await getPosTransaction(
        session.access_token,
        transaction.transaction_id
      )
      setSelected(full)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Detail transaksi gagal dimuat."
      )
    } finally {
      setDetailLoading(false)
    }
  }

  function openCancelDialog(transaction: PosTransaction) {
    setCancelTarget(transaction)
    setCancelReason("")
    setCancelTouched(false)
  }

  async function confirmCancelTransaction(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setCancelTouched(true)
    if (!session?.access_token || !cancelTarget) return
    const trimmedReason = cancelReason.trim()
    if (!trimmedReason) return

    setCanceling(true)
    try {
      const updated = await cancelPosTransaction(
        session.access_token,
        cancelTarget.transaction_id,
        trimmedReason
      )
      toast.success(
        `Transaksi ${cancelTarget.no_invoice} dibatalkan dan stok dikembalikan.`
      )
      setCancelTarget(null)
      setSelected(updated)
      await loadTransactions()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Transaksi gagal dibatalkan."
      )
    } finally {
      setCanceling(false)
    }
  }

  const hasActiveFilters =
    Boolean(search.trim()) || statusFilter !== "all" || methodFilter !== "all"

  if (!session) return null

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Sales Harian</h1>
          <p className="text-sm text-muted-foreground">
            Rekap penjualan dan rekonsiliasi laci kasir hari ini (WIB).
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-11 px-4"
          onClick={() => void loadTransactions()}
          disabled={refreshing}
        >
          <RefreshCwIcon
            data-icon="inline-start"
            className={refreshing ? "animate-spin" : undefined}
          />
          Refresh
        </Button>
      </div>

      {/* Primary KPI Summary (4 cards) */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <SummaryCard
          title="Total Penjualan"
          value={formatCurrency(totalSales)}
        />
        <SummaryCard
          title="Transaksi Berhasil"
          value={String(completed.length)}
        />
        <SummaryCard title="Item Terjual" value={String(totalItems)} />
        <SummaryCard title="Transaksi Batal" value={String(canceled.length)} />
      </div>

      {/* Payment Method Shift Reconciliation Strip (Clickable quick filter) */}
      <section aria-label="Rekap metode pembayaran" className="grid gap-3 sm:grid-cols-3">
        {PAYMENT_METHOD_CARDS.map((item) => {
          const Icon = item.icon
          const stats = methodRecap[item.key] ?? { amount: 0, count: 0 }
          const active = methodFilter === item.key
          return (
            <Card
              key={item.key}
              role="button"
              tabIndex={0}
              aria-pressed={active}
              onClick={() =>
                setMethodFilter((current) =>
                  current === item.key ? "all" : item.key
                )
              }
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault()
                  setMethodFilter((current) =>
                    current === item.key ? "all" : item.key
                  )
                }
              }}
              className={cn(
                "cursor-pointer transition-colors",
                active && "ring-2 ring-primary bg-accent/40"
              )}
            >
              <CardContent className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="text-xs font-medium text-muted-foreground">
                    {item.label}
                  </span>
                  <span className="truncate text-lg font-semibold tabular-nums">
                    {formatCurrency(stats.amount)}
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {stats.count} transaksi berhasil
                  </span>
                </div>
                <div className="grid size-10 shrink-0 place-items-center rounded-lg border bg-background text-muted-foreground">
                  <Icon className="size-5" />
                </div>
              </CardContent>
            </Card>
          )
        })}
      </section>

      {/* Transaction List Card with Search & Touch Filters */}
      <Card>
        <CardHeader className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2">
              <span>Riwayat Transaksi Hari Ini</span>
              <Badge variant="secondary" className="tabular-nums">
                {filteredTransactions.length}
              </Badge>
            </CardTitle>

            <div className="w-full sm:w-80">
              <InputGroup className="h-11">
                <InputGroupAddon align="inline-start">
                  <SearchIcon />
                </InputGroupAddon>
                <InputGroupInput
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Cari invoice, pembeli, no. HP..."
                  aria-label="Cari transaksi harian"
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

          {/* Touch Filter Toolbars */}
          <div className="flex flex-wrap items-center gap-3">
            <ToggleGroup
              value={[statusFilter]}
              onValueChange={(values) => {
                const next = values.find((v) => v !== statusFilter) ?? values[0]
                if (next) setStatusFilter(next as typeof statusFilter)
              }}
              variant="outline"
              className="flex flex-wrap gap-1.5"
            >
              <ToggleGroupItem value="all" className="h-10 px-3.5 text-sm">
                Semua Status
              </ToggleGroupItem>
              <ToggleGroupItem value="completed" className="h-10 px-3.5 text-sm">
                Berhasil
              </ToggleGroupItem>
              <ToggleGroupItem value="canceled" className="h-10 px-3.5 text-sm">
                Batal
              </ToggleGroupItem>
            </ToggleGroup>

            <ToggleGroup
              value={[methodFilter]}
              onValueChange={(values) => {
                const next = values.find((v) => v !== methodFilter) ?? values[0]
                if (next) setMethodFilter(next as typeof methodFilter)
              }}
              variant="outline"
              className="flex flex-wrap gap-1.5"
            >
              <ToggleGroupItem value="all" className="h-10 px-3.5 text-sm">
                Semua Metode
              </ToggleGroupItem>
              <ToggleGroupItem value="tunai" className="h-10 px-3.5 text-sm">
                Tunai
              </ToggleGroupItem>
              <ToggleGroupItem value="QRIS" className="h-10 px-3.5 text-sm">
                QRIS
              </ToggleGroupItem>
              <ToggleGroupItem value="debit" className="h-10 px-3.5 text-sm">
                Debit
              </ToggleGroupItem>
            </ToggleGroup>

            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                className="h-10 px-3 text-sm"
                onClick={() => {
                  setSearch("")
                  setStatusFilter("all")
                  setMethodFilter("all")
                }}
              >
                Reset Filter
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="flex flex-col gap-3">
              {[1, 2, 3, 4].map((idx) => (
                <Skeleton key={idx} className="h-14 w-full" />
              ))}
            </div>
          ) : filteredTransactions.length === 0 ? (
            <Empty className="border-0 py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ReceiptIcon />
                </EmptyMedia>
                <EmptyTitle>
                  {hasActiveFilters
                    ? "Tidak ada transaksi yang cocok"
                    : "Belum ada transaksi hari ini"}
                </EmptyTitle>
                <EmptyDescription>
                  {hasActiveFilters
                    ? "Coba ubah filter status, metode pembayaran, atau kata kunci pencarian."
                    : "Transaksi POS yang diselesaikan hari ini akan muncul di sini."}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <>
              {/* Desktop & Tablet Landscape Table */}
              <div className="hidden overflow-x-auto md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Invoice</TableHead>
                      <TableHead>Pembeli</TableHead>
                      <TableHead>Waktu</TableHead>
                      <TableHead>Metode</TableHead>
                      <TableHead className="text-right">Item</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredTransactions.map((transaction) => (
                      <TableRow
                        key={transaction.transaction_id}
                        className="cursor-pointer"
                        onClick={() => void openDetail(transaction)}
                      >
                        <TableCell className="font-mono font-medium">
                          {transaction.no_invoice}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col">
                            <span>{transaction.buyer_name_snapshot}</span>
                            <span className="text-xs text-muted-foreground tabular-nums">
                              {transaction.buyer_phone_snapshot}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="tabular-nums">
                          {new Date(
                            transaction.tanggal_transaksi
                          ).toLocaleTimeString("id-ID", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={cn(
                              "uppercase font-medium",
                              getPaymentMethodBadgeClass(transaction.payment_method)
                            )}
                          >
                            {transaction.payment_method}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {getTransactionItemCount(transaction)}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {formatCurrency(transaction.total_harga)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={cn(
                              "font-medium",
                              getStatusBadgeClass(transaction.status)
                            )}
                          >
                            {transaction.status === "canceled"
                              ? "Batal"
                              : "Berhasil"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            variant="outline"
                            className="h-11 px-4"
                            onClick={(event) => {
                              event.stopPropagation()
                              void openDetail(transaction)
                            }}
                          >
                            <FileTextIcon data-icon="inline-start" />
                            Detail
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Portrait Tablet & Mobile Touch Card List */}
              <div className="flex flex-col gap-3 md:hidden">
                {filteredTransactions.map((transaction) => (
                  <button
                    key={transaction.transaction_id}
                    type="button"
                    onClick={() => void openDetail(transaction)}
                    className="flex flex-col gap-2.5 rounded-lg border bg-card p-4 text-left transition-colors active:bg-accent/50"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-mono text-sm font-semibold">
                          {transaction.no_invoice}
                        </p>
                        <p className="truncate text-sm text-muted-foreground">
                          {transaction.buyer_name_snapshot} ·{" "}
                          <span className="tabular-nums">
                            {new Date(
                              transaction.tanggal_transaksi
                            ).toLocaleTimeString("id-ID", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </p>
                      </div>
                      <Badge
                        variant="outline"
                        className={cn(
                          "font-medium",
                          getStatusBadgeClass(transaction.status)
                        )}
                      >
                        {transaction.status === "canceled" ? "Batal" : "Berhasil"}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge
                          variant="outline"
                          className={cn(
                            "uppercase font-medium",
                            getPaymentMethodBadgeClass(transaction.payment_method)
                          )}
                        >
                          {transaction.payment_method}
                        </Badge>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {getTransactionItemCount(transaction)} item
                        </span>
                      </div>
                      <span className="text-base font-semibold tabular-nums">
                        {formatCurrency(transaction.total_harga)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Right-Side Transaction Detail Sheet */}
      <Sheet open={detailOpen} onOpenChange={setDetailOpen}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
          <SheetHeader className="border-b px-6 py-4">
            <div className="flex items-center gap-2 pr-8">
              <SheetTitle className="font-mono text-base">
                {selected?.no_invoice ?? "Detail Transaksi"}
              </SheetTitle>
              {selected && (
                <Badge
                  variant="outline"
                  className={cn(
                    "font-medium",
                    getStatusBadgeClass(selected.status)
                  )}
                >
                  {selected.status === "canceled" ? "Batal" : "Berhasil"}
                </Badge>
              )}
            </div>
            <SheetDescription>
              {selected
                ? new Date(selected.tanggal_transaksi).toLocaleString("id-ID")
                : "Memuat detail transaksi..."}
            </SheetDescription>
          </SheetHeader>

          <ScrollArea className="min-h-0 flex-1">
            {detailLoading && !selected?.items ? (
              <div className="flex flex-col gap-3 px-6 py-5">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-20 w-full" />
              </div>
            ) : selected ? (
              <div className="flex flex-col gap-5 px-6 py-5">
                <div className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/30 p-3.5 text-sm">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs text-muted-foreground">Pembeli</span>
                    <span className="font-medium">
                      {selected.buyer_name_snapshot}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs text-muted-foreground">No. HP</span>
                    <span className="tabular-nums">
                      {selected.buyer_phone_snapshot}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs text-muted-foreground">Metode</span>
                    <span className="uppercase font-medium">
                      {selected.payment_method}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs text-muted-foreground">
                      Jumlah Item
                    </span>
                    <span className="tabular-nums font-medium">
                      {getTransactionItemCount(selected)} unit
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5">
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Rincian Item
                  </p>
                  {selected.items?.length ? (
                    selected.items.map((item) => (
                      <div
                        key={item.item_id}
                        className="flex items-start justify-between gap-4 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-medium leading-snug">
                            {item.nama_barang_snapshot}
                          </p>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {formatCurrency(item.harga_satuan)} × {item.qty}
                          </p>
                        </div>
                        <span className="shrink-0 font-medium tabular-nums">
                          {formatCurrency(item.subtotal)}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Tidak ada rincian item.
                    </p>
                  )}
                </div>

                <Separator />

                <div className="flex flex-col gap-2 text-sm">
                  <div className="flex justify-between text-base font-bold">
                    <span>Total Penjualan</span>
                    <span className="tabular-nums">
                      {formatCurrency(selected.total_harga)}
                    </span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Dibayar</span>
                    <span className="tabular-nums">
                      {formatCurrency(
                        selected.paid_amount ?? selected.total_harga
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Kembalian</span>
                    <span className="tabular-nums font-medium text-foreground">
                      {formatCurrency(selected.change_amount ?? 0)}
                    </span>
                  </div>
                </div>
              </div>
            ) : null}
          </ScrollArea>

          {selected && (
            <SheetFooter className="flex flex-col gap-2 border-t px-6 py-4 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                className="h-11 flex-1"
                onClick={() => window.print()}
              >
                <PrinterIcon data-icon="inline-start" />
                Cetak Ulang Struk
              </Button>
              {canCancel && selected.status !== "canceled" && (
                <Button
                  type="button"
                  variant="destructive"
                  className="h-11 flex-1"
                  onClick={() => openCancelDialog(selected)}
                >
                  <BanIcon data-icon="inline-start" />
                  Batalkan Transaksi
                </Button>
              )}
            </SheetFooter>
          )}
        </SheetContent>
      </Sheet>

      {/* Cancel Confirmation Dialog with 1-Tap Reason Chips */}
      <Dialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open && !canceling) setCancelTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Batalkan {cancelTarget?.no_invoice}?</DialogTitle>
            <DialogDescription>
              Pembatalan bersifat permanen dan stok produk yang terjual akan
              dikembalikan ke gudang pusat.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(event) => void confirmCancelTransaction(event)}
            className="flex flex-col gap-4"
          >
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                Pilih Alasan Cepat
              </span>
              <div className="flex flex-wrap gap-2">
                {CANCEL_REASON_PRESETS.map((preset) => (
                  <Button
                    key={preset}
                    type="button"
                    variant={cancelReason === preset ? "default" : "outline"}
                    className="h-10 px-3 text-sm"
                    onClick={() => {
                      setCancelReason(preset)
                      setCancelTouched(true)
                    }}
                  >
                    {preset}
                  </Button>
                ))}
              </div>
            </div>

            <FieldGroup>
              <Field data-invalid={cancelTouched && !cancelReason.trim() ? true : undefined}>
                <FieldLabel htmlFor="cancel-reason">
                  Alasan pembatalan
                </FieldLabel>
                <Input
                  id="cancel-reason"
                  className="h-11"
                  value={cancelReason}
                  onChange={(event) => setCancelReason(event.target.value)}
                  onBlur={() => setCancelTouched(true)}
                  aria-invalid={cancelTouched && !cancelReason.trim() ? true : undefined}
                  placeholder="Pilih alasan cepat di atas atau ketik manual..."
                  required
                />
                {cancelTouched && !cancelReason.trim() && (
                  <FieldDescription className="text-destructive">
                    Alasan pembatalan wajib dipilih atau diisi.
                  </FieldDescription>
                )}
              </Field>
            </FieldGroup>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-11"
                disabled={canceling}
                onClick={() => setCancelTarget(null)}
              >
                Tutup
              </Button>
              <Button
                type="submit"
                variant="destructive"
                className="h-11 px-5"
                disabled={canceling || !cancelReason.trim()}
              >
                <BanIcon data-icon="inline-start" />
                {canceling ? "Membatalkan..." : "Ya, Batalkan Transaksi"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function SummaryCard({ title, value }: { title: string; value: string }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-1.5">
        <p className="text-xs font-medium text-muted-foreground">{title}</p>
        <p className="text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">
          {value}
        </p>
      </CardContent>
    </Card>
  )
}
