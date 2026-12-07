import { useEffect, useState, type FormEvent } from "react"
import { MapPinIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"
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
import { Checkbox } from "@/components/ui/checkbox"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { MarketplaceFooter, MarketplaceHeader } from "@/components/marketplace-header"
import { AccountNav } from "@/components/storefront/account-nav"
import {
  createCustomerAddress,
  deleteCustomerAddress,
  getCustomerAddresses,
  updateCustomerAddress,
  type CustomerAddress,
} from "../../../lib/api"
import { getSupabaseClient } from "../../../lib/supabase"

const blank = {
  label: "Rumah",
  recipient_name: "",
  recipient_phone: "",
  address: "",
  is_default: false,
}

export default function AddressPage() {
  const [token, setToken] = useState<string | null>(null)
  const [addresses, setAddresses] = useState<CustomerAddress[]>([])
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    void getSupabaseClient()
      .auth.getSession()
      .then(({ data }) => {
        if (data.session) {
          setToken(data.session.access_token)
          void getCustomerAddresses(data.session.access_token).then(setAddresses)
        }
      })
  }, [])

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!token) return
    setSaving(true)
    try {
      const address = editing
        ? await updateCustomerAddress(token, editing, form)
        : await createCustomerAddress(token, form)
      setAddresses((current) =>
        editing
          ? current.map((item) => (item.address_id === editing ? address : item))
          : [address, ...current]
      )
      setEditing(null)
      setForm(blank)
      toast.success("Alamat tersimpan.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Alamat gagal disimpan.")
    } finally {
      setSaving(false)
    }
  }

  async function remove(id: string) {
    if (!token) return
    try {
      await deleteCustomerAddress(token, id)
      setAddresses((current) => current.filter((item) => item.address_id !== id))
      toast.success("Alamat dihapus.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Alamat gagal dihapus.")
    }
  }

  return (
    <>
      <MarketplaceHeader />
      <main className="mx-auto max-w-4xl px-4 py-8">
        <AccountNav />

        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Alamat Pengiriman
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Kelola daftar alamat tujuan untuk pengiriman pesanan Anda.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <div className="flex flex-col gap-3">
            {addresses.length === 0 ? (
              <Card>
                <CardContent className="p-8">
                  <Empty>
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <MapPinIcon />
                      </EmptyMedia>
                      <EmptyTitle>Belum ada alamat tersimpan</EmptyTitle>
                      <EmptyDescription>
                        Tambahkan alamat pengiriman pertama Anda menggunakan formulir di samping.
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                </CardContent>
              </Card>
            ) : (
              addresses.map((item) => (
                <Card key={item.address_id}>
                  <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-start">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">{item.label}</span>
                        {item.is_default && <Badge variant="secondary">Utama</Badge>}
                      </div>
                      <p className="text-sm">
                        {item.recipient_name} · {item.recipient_phone}
                      </p>
                      <p className="text-sm text-muted-foreground">{item.address}</p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setEditing(item.address_id)
                          setForm({
                            label: item.label,
                            recipient_name: item.recipient_name,
                            recipient_phone: item.recipient_phone,
                            address: item.address,
                            is_default: item.is_default,
                          })
                        }}
                      >
                        <PencilIcon data-icon="inline-start" />
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive"
                        onClick={() => void remove(item.address_id)}
                      >
                        <Trash2Icon data-icon="inline-start" />
                        Hapus
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>

          <Card className="h-fit">
            <CardHeader>
              <CardTitle>
                {editing ? "Ubah Alamat" : "Tambah Alamat Baru"}
              </CardTitle>
              <CardDescription>
                Pastikan nomor HP dan detail alamat lengkap agar pengiriman lancar.
              </CardDescription>
            </CardHeader>
            <form onSubmit={save}>
              <CardContent>
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="addr-label">Label Alamat</FieldLabel>
                    <Input
                      id="addr-label"
                      placeholder="Rumah / Kantor"
                      value={form.label}
                      onChange={(event) =>
                        setForm({ ...form, label: event.target.value })
                      }
                      required
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="addr-recipient">Nama Penerima</FieldLabel>
                    <Input
                      id="addr-recipient"
                      placeholder="Nama lengkap penerima"
                      value={form.recipient_name}
                      onChange={(event) =>
                        setForm({ ...form, recipient_name: event.target.value })
                      }
                      required
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="addr-phone">Nomor HP</FieldLabel>
                    <Input
                      id="addr-phone"
                      placeholder="08xxxxxxxxxx"
                      value={form.recipient_phone}
                      onChange={(event) =>
                        setForm({ ...form, recipient_phone: event.target.value })
                      }
                      required
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="addr-text">Alamat Lengkap</FieldLabel>
                    <Textarea
                      id="addr-text"
                      placeholder="Jalan, nomor, kecamatan, kota, kode pos"
                      value={form.address}
                      onChange={(event) =>
                        setForm({ ...form, address: event.target.value })
                      }
                      required
                    />
                  </Field>
                  <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                    <Checkbox
                      checked={form.is_default}
                      onCheckedChange={(checked) =>
                        setForm({ ...form, is_default: Boolean(checked) })
                      }
                    />
                    <span>Jadikan alamat utama</span>
                  </label>
                </FieldGroup>
              </CardContent>
              <CardFooter className="mt-4 flex justify-end gap-2">
                {editing && (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setEditing(null)
                      setForm(blank)
                    }}
                  >
                    Batal
                  </Button>
                )}
                <Button type="submit" disabled={saving}>
                  <PlusIcon data-icon="inline-start" />
                  {saving ? "Menyimpan..." : editing ? "Perbarui Alamat" : "Simpan Alamat"}
                </Button>
              </CardFooter>
            </form>
          </Card>
        </div>
      </main>
      <MarketplaceFooter />
    </>
  )
}
