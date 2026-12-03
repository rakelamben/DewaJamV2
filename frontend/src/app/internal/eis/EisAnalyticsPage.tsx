import { useCallback, useEffect, useState } from "react"
import { Link } from "react-router"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { useAuth } from "../../../auth/AuthContext"
import { getEisAnalytics } from "../../../../lib/eis-api"
import type { EisAnalyticsResponse } from "../../../../lib/eis-types"
import { toast } from "sonner"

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
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
            EIS / Multi-Level Drill-Down & Segmentasi
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            Analitik Profitabilitas, Persediaan, Supplier & RFM
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Telusuri kinerja dari tingkat kategori dan brand hingga SKU individual, aset persediaan,
            performa supplier, dan segmentasi pelanggan RFM.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label htmlFor="an-from" className="mb-1 block text-xs text-muted-foreground">
              Mulai
            </label>
            <Input id="an-from" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="h-10" />
          </div>
          <div>
            <label htmlFor="an-to" className="mb-1 block text-xs text-muted-foreground">
              Sampai
            </label>
            <Input id="an-to" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="h-10" />
          </div>
          <Button type="button" variant="outline" onClick={() => void load()} disabled={loading} className="min-h-10">
            Terapkan
          </Button>
        </div>
      </header>

      <div role="tablist" aria-label="Kategori analitik EIS" className="flex flex-wrap gap-2 border-b pb-3">
        {(
          [
            ["profitability", "Drill-Down Profitabilitas"],
            ["inventory", "Nilai & Kesehatan Persediaan"],
            ["suppliers", "Performa Supplier"],
            ["rfm", "Segmentasi Pelanggan (RFM)"],
          ] as Array<[TabKey, string]>
        ).map(([key, label]) => (
          <Button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            variant={tab === key ? "default" : "outline"}
            onClick={() => setTab(key)}
            className="min-h-10"
          >
            {label}
          </Button>
        ))}
      </div>

      {loading && !data ? (
        <Card>
          <CardContent className="h-64 animate-pulse bg-muted/40" />
        </Card>
      ) : error ? (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardHeader>
            <CardTitle className="text-base text-destructive">Analitik Gagal Dimuat</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between gap-4 text-sm">
            <p className="text-muted-foreground">{error}</p>
            <Button type="button" variant="outline" onClick={() => void load()}>
              Coba Lagi
            </Button>
          </CardContent>
        </Card>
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
                <CardTitle className="text-base">Ringkasan per Kategori (Klik untuk Drill-Down)</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                {(data?.by_category ?? []).length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">Belum ada data penjualan produk.</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs text-muted-foreground">
                        <th className="p-2">Kategori</th>
                        <th className="p-2 text-right">Qty</th>
                        <th className="p-2 text-right">Pendapatan</th>
                        <th className="p-2 text-right">Profit</th>
                        <th className="p-2 text-right">Margin</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data!.by_category.map((row) => (
                        <tr key={row.category} className="border-b last:border-0">
                          <td className="p-2">
                            <button
                              type="button"
                              onClick={() => setCategory(row.category)}
                              className="font-medium underline-offset-4 hover:underline"
                            >
                              {row.category}
                            </button>
                          </td>
                          <td className="p-2 text-right font-mono">{row.quantity_sold}</td>
                          <td className="p-2 text-right font-mono">{money(row.revenue)}</td>
                          <td className="p-2 text-right font-mono">{money(row.profit)}</td>
                          <td className="p-2 text-right font-mono">{row.margin_pct.toFixed(1)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Ringkasan per Brand (Klik untuk Drill-Down)</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                {(data?.by_brand ?? []).length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">Belum ada data brand.</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs text-muted-foreground">
                        <th className="p-2">Brand</th>
                        <th className="p-2 text-right">Qty</th>
                        <th className="p-2 text-right">Pendapatan</th>
                        <th className="p-2 text-right">Margin</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data!.by_brand.map((row) => (
                        <tr key={row.brand} className="border-b last:border-0">
                          <td className="p-2">
                            <button
                              type="button"
                              onClick={() => setBrand(row.brand)}
                              className="font-medium underline-offset-4 hover:underline"
                            >
                              {row.brand}
                            </button>
                          </td>
                          <td className="p-2 text-right font-mono">{row.quantity_sold}</td>
                          <td className="p-2 text-right font-mono">{money(row.revenue)}</td>
                          <td className="p-2 text-right font-mono">{row.margin_pct.toFixed(1)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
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
                <p className="py-6 text-center text-sm text-muted-foreground">Belum ada detail produk.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="p-2">Produk</th>
                      <th className="p-2">Kategori</th>
                      <th className="p-2 text-right">Terjual</th>
                      <th className="p-2 text-right">Pendapatan</th>
                      <th className="p-2 text-right">HPP</th>
                      <th className="p-2 text-right">Profit</th>
                      <th className="p-2 text-right">Margin</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data!.products.map((p) => (
                      <tr key={p.product_id} className="border-b last:border-0">
                        <td className="p-2 font-medium">{p.product_name}</td>
                        <td className="p-2 text-muted-foreground">{p.category}</td>
                        <td className="p-2 text-right font-mono">{p.quantity_sold}</td>
                        <td className="p-2 text-right font-mono">{money(p.revenue)}</td>
                        <td className="p-2 text-right font-mono">{money(p.total_cost)}</td>
                        <td className={`p-2 text-right font-mono ${p.profit < 0 ? "text-destructive font-semibold" : ""}`}>
                          {money(p.profit)}
                        </td>
                        <td className="p-2 text-right font-mono">{p.margin_pct.toFixed(1)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </section>
      ) : tab === "inventory" ? (
        <Card>
          <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Snapshot Nilai & Status Persediaan</CardTitle>
              <p className="text-xs text-muted-foreground">
                Tanggal snapshot: {data?.inventory.snapshot_date ?? "-"} | Total Nilai:{" "}
                {money(data?.inventory.total_value ?? 0)} ({data?.inventory.total_units ?? 0} unit)
              </p>
            </div>
            <Link to="/internal/dss/RESTOCK">
              <Button type="button" size="sm" variant="outline">
                Buka DSS Restock
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {(data?.inventory.items ?? []).length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Belum ada snapshot persediaan. Jalankan Sinkronisasi ETL EIS di Executive Overview.
              </p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="p-2">Produk</th>
                    <th className="p-2">Kategori</th>
                    <th className="p-2 text-right">Stok</th>
                    <th className="p-2 text-right">ROP</th>
                    <th className="p-2 text-right">HPP/Unit</th>
                    <th className="p-2 text-right">Nilai Aset</th>
                    <th className="p-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data!.inventory.items.map((item) => (
                    <tr key={item.product_id} className="border-b last:border-0">
                      <td className="p-2 font-medium">{item.product_name}</td>
                      <td className="p-2 text-muted-foreground">{item.category ?? "-"}</td>
                      <td className="p-2 text-right font-mono">{item.stock_quantity}</td>
                      <td className="p-2 text-right font-mono">{item.reorder_point}</td>
                      <td className="p-2 text-right font-mono">{money(item.unit_cost)}</td>
                      <td className="p-2 text-right font-mono font-semibold">{money(item.inventory_value)}</td>
                      <td className="p-2">
                        <Badge
                          variant={
                            item.stock_status === "out"
                              ? "destructive"
                              : item.stock_status === "low"
                                ? "secondary"
                                : "outline"
                          }
                        >
                          {item.stock_status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      ) : tab === "suppliers" ? (
        <Card>
          <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Snapshot Performa Supplier</CardTitle>
              <p className="text-xs text-muted-foreground">
                Tanggal snapshot: {data?.suppliers.snapshot_date ?? "-"}
              </p>
            </div>
            <Link to="/internal/dss/SUPPLIER">
              <Button type="button" size="sm" variant="outline">
                Evaluasi di DSS Supplier
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {(data?.suppliers.items ?? []).length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Belum ada snapshot kinerja supplier.
              </p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="p-2">Supplier</th>
                    <th className="p-2 text-right">PO</th>
                    <th className="p-2 text-right">Dipesan</th>
                    <th className="p-2 text-right">Diterima</th>
                    <th className="p-2 text-right">Fill Rate</th>
                    <th className="p-2 text-right">Defect Rate</th>
                    <th className="p-2 text-right">On-Time Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {data!.suppliers.items.map((sup) => (
                    <tr key={sup.supplier_id} className="border-b last:border-0">
                      <td className="p-2 font-medium">{sup.supplier_name}</td>
                      <td className="p-2 text-right font-mono">{sup.purchase_order_count}</td>
                      <td className="p-2 text-right font-mono">{sup.quantity_ordered}</td>
                      <td className="p-2 text-right font-mono">{sup.quantity_received}</td>
                      <td className="p-2 text-right font-mono">{sup.fill_rate_percent.toFixed(1)}%</td>
                      <td className="p-2 text-right font-mono">{sup.defect_rate_percent.toFixed(1)}%</td>
                      <td className="p-2 text-right font-mono">{sup.on_time_rate_percent.toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      ) : (
        <section className="grid gap-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {(data?.rfm.segments ?? []).map((seg) => (
              <Card key={seg.segment}>
                <CardContent className="pt-5">
                  <p className="font-mono text-xs uppercase text-muted-foreground">{seg.segment}</p>
                  <p className="mt-1 font-mono text-xl font-bold">{seg.customers} pelanggan</p>
                  <p className="mt-1 text-xs text-muted-foreground">{money(seg.total_monetary)}</p>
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
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="p-2">Pelanggan</th>
                      <th className="p-2">Segmen</th>
                      <th className="p-2 text-right">Recency (Hari)</th>
                      <th className="p-2 text-right">Frekuensi</th>
                      <th className="p-2 text-right">Total Belanja</th>
                      <th className="p-2 text-right">Skor R-F-M</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data!.rfm.top_customers.map((c) => (
                      <tr key={c.customer_id} className="border-b last:border-0">
                        <td className="p-2 font-medium">{c.customer_name}</td>
                        <td className="p-2">
                          <Badge variant={c.segment === "Champions" ? "default" : "outline"}>{c.segment}</Badge>
                        </td>
                        <td className="p-2 text-right font-mono">{c.recency_days}</td>
                        <td className="p-2 text-right font-mono">{c.frequency_count}</td>
                        <td className="p-2 text-right font-mono">{money(c.monetary_total)}</td>
                        <td className="p-2 text-right font-mono">
                          {c.r_score}-{c.f_score}-{c.m_score}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </section>
      )}
    </main>
  )
}
