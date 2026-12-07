/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useState, type FormEvent } from "react"
import { useNavigate } from "react-router"
import { LogOutIcon, SaveIcon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { MarketplaceFooter, MarketplaceHeader } from "@/components/marketplace-header"
import { AccountNav } from "@/components/storefront/account-nav"
import { updateCustomerProfile } from "../../../lib/api"
import { useCustomerAuth } from "../../auth/CustomerAuthContext"

export default function ProfilePage() {
  const navigate = useNavigate()
  const { profile, session, loading, refresh, signOut } = useCustomerAuth()
  const [form, setForm] = useState({ nama: "", no_hp: "" })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!loading && !profile) navigate("/login", { replace: true })
    if (profile) setForm({ nama: profile.nama, no_hp: profile.no_hp })
  }, [loading, navigate, profile])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!session) return
    setSaving(true)
    try {
      await updateCustomerProfile(session.access_token, form)
      await refresh()
      toast.success("Profil berhasil diperbarui.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Profil gagal diperbarui.")
    } finally {
      setSaving(false)
    }
  }

  if (!profile) return null

  return (
    <>
      <MarketplaceHeader />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <AccountNav />

        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Profil Saya
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Perbarui informasi kontak yang digunakan untuk pemesanan Anda.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Informasi Akun Customer</CardTitle>
            <CardDescription>
              Email terhubung dengan akun autentikasi Anda.
            </CardDescription>
          </CardHeader>
          <form onSubmit={submit}>
            <CardContent>
              <FieldGroup>
                <Field data-disabled>
                  <FieldLabel htmlFor="profile-email">Email</FieldLabel>
                  <Input id="profile-email" value={profile.email ?? "-"} disabled />
                </Field>
                <Field>
                  <FieldLabel htmlFor="profile-nama">Nama Lengkap</FieldLabel>
                  <Input
                    id="profile-nama"
                    value={form.nama}
                    onChange={(event) => setForm({ ...form, nama: event.target.value })}
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="profile-hp">Nomor HP</FieldLabel>
                  <Input
                    id="profile-hp"
                    value={form.no_hp}
                    onChange={(event) => setForm({ ...form, no_hp: event.target.value })}
                    required
                  />
                </Field>
              </FieldGroup>
            </CardContent>
            <CardFooter className="mt-6 flex flex-wrap justify-between gap-2 border-t pt-4">
              <Button
                type="button"
                variant="ghost"
                className="text-destructive"
                onClick={() => void signOut().then(() => navigate("/"))}
              >
                <LogOutIcon data-icon="inline-start" />
                Keluar
              </Button>
              <Button type="submit" disabled={saving}>
                <SaveIcon data-icon="inline-start" />
                {saving ? "Menyimpan..." : "Simpan Perubahan"}
              </Button>
            </CardFooter>
          </form>
        </Card>
      </main>
      <MarketplaceFooter />
    </>
  )
}
