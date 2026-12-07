import { useCallback, useEffect, useState } from "react"
import { Link } from "react-router"
import { AlertTriangleIcon, ArrowRightIcon, RefreshCwIcon } from "lucide-react"
import { toast } from "sonner"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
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
  formatStatusLabel,
  getRfmSegmentBadgeClass,
  getStatusBadgeClass,
} from "../../../../lib/formatters"
import { getEisAnalytics } from "../../../../lib/eis-api"
import type { EisAnalyticsResponse } from "../../../../lib/eis-types"
import { useAuth } from "../../../auth/AuthContext"

const isoDate = (d: Date) => d.toISOString().slice(0, 10)
const money = (v: number) => `Rp ${Math.round(v).toLocaleString("id-ID")}`
const today = new Date()
const defaultFrom = new Date(today.getTime() - 29 * 24 * 60 * 60 * 1000)

type TabKey = "profitability" | "inventory" | "suppliers" | "rfm"

export default function EisAnalyticsPage() {
  const { session } = useAuth()
  const [tab, setTab] = useState<TabKey>("profitability")
  const [dateFrom, setDateFrom] = useState(isoDate(defaultFrom))
  const [dateTo, setDateTo] = useState(isoDate(today))
  const [category, setCategory] = useState("")
  const [brand, setBrand] = useState("")
  const [data, setData] = useState<EisAnalyticsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!session) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      setData(
        await getEisAnalytics(session.access_token, {
          date_from: dateFrom,
          date_to: dateTo,
          category: category || undefined,
          brand: brand || undefined,
        })
      )
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal memuat analitik drill-down EIS."
      setError(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }, [session, dateFrom, dateTo, category, brand])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <main className="grid gap-6 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-5">
        <div className="max-w-2xl space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">
            Analitik Profitabilitas, Persediaan, Supplier &amp; RFM
          </h1>
          <p className="text-sm text-muted-foreground">
            Telusuri kinerja dari tingkat kategori dan brand hingga SKU individual, nilai aset
            persediaan, performa supplier, dan segmentasi pelanggan RFM.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div className="grid gap-1">
            <label htmlFor="an-from" className="text-xs text-muted-foreground">
              Mulai
            </label>
            <Input
              id="an-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-9"
            />
          </div>
          <div className="grid gap-1">
            <label htmlFor="an-to" className="text-xs text-muted-foreground">
              Sampai
            </label>
            <Input
              id="an-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-9"
            />
          </div>
          <Button type="button" variant="outline" onClick={() => void load()} disabled={loading}>
            <RefreshCwIcon data-icon="inline-start" className={loading ? "animate-spin" : ""} />
            Terapkan
          </Button>
        </div>
      </header>

      <ToggleGroup
        value={[tab]}
        onValueChange={(vals) => {
          const picked = vals[0] as TabKey | undefined
          if (picked) setTab(picked)
        }}
      >
        <ToggleGroupItem value="profitability">Drill-Down Profitabilitas</ToggleGroupItem>
        <ToggleGroupItem value="inventory">Nilai &amp; Kesehatan Persediaan</ToggleGroupItem>
        <ToggleGroupItem value="suppliers">Performa Supplier</ToggleGroupItem>
        <ToggleGroupItem value="rfm">Segmentasi Pelanggan (RFM)</ToggleGroupItem>
      </ToggleGroup>

      {loading && !data ? (
        <Card>
          <CardContent className="grid gap-3 pt-6">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-44 w-full" />
          </CardContent>
        </Card>
      ) : error ? (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle>Analitik Gagal Dimuat</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-4">
            <span>{error}</span>
            <Button type="button" size="sm" variant="outline" onClick={() => void load()}>
              Coba Lagi
            </Button>
          </AlertDescription>
        </Alert>
      ) : tab === "profitability" ? (
        <section className="grid gap-6">
          {(category || brand) && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-muted-foreground">Filter drill-down aktif:</span>
              {category && <Badge variant="secondary">Kategori: {category}</Badge>}
              {brand && <Badge variant="secondary">Brand: {brand}</Badge>}
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setCategory("")
                  setBrand("")
                }}
              >
                Reset Filter
              </Button>
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Ringkasan per Kategori</CardTitle>
                <CardDescription>Klik nama kategori untuk menyaring detail SKU.</CardDescription>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                {(data?.by_category ?? []).length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    Belum ada data penjualan produk pada periode ini.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Kategori</TableHead>
                        <TableHead className="text-right">Qty</TableHead>
                        <TableHead className="text-right">Pendapatan</TableHead>
                        <TableHead className="text-right">Profit</TableHead>
                        <TableHead className="text-right">Margin</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data!.by_category.map((row) => (
                        <TableRow key={row.category}>
                          <TableCell>
                            <button
                              type="button"
                              onClick={() => setCategory(row.category)}
                              className="font-medium underline-offset-4 hover:underline"
                            >
                              {row.category}
                            </button>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{row.quantity_sold}</TableCell>
                          <TableCell className="text-right tabular-nums">{money(row.revenue)}</TableCell>
                          <TableCell className="text-right tabular-nums">{money(row.profit)}</TableCell>
                          <TableCell className="text-right tabular-nums">{row.margin_pct.toFixed(1)}%</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Ringkasan per Brand</CardTitle>
                <CardDescription>Klik nama brand untuk menyaring detail SKU.</CardDescription>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                {(data?.by_brand ?? []).length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    Belum ada data brand pada periode ini.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Brand</TableHead>
                        <TableHead className="text-right">Qty</TableHead>
                        <TableHead className="text-right">Pendapatan</TableHead>
                        <TableHead className="text-right">Margin</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data!.by_brand.map((row) => (
                        <TableRow key={row.brand}>
                          <TableCell>
                            <button
                              type="button"
                              onClick={() => setBrand(row.brand)}
                              className="font-medium underline-offset-4 hover:underline"
                            >
                              {row.brand}
                            </button>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{row.quantity_sold}</TableCell>
                          <TableCell className="text-right tabular-nums">{money(row.revenue)}</TableCell>
                          <TableCell className="text-right tabular-nums">{row.margin_pct.toFixed(1)}%</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Detail Profitabilitas Produk</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {(data?.products ?? []).length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Belum ada detail produk pada filter ini.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Produk</TableHead>
                      <TableHead>Kategori</TableHead>
                      <TableHead className="text-right">Terjual</TableHead>
                      <TableHead className="text-right">Pendapatan</TableHead>
                      <TableHead className="text-right">HPP</TableHead>
                      <TableHead className="text-right">Profit</TableHead>
                      <TableHead className="text-right">Margin</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data!.products.map((p) => (
                      <TableRow key={p.product_id}>
                        <TableCell className="font-medium">{p.product_name}</TableCell>
                        <TableCell className="text-muted-foreground">{p.category}</TableCell>
                        <TableCell className="text-right tabular-nums">{p.quantity_sold}</TableCell>
                        <TableCell className="text-right tabular-nums">{money(p.revenue)}</TableCell>
                        <TableCell className="text-right tabular-nums">{money(p.total_cost)}</TableCell>
                        <TableCell
                          className={cn(
                            "text-right tabular-nums",
                            p.profit < 0 && "font-semibold text-destructive"
                          )}
                        >
                          {money(p.profit)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{p.margin_pct.toFixed(1)}%</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </section>
      ) : tab === "inventory" ? (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Snapshot Nilai &amp; Status Persediaan</CardTitle>
              <CardDescription className="tabular-nums">
                Tanggal snapshot: {data?.inventory.snapshot_date ?? "-"} · Total Nilai:{" "}
                {money(data?.inventory.total_value ?? 0)} ({data?.inventory.total_units ?? 0} unit)
              </CardDescription>
            </div>
            <Button size="sm" variant="outline" render={<Link to="/internal/dss/RESTOCK" />}>
              Buka DSS Restock
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {(data?.inventory.items ?? []).length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Belum ada snapshot persediaan. Jalankan Sinkronisasi Data EIS di Executive Overview.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Produk</TableHead>
                    <TableHead>Kategori</TableHead>
                    <TableHead className="text-right">Stok</TableHead>
                    <TableHead className="text-right">ROP</TableHead>
                    <TableHead className="text-right">HPP/Unit</TableHead>
                    <TableHead className="text-right">Nilai Aset</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data!.inventory.items.map((item) => (
                    <TableRow key={item.product_id}>
                      <TableCell className="font-medium">{item.product_name}</TableCell>
                      <TableCell className="text-muted-foreground">{item.category ?? "-"}</TableCell>
                      <TableCell className="text-right tabular-nums">{item.stock_quantity}</TableCell>
                      <TableCell className="text-right tabular-nums">{item.reorder_point}</TableCell>
                      <TableCell className="text-right tabular-nums">{money(item.unit_cost)}</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {money(item.inventory_value)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={cn("font-medium", getStatusBadgeClass(item.stock_status))}
                        >
                          {formatStatusLabel(item.stock_status)}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      ) : tab === "suppliers" ? (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Snapshot Performa Supplier</CardTitle>
              <CardDescription>
                Tanggal snapshot: {data?.suppliers.snapshot_date ?? "-"}
              </CardDescription>
            </div>
            <Button size="sm" variant="outline" render={<Link to="/internal/dss/SUPPLIER" />}>
              Evaluasi di DSS Supplier
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {(data?.suppliers.items ?? []).length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Belum ada snapshot kinerja supplier.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Supplier</TableHead>
                    <TableHead className="text-right">PO</TableHead>
                    <TableHead className="text-right">Dipesan</TableHead>
                    <TableHead className="text-right">Diterima</TableHead>
                    <TableHead className="text-right">Fill Rate</TableHead>
                    <TableHead className="text-right">Defect Rate</TableHead>
                    <TableHead className="text-right">On-Time Rate</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data!.suppliers.items.map((sup) => (
                    <TableRow key={sup.supplier_id}>
                      <TableCell className="font-medium">{sup.supplier_name}</TableCell>
                      <TableCell className="text-right tabular-nums">{sup.purchase_order_count}</TableCell>
                      <TableCell className="text-right tabular-nums">{sup.quantity_ordered}</TableCell>
                      <TableCell className="text-right tabular-nums">{sup.quantity_received}</TableCell>
                      <TableCell className="text-right tabular-nums">{sup.fill_rate_percent.toFixed(1)}%</TableCell>
                      <TableCell className="text-right tabular-nums">{sup.defect_rate_percent.toFixed(1)}%</TableCell>
                      <TableCell className="text-right tabular-nums">{sup.on_time_rate_percent.toFixed(1)}%</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      ) : (
        <section className="grid gap-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {(data?.rfm.segments ?? []).map((seg) => (
              <Card key={seg.segment}>
                <CardHeader className="pb-2">
                  <Badge
                    variant="outline"
                    className={cn("w-fit font-medium", getRfmSegmentBadgeClass(seg.segment))}
                  >
                    {seg.segment}
                  </Badge>
                  <CardTitle className="text-xl tabular-nums">{seg.customers} pelanggan</CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground tabular-nums">
                  {money(seg.total_monetary)}
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Daftar Pelanggan Prioritas RFM (Snapshot: {data?.rfm.snapshot_date ?? "-"})
              </CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {(data?.rfm.top_customers ?? []).length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Belum ada histori transaksi pelanggan untuk segmentasi RFM.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Pelanggan</TableHead>
                      <TableHead>Segmen</TableHead>
                      <TableHead className="text-right">Recency (Hari)</TableHead>
                      <TableHead className="text-right">Frekuensi</TableHead>
                      <TableHead className="text-right">Total Belanja</TableHead>
                      <TableHead className="text-right">Skor R-F-M</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data!.rfm.top_customers.map((c) => (
                      <TableRow key={c.customer_id}>
                        <TableCell className="font-medium">{c.customer_name}</TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={cn("font-medium", getRfmSegmentBadgeClass(c.segment))}
                          >
                            {c.segment}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{c.recency_days}</TableCell>
                        <TableCell className="text-right tabular-nums">{c.frequency_count}</TableCell>
                        <TableCell className="text-right tabular-nums">{money(c.monetary_total)}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {c.r_score}-{c.f_score}-{c.m_score}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </section>
      )}
    </main>
  )
}
