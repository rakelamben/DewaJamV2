import { useState, type FormEvent } from "react"
import { Link, useNavigate } from "react-router"
import { AlertCircleIcon, CheckCircle2Icon, UserPlusIcon, WatchIcon } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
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
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { MarketplaceFooter, MarketplaceHeader } from "@/components/marketplace-header"
import { getSupabaseClient } from "../../../lib/supabase"

export default function SignupPage() {
  const navigate = useNavigate()
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [confirmTouched, setConfirmTouched] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [loading, setLoading] = useState(false)

  // UI Principle #13 (Inline validation): validate on blur, clear live once fixed
  const confirmMismatch = confirmTouched && confirm.length > 0 && password !== confirm

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setConfirmTouched(true)
    if (password !== confirm) {
      setError("Konfirmasi password tidak cocok.")
      return
    }
    setLoading(true)
    try {
      const { data, error: authError } = await getSupabaseClient().auth.signUp({
        email: email.trim(),
        password,
      })
      if (authError) throw authError
      if (data.session && data.user) {
        const response = await fetch(
          `${import.meta.env.VITE_API_URL ?? "http://localhost:8000"}/api/store/auth/register`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${data.session.access_token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              nama: name.trim(),
              no_hp: phone.trim(),
              auth_user_id: data.user.id,
            }),
          }
        )
        if (!response.ok) throw new Error("Profil customer gagal dibuat.")
        navigate("/", { replace: true })
      } else {
        setSuccess(true)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Pendaftaran gagal.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <MarketplaceHeader />
      <main className="grid min-h-[calc(100dvh-14rem)] place-items-center px-4 py-12">
        <Card className="w-full max-w-md">
          <CardHeader className="items-center text-center">
            <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <WatchIcon className="size-5" />
            </div>
            <CardTitle className="text-xl">Buat Akun Customer</CardTitle>
            <CardDescription>
              Daftar untuk menyimpan keranjang, alamat, dan melacak pesanan Anda.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="flex flex-col gap-4" onSubmit={submit}>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="signup-name">Nama Lengkap</FieldLabel>
                  <Input
                    id="signup-name"
                    placeholder="Nama lengkap Anda"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="signup-phone">Nomor HP</FieldLabel>
                  <Input
                    id="signup-phone"
                    type="tel"
                    placeholder="08xxxxxxxxxx"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="signup-email">Email</FieldLabel>
                  <Input
                    id="signup-email"
                    type="email"
                    placeholder="nama@email.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="signup-password">Password</FieldLabel>
                  <Input
                    id="signup-password"
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                </Field>
                <Field data-invalid={confirmMismatch || undefined}>
                  <FieldLabel htmlFor="signup-confirm">Konfirmasi Password</FieldLabel>
                  <Input
                    id="signup-confirm"
                    type="password"
                    value={confirm}
                    aria-invalid={confirmMismatch || undefined}
                    onBlur={() => setConfirmTouched(true)}
                    onChange={(event) => setConfirm(event.target.value)}
                    required
                  />
                  {confirmMismatch && (
                    <FieldDescription className="text-destructive">
                      Konfirmasi password belum cocok.
                    </FieldDescription>
                  )}
                </Field>
              </FieldGroup>

              {error && (
                <Alert variant="destructive">
                  <AlertCircleIcon />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              {success && (
                <Alert>
                  <CheckCircle2Icon />
                  <AlertTitle>Pendaftaran berhasil</AlertTitle>
                  <AlertDescription>
                    Periksa kotak masuk email Anda untuk konfirmasi, lalu silakan login.
                  </AlertDescription>
                </Alert>
              )}

              <Button type="submit" className="w-full" disabled={loading}>
                <UserPlusIcon data-icon="inline-start" />
                {loading ? "Mendaftar..." : "Buat Akun"}
              </Button>
            </form>
          </CardContent>
          <CardFooter className="justify-center text-sm text-muted-foreground">
            Sudah punya akun?
            <Link className="ml-1 font-medium text-foreground hover:underline" to="/login">
              Masuk
            </Link>
          </CardFooter>
        </Card>
      </main>
      <MarketplaceFooter />
    </>
  )
}
