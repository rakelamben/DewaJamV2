import { useEffect, useMemo, useState, type FormEvent } from "react"
import {
  ArrowLeftIcon,
  CheckCircle2Icon,
  CreditCardIcon,
  MapPinIcon,
  PlusIcon,
  ShoppingBagIcon,
  StoreIcon,
  TruckIcon,
  WalletIcon,
} from "lucide-react"
import { Link, useNavigate } from "react-router"
import { toast } from "sonner"
import { cn } from "cn"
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
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Textarea } from "@/components/ui/textarea"
import { MarketplaceFooter, MarketplaceHeader } from "@/components/marketplace-header"
import { CheckoutStepper } from "@/components/storefront/checkout-stepper"
import {
  createCustomerAddress,
  createMarketplaceOrder,
  getCustomerAddresses,
  getMarketplaceStores,
  type CustomerAddress,
} from "../../../lib/api"
import { getSupabaseClient } from "../../../lib/supabase"
import { useMarketplaceCart } from "../../lib/marketplace"

const currency = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
})
type Fulfillment = "pickup" | "delivery"
type Payment = "virtual_account" | "e_wallet" | "store_payment"
type Store = {
  store_id: string
  name: string
  address: string
  opening_hours: string | null
}

export default function CheckoutPage() {
  const navigate = useNavigate()
  const { items, count, clear } = useMarketplaceCart()
  const [token, setToken] = useState<string | null>(null)
  const [addresses, setAddresses] = useState<CustomerAddress[]>([])
  const [stores, setStores] = useState<Store[]>([])
  const [addressId, setAddressId] = useState("")
  const [storeId, setStoreId] = useState("")
  const [fulfillment, setFulfillment] = useState<Fulfillment>("pickup")
  const [payment, setPayment] = useState<Payment>("e_wallet")
  const [loading, setLoading] = useState(false)
  const [successOrder, setSuccessOrder] = useState<{
    transaction_id: string
    no_invoice: string
    total_harga: string
  } | null>(null)
  const [newAddress, setNewAddress] = useState(false)
  const [addressForm, setAddressForm] = useState({
    label: "Rumah",
    recipient_name: "",
    recipient_phone: "",
    address: "",
  })
  const total = useMemo(
    () => items.reduce((sum, item) => sum + Number(item.product.harga) * item.qty, 0),
    [items]
  )

  useEffect(() => {
    void getSupabaseClient()
      .auth.getSession()
      .then(({ data }) => {
        if (!data.session) {
          navigate("/login", { state: { from: "/checkout" }, replace: true })
          return
        }
        setToken(data.session.access_token)
        void getCustomerAddresses(data.session.access_token).then((rows) => {
          setAddresses(rows)
          setAddressId(
            rows.find((row) => row.is_default)?.address_id ?? rows[0]?.address_id ?? ""
          )
        })
        void getMarketplaceStores().then((rows) => {
          setStores(rows)
          setStoreId(rows[0]?.store_id ?? "")
        })
      })
  }, [navigate])

  function selectFulfillment(next: Fulfillment) {
    setFulfillment(next)
    if (next === "pickup") {
      if (!storeId && stores[0]) setStoreId(stores[0].store_id)
    } else {
      if (!addressId && addresses[0]) {
        setAddressId(
          addresses.find((row) => row.is_default)?.address_id ?? addresses[0].address_id
        )
      }
      if (payment === "store_payment") setPayment("e_wallet")
    }
  }

  async function saveAddress() {
    if (!token) return
    if (
      !addressForm.label.trim() ||
      !addressForm.recipient_name.trim() ||
      !addressForm.recipient_phone.trim() ||
      !addressForm.address.trim()
    ) {
      toast.error("Lengkapi seluruh data alamat terlebih dahulu.")
      return
    }
    try {
      const address = await createCustomerAddress(token, addressForm)
      setAddresses((current) => [address, ...current])
      setAddressId(address.address_id)
      setNewAddress(false)
      setAddressForm({
        label: "Rumah",
        recipient_name: "",
        recipient_phone: "",
        address: "",
      })
      toast.success("Alamat baru berhasil disimpan.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Alamat gagal disimpan.")
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!token || !items.length) return
    if (fulfillment === "pickup" && !storeId) {
      toast.error("Pilih store pickup terlebih dahulu.")
      return
    }
    if (fulfillment === "delivery" && !addressId) {
      toast.error("Pilih alamat delivery terlebih dahulu.")
      return
    }
    if (fulfillment === "delivery" && payment === "store_payment") {
      toast.error("Bayar di toko hanya tersedia untuk metode pickup.")
      return
    }
    setLoading(true)
    try {
      const order = await createMarketplaceOrder(token, {
        items: items.map((item) => ({
          product_id: item.product.product_id,
          qty: item.qty,
        })),
        address_id: fulfillment === "delivery" ? addressId : undefined,
        store_id: fulfillment === "pickup" ? storeId : undefined,
        fulfillment_method: fulfillment,
        payment_method: payment,
        shipping_fee: 0,
      })
      clear()
      if (payment === "store_payment") {
        setSuccessOrder(order)
      } else {
        navigate(`/payment/pending/${order.transaction_id}`, { replace: true })
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Checkout gagal.")
    } finally {
      setLoading(false)
    }
  }

  if (successOrder) {
    return (
      <>
        <MarketplaceHeader />
        <main className="mx-auto max-w-xl px-4 py-12">
          <CheckoutStepper currentStep={3} />
          <Card>
            <CardHeader className="items-center text-center">
              <div className="mb-2 flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                <CheckCircle2Icon className="size-6" />
              </div>
              <CardTitle>Pesanan Berhasil Dibuat</CardTitle>
              <CardDescription>
                Pembayaran dapat dilakukan langsung saat pengambilan di butik pilihan Anda.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <Alert>
                <StoreIcon />
                <AlertTitle>Invoice {successOrder.no_invoice}</AlertTitle>
                <AlertDescription className="tabular-nums">
                  Total pembayaran: <strong>{currency.format(Number(successOrder.total_harga))}</strong>
                </AlertDescription>
              </Alert>
            </CardContent>
            <CardFooter className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                onClick={() => navigate("/", { replace: true })}
              >
                Kembali Belanja
              </Button>
              <Button
                onClick={() =>
                  navigate(`/orders/${successOrder.transaction_id}`, { replace: true })
                }
              >
                Lihat Pesanan
              </Button>
            </CardFooter>
          </Card>
        </main>
        <MarketplaceFooter />
      </>
    )
  }

  if (!items.length) {
    return (
      <>
        <MarketplaceHeader />
        <main className="mx-auto max-w-3xl px-4 py-12">
          <Card>
            <CardContent className="p-8">
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <ShoppingBagIcon />
                  </EmptyMedia>
                  <EmptyTitle>Keranjang masih kosong</EmptyTitle>
                  <EmptyDescription>
                    Tambahkan produk ke keranjang terlebih dahulu sebelum checkout.
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button onClick={() => navigate("/")}>Kembali Belanja</Button>
                </EmptyContent>
              </Empty>
            </CardContent>
          </Card>
        </main>
        <MarketplaceFooter />
      </>
    )
  }

  const selectedStore = stores.find((s) => s.store_id === storeId)

  return (
    <>
      <MarketplaceHeader />
      <main className="mx-auto max-w-6xl px-4 py-8">
        <CheckoutStepper currentStep={2} />

        <div className="mb-6">
          <Button variant="ghost" size="sm" className="-ml-2 mb-1" render={<Link to="/cart" />}>
            <ArrowLeftIcon data-icon="inline-start" />
            Kembali ke Keranjang
          </Button>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Checkout Pesanan
          </h1>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <form id="checkout-form" className="flex flex-col gap-6" onSubmit={submit}>
            {/* Step 1: Fulfillment */}
            <Card>
              <CardHeader>
                <CardTitle>1. Metode Pengambilan</CardTitle>
                <CardDescription>
                  Pilih pengambilan langsung di butik atau pengiriman ke alamat Anda.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <FieldSet>
                  <FieldLegend className="sr-only">Metode Pengambilan</FieldLegend>
                  <RadioGroup
                    value={fulfillment}
                    onValueChange={(value) => selectFulfillment(value as Fulfillment)}
                    className="grid gap-3 sm:grid-cols-2"
                  >
                    <label
                      htmlFor="fulfill-pickup"
                      className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors",
                        fulfillment === "pickup"
                          ? "border-primary bg-primary/5"
                          : "border-border hover:bg-muted/40"
                      )}
                    >
                      <RadioGroupItem value="pickup" id="fulfill-pickup" className="mt-0.5" />
                      <div className="flex flex-col gap-1">
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                          <StoreIcon className="size-4" />
                          Pickup di Toko
                        </span>
                        <span className="text-xs text-muted-foreground">
                          Ambil pesanan langsung di butik pilihan Anda.
                        </span>
                      </div>
                    </label>

                    <label
                      htmlFor="fulfill-delivery"
                      className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors",
                        fulfillment === "delivery"
                          ? "border-primary bg-primary/5"
                          : "border-border hover:bg-muted/40"
                      )}
                    >
                      <RadioGroupItem value="delivery" id="fulfill-delivery" className="mt-0.5" />
                      <div className="flex flex-col gap-1">
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                          <TruckIcon className="size-4" />
                          Delivery
                        </span>
                        <span className="text-xs text-muted-foreground">
                          Pesanan dikirim aman ke alamat tujuan Anda.
                        </span>
                      </div>
                    </label>
                  </RadioGroup>
                </FieldSet>

                {fulfillment === "pickup" && (
                  <FieldGroup>
                    <Field>
                      <FieldLabel>Pilih Butik Pickup</FieldLabel>
                      <Select
                        value={storeId}
                        onValueChange={(value) => setStoreId(String(value))}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue>
                            {selectedStore
                              ? `${selectedStore.name} — ${selectedStore.address}`
                              : "Pilih store pickup"}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            {stores.map((store) => (
                              <SelectItem key={store.store_id} value={store.store_id}>
                                {store.name} — {store.address}
                                {store.opening_hours ? ` (${store.opening_hours})` : ""}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>
                  </FieldGroup>
                )}
              </CardContent>
            </Card>

            {/* Step 2: Delivery Address */}
            {fulfillment === "delivery" && (
              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <div>
                    <CardTitle>2. Alamat Pengiriman</CardTitle>
                    <CardDescription>
                      Pilih alamat tersimpan atau tambahkan alamat pengiriman baru.
                    </CardDescription>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setNewAddress((current) => !current)}
                  >
                    <PlusIcon data-icon="inline-start" />
                    Tambah Alamat
                  </Button>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                  {addresses.length > 0 ? (
                    <RadioGroup
                      value={addressId}
                      onValueChange={(value) => setAddressId(String(value))}
                      className="flex flex-col gap-3"
                    >
                      {addresses.map((address) => (
                        <label
                          key={address.address_id}
                          htmlFor={`addr-${address.address_id}`}
                          className={cn(
                            "flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors",
                            addressId === address.address_id
                              ? "border-primary bg-primary/5"
                              : "border-border hover:bg-muted/40"
                          )}
                        >
                          <RadioGroupItem
                            value={address.address_id}
                            id={`addr-${address.address_id}`}
                            className="mt-0.5"
                          />
                          <div className="flex flex-col gap-1 text-sm">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold">{address.label}</span>
                              {address.is_default && (
                                <Badge variant="secondary">Utama</Badge>
                              )}
                            </div>
                            <p>
                              {address.recipient_name} · {address.recipient_phone}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {address.address}
                            </p>
                          </div>
                        </label>
                      ))}
                    </RadioGroup>
                  ) : (
                    <Alert>
                      <MapPinIcon />
                      <AlertTitle>Belum ada alamat tersimpan</AlertTitle>
                      <AlertDescription>
                        Klik tombol Tambah Alamat untuk memasukkan tujuan pengiriman.
                      </AlertDescription>
                    </Alert>
                  )}

                  {newAddress && (
                    <div className="rounded-xl border bg-muted/30 p-4">
                      <FieldGroup>
                        <Field>
                          <FieldLabel htmlFor="addr-label">Label Alamat</FieldLabel>
                          <Input
                            id="addr-label"
                            placeholder="Rumah / Kantor"
                            value={addressForm.label}
                            onChange={(event) =>
                              setAddressForm({ ...addressForm, label: event.target.value })
                            }
                          />
                        </Field>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <Field>
                            <FieldLabel htmlFor="addr-name">Nama Penerima</FieldLabel>
                            <Input
                              id="addr-name"
                              placeholder="Nama lengkap penerima"
                              value={addressForm.recipient_name}
                              onChange={(event) =>
                                setAddressForm({
                                  ...addressForm,
                                  recipient_name: event.target.value,
                                })
                              }
                            />
                          </Field>
                          <Field>
                            <FieldLabel htmlFor="addr-phone">Nomor HP</FieldLabel>
                            <Input
                              id="addr-phone"
                              placeholder="08xxxxxxxxxx"
                              value={addressForm.recipient_phone}
                              onChange={(event) =>
                                setAddressForm({
                                  ...addressForm,
                                  recipient_phone: event.target.value,
                                })
                              }
                            />
                          </Field>
                        </div>
                        <Field>
                          <FieldLabel htmlFor="addr-full">Alamat Lengkap</FieldLabel>
                          <Textarea
                            id="addr-full"
                            placeholder="Jalan, nomor rumah, kecamatan, kota, kode pos"
                            value={addressForm.address}
                            onChange={(event) =>
                              setAddressForm({ ...addressForm, address: event.target.value })
                            }
                          />
                        </Field>
                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setNewAddress(false)}
                          >
                            Batal
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => void saveAddress()}
                          >
                            Simpan Alamat
                          </Button>
                        </div>
                      </FieldGroup>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Payment Method */}
            <Card>
              <CardHeader>
                <CardTitle>
                  {fulfillment === "pickup" ? "2" : "3"}. Metode Pembayaran
                </CardTitle>
                <CardDescription>
                  Pilih metode pembayaran yang paling nyaman untuk Anda.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <FieldSet>
                  <FieldLegend className="sr-only">Metode Pembayaran</FieldLegend>
                  <RadioGroup
                    value={payment}
                    onValueChange={(value) => setPayment(value as Payment)}
                    className="grid gap-3 sm:grid-cols-3"
                  >
                    <label
                      htmlFor="pay-va"
                      className={cn(
                        "flex cursor-pointer items-start gap-2.5 rounded-xl border p-3.5 transition-colors",
                        payment === "virtual_account"
                          ? "border-primary bg-primary/5"
                          : "border-border hover:bg-muted/40"
                      )}
                    >
                      <RadioGroupItem value="virtual_account" id="pay-va" className="mt-0.5" />
                      <div className="flex flex-col gap-0.5">
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                          <CreditCardIcon className="size-4" />
                          Virtual Account
                        </span>
                        <span className="text-xs text-muted-foreground">
                          Transfer bank otomatis
                        </span>
                      </div>
                    </label>

                    <label
                      htmlFor="pay-ewallet"
                      className={cn(
                        "flex cursor-pointer items-start gap-2.5 rounded-xl border p-3.5 transition-colors",
                        payment === "e_wallet"
                          ? "border-primary bg-primary/5"
                          : "border-border hover:bg-muted/40"
                      )}
                    >
                      <RadioGroupItem value="e_wallet" id="pay-ewallet" className="mt-0.5" />
                      <div className="flex flex-col gap-0.5">
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                          <WalletIcon className="size-4" />
                          E-Wallet
                        </span>
                        <span className="text-xs text-muted-foreground">
                          QRIS / dompet digital
                        </span>
                      </div>
                    </label>

                    {fulfillment === "pickup" && (
                      <label
                        htmlFor="pay-store"
                        className={cn(
                          "flex cursor-pointer items-start gap-2.5 rounded-xl border p-3.5 transition-colors",
                          payment === "store_payment"
                            ? "border-primary bg-primary/5"
                            : "border-border hover:bg-muted/40"
                        )}
                      >
                        <RadioGroupItem value="store_payment" id="pay-store" className="mt-0.5" />
                        <div className="flex flex-col gap-0.5">
                          <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                            <StoreIcon className="size-4" />
                            Bayar di Toko
                          </span>
                          <span className="text-xs text-muted-foreground">
                            Saat ambil di butik
                          </span>
                        </div>
                      </label>
                    )}
                  </RadioGroup>
                </FieldSet>
              </CardContent>
            </Card>
          </form>

          {/* Sticky Order Summary */}
          <Card className="h-fit lg:sticky lg:top-20">
            <CardHeader>
              <CardTitle>Ringkasan Pesanan</CardTitle>
              <CardDescription className="tabular-nums">
                {count} item · {fulfillment === "pickup" ? "Pickup di Toko" : "Delivery"}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              {items.map((item) => (
                <div
                  key={item.product.product_id}
                  className="flex items-start justify-between gap-3"
                >
                  <span className="line-clamp-2 text-muted-foreground">
                    {item.product.nama_barang} × {item.qty}
                  </span>
                  <span className="shrink-0 font-medium tabular-nums">
                    {currency.format(Number(item.product.harga) * item.qty)}
                  </span>
                </div>
              ))}
              <Separator />
              <div className="flex justify-between">
                <span className="text-muted-foreground">Ongkir</span>
                <span className="font-medium tabular-nums">Rp0</span>
              </div>
              <div className="flex justify-between text-base font-semibold">
                <span>Total Bayar</span>
                <span className="tabular-nums">{currency.format(total)}</span>
              </div>
            </CardContent>
            <CardFooter>
              <Button
                type="submit"
                form="checkout-form"
                className="w-full"
                size="lg"
                disabled={loading}
              >
                {loading ? "Membuat pesanan..." : "Buat Pesanan"}
              </Button>
            </CardFooter>
          </Card>
        </div>
      </main>
      <MarketplaceFooter />
    </>
  )
}
