import { Link, useParams } from "react-router"
import {
  CheckCircle2Icon,
  ClockIcon,
  XCircleIcon,
} from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { MarketplaceFooter, MarketplaceHeader } from "@/components/marketplace-header"
import { CheckoutStepper } from "@/components/storefront/checkout-stepper"

export default function PaymentPage() {
  const { state = "pending", transactionId = "" } = useParams()
  const success = state === "success"
  const failed = state === "failed"

  return (
    <>
      <MarketplaceHeader />
      <main className="mx-auto max-w-xl px-4 py-12">
        <CheckoutStepper currentStep={3} />
        <Card>
          <CardHeader className="items-center text-center">
            <div className="mb-2 flex size-12 items-center justify-center rounded-full bg-muted text-foreground">
              {success ? (
                <CheckCircle2Icon className="size-6" />
              ) : failed ? (
                <XCircleIcon className="size-6 text-destructive" />
              ) : (
                <ClockIcon className="size-6" />
              )}
            </div>
            <Badge variant={failed ? "destructive" : success ? "default" : "secondary"}>
              {success ? "Lunas" : failed ? "Gagal" : "Menunggu Pembayaran"}
            </Badge>
            <CardTitle className="mt-2">
              {success
                ? "Pembayaran Berhasil"
                : failed
                  ? "Pembayaran Gagal"
                  : "Selesaikan Pembayaran Anda"}
            </CardTitle>
            <CardDescription>
              {success
                ? "Terima kasih! Pesanan Anda sedang disiapkan oleh tim Dewa Jam."
                : failed
                  ? "Terjadi kendala pada pembayaran. Periksa detail pesanan atau hubungi toko."
                  : "Untuk simulasi pembayaran Virtual Account & E-Wallet, klik tombol konfirmasi pada halaman Detail Pesanan."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!success && !failed && (
              <Alert>
                <ClockIcon />
                <AlertTitle>Langkah Berikutnya</AlertTitle>
                <AlertDescription>
                  Buka detail pesanan di bawah untuk menekan tombol Konfirmasi Pembayaran.
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
          <CardFooter className="flex flex-wrap justify-center gap-2">
            {transactionId && (
              <Button render={<Link to={`/orders/${transactionId}`} />}>
                {success ? "Lihat Detail Pesanan" : "Buka Detail & Konfirmasi"}
              </Button>
            )}
            <Button variant="outline" render={<Link to="/orders" />}>
              Riwayat Pesanan
            </Button>
          </CardFooter>
        </Card>
      </main>
      <MarketplaceFooter />
    </>
  )
}
