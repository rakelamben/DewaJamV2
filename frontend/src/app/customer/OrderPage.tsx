import { useEffect, useState } from "react"
import { Link, useNavigate } from "react-router"
import { CheckCircle2Icon, PackageIcon } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { MarketplaceFooter, MarketplaceHeader } from "@/components/marketplace-header"
import { AccountNav } from "@/components/storefront/account-nav"
import {
  confirmCustomerPayment,
  getCustomerOrders,
  type MarketplaceOrder,
} from "../../../lib/api"
import { getSupabaseClient } from "../../../lib/supabase"

const currency = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
})

function statusVariant(status: string): "default" | "secondary" | "destructive" | "outline" {
  if (status === "paid" || status === "completed" || status === "selesai") return "default"
  if (status === "canceled" || status === "cancelled" || status === "failed") return "destructive"
  return "secondary"
}

export default function OrderPage() {
  const navigate = useNavigate()
  const [orders, setOrders] = useState<MarketplaceOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [confirmingId, setConfirmingId] = useState<string | null>(null)

  useEffect(() => {
    void getSupabaseClient()
      .auth.getSession()
      .then(async ({ data }) => {
        if (!data.session) {
          navigate("/login", { state: { from: "/orders" }, replace: true })
          return
        }
        try {
          setOrders(await getCustomerOrders(data.session.access_token))
        } finally {
          setLoading(false)
        }
      })
  }, [navigate])

  async function confirmPayment(order: MarketplaceOrder) {
    const { data } = await getSupabaseClient().auth.getSession()
    if (!data.session) return
    setConfirmingId(order.transaction_id)
    try {
      const updated = await confirmCustomerPayment(
        data.session.access_token,
        order.transaction_id
      )
      setOrders((current) =>
        current.map((item) =>
          item.transaction_id === updated.transaction_id
            ? { ...item, ...updated }
            : item
        )
      )
      toast.success(`Pembayaran untuk ${order.no_invoice} dikonfirmasi.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Konfirmasi gagal.")
    } finally {
      setConfirmingId(null)
    }
  }

  return (
    <>
      <MarketplaceHeader />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <AccountNav />

        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Pesanan Saya
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Pantau status pembayaran dan pengambilan pesanan Anda.
          </p>
        </div>

        <div className="flex flex-col gap-4">
          {loading ? (
            [1, 2, 3].map((item) => (
              <Card key={item}>
                <CardContent className="flex flex-col gap-3 p-5">
                  <Skeleton className="h-5 w-44" />
                  <Skeleton className="h-4 w-56" />
                  <Skeleton className="h-6 w-32" />
                </CardContent>
              </Card>
            ))
          ) : orders.length === 0 ? (
            <Card>
              <CardContent className="p-8">
                <Empty>
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <PackageIcon />
                    </EmptyMedia>
                    <EmptyTitle>Belum ada pesanan</EmptyTitle>
                    <EmptyDescription>
                      Riwayat pesanan Anda akan tampil di sini setelah melakukan checkout.
                    </EmptyDescription>
                  </EmptyHeader>
                  <EmptyContent>
                    <Button render={<Link to="/" />}>Mulai Belanja</Button>
                  </EmptyContent>
                </Empty>
              </CardContent>
            </Card>
          ) : (
            orders.map((order) => (
              <Card key={order.transaction_id}>
                <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold tracking-tight">{order.no_invoice}</p>
                      <Badge variant={statusVariant(order.payment_status)}>
                        {order.payment_status}
                      </Badge>
                      <Badge variant="outline">{order.order_status}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {new Date(order.tanggal_transaksi).toLocaleString("id-ID")} ·{" "}
                      {order.fulfillment_method === "pickup" ? "Pickup di Toko" : "Delivery"}
                    </p>
                  </div>

                  <div className="flex flex-col items-start gap-2 sm:items-end">
                    <p className="text-lg font-bold tabular-nums">
                      {currency.format(Number(order.total_harga))}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        render={<Link to={`/orders/${order.transaction_id}`} />}
                      >
                        Lihat Detail
                      </Button>
                      {order.payment_status !== "paid" &&
                        order.payment_method !== "store_payment" && (
                          <Button
                            size="sm"
                            disabled={confirmingId === order.transaction_id}
                            onClick={() => void confirmPayment(order)}
                          >
                            <CheckCircle2Icon data-icon="inline-start" />
                            {confirmingId === order.transaction_id
                              ? "Mengonfirmasi..."
                              : "Konfirmasi Bayar"}
                          </Button>
                        )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </main>
      <MarketplaceFooter />
    </>
  )
}
