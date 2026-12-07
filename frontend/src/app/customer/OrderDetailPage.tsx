import { useEffect, useState } from "react"
import { Link, useNavigate, useParams } from "react-router"
import { CheckCircle2Icon, PackageIcon } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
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
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { MarketplaceFooter, MarketplaceHeader } from "@/components/marketplace-header"
import {
  confirmCustomerPayment,
  getCustomerOrder,
  type MarketplaceOrder,
} from "../../../lib/api"
import { getSupabaseClient } from "../../../lib/supabase"

const currency = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
})

export default function OrderDetailPage() {
  const { transactionId = "" } = useParams()
  const navigate = useNavigate()
  const [order, setOrder] = useState<MarketplaceOrder | null>(null)
  const [loading, setLoading] = useState(true)
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    void getSupabaseClient()
      .auth.getSession()
      .then(async ({ data }) => {
        if (!data.session) {
          navigate("/login", { state: { from: `/orders/${transactionId}` }, replace: true })
          return
        }
        try {
          setOrder(await getCustomerOrder(data.session.access_token, transactionId))
        } finally {
          setLoading(false)
        }
      })
  }, [navigate, transactionId])

  async function confirmPayment() {
    const { data } = await getSupabaseClient().auth.getSession()
    if (!data.session || !order) return
    setConfirming(true)
    try {
      setOrder(await confirmCustomerPayment(data.session.access_token, order.transaction_id))
      toast.success("Pembayaran berhasil dikonfirmasi.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Konfirmasi gagal.")
    } finally {
      setConfirming(false)
    }
  }

  return (
    <>
      <MarketplaceHeader />
      <main className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-8">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link to="/orders" />}>Pesanan Saya</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{order?.no_invoice ?? "Detail Pesanan"}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>

        {loading ? (
          <Card>
            <CardContent className="flex flex-col gap-4 p-6">
              <Skeleton className="h-7 w-48" />
              <Skeleton className="h-4 w-64" />
              <Skeleton className="h-32 w-full" />
            </CardContent>
          </Card>
        ) : !order ? (
          <Card>
            <CardContent className="p-8">
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <PackageIcon />
                  </EmptyMedia>
                  <EmptyTitle>Pesanan tidak ditemukan</EmptyTitle>
                  <EmptyDescription>
                    Data pesanan tidak tersedia atau tidak dimiliki oleh akun ini.
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button variant="outline" render={<Link to="/orders" />}>
                    Kembali ke Pesanan
                  </Button>
                </EmptyContent>
              </Empty>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-xl">{order.no_invoice}</CardTitle>
                  <CardDescription>
                    {new Date(order.tanggal_transaksi).toLocaleString("id-ID")}
                  </CardDescription>
                </div>
                <Badge
                  variant={order.payment_status === "paid" ? "default" : "secondary"}
                >
                  {order.payment_status}
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="flex flex-col gap-6">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-xs text-muted-foreground">Status Order</p>
                  <p className="mt-1 font-medium capitalize">{order.order_status}</p>
                </div>
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-xs text-muted-foreground">Metode Pembayaran</p>
                  <p className="mt-1 font-medium capitalize">
                    {order.payment_method?.replace("_", " ") ?? "-"}
                  </p>
                </div>
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-xs text-muted-foreground">Fulfillment</p>
                  <p className="mt-1 font-medium capitalize">
                    {order.fulfillment?.status ?? order.fulfillment_method}
                  </p>
                </div>
              </div>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Produk</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Harga Satuan</TableHead>
                    <TableHead className="text-right">Subtotal</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {order.items?.map((item) => (
                    <TableRow key={item.item_id}>
                      <TableCell className="font-medium">
                        {item.nama_barang_snapshot}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{item.qty}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {currency.format(Number(item.harga_satuan))}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {currency.format(Number(item.subtotal))}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <div className="flex items-center justify-between border-t pt-4 text-lg font-semibold">
                <span>Total Pembayaran</span>
                <span className="tabular-nums">
                  {currency.format(Number(order.total_harga))}
                </span>
              </div>
            </CardContent>

            {order.payment_status !== "paid" &&
              order.payment_method !== "store_payment" && (
                <CardFooter className="justify-end">
                  <Button disabled={confirming} onClick={() => void confirmPayment()}>
                    <CheckCircle2Icon data-icon="inline-start" />
                    {confirming ? "Mengonfirmasi..." : "Konfirmasi Pembayaran"}
                  </Button>
                </CardFooter>
              )}
          </Card>
        )}
      </main>
      <MarketplaceFooter />
    </>
  )
}
