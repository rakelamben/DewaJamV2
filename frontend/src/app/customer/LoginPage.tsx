import { useState, type FormEvent } from "react"
import { Link, useLocation, useNavigate } from "react-router"
import {
  AlertCircleIcon,
  LogInIcon,
  UserCheckIcon,
  WatchIcon,
} from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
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
import { Separator } from "@/components/ui/separator"
import { MarketplaceFooter, MarketplaceHeader } from "@/components/marketplace-header"
import { getSupabaseClient } from "../../../lib/supabase"

const DEMO_CUSTOMER_EMAIL =
  import.meta.env.VITE_DEMO_CUSTOMER_EMAIL ?? "demo.customer@dewajam.test"
const DEMO_CUSTOMER_PASSWORD =
  import.meta.env.VITE_DEMO_CUSTOMER_PASSWORD ?? "DemoCustomer123!"

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [demoLoading, setDemoLoading] = useState(false)

  async function signInCustomer(targetEmail: string, targetPassword: string) {
    const { error: authError } = await getSupabaseClient().auth.signInWithPassword({
      email: targetEmail.trim(),
      password: targetPassword,
    })
    if (authError) throw authError
    const { data: sessionData } = await getSupabaseClient().auth.getSession()
    if (!sessionData.session) throw new Error("Sesi login tidak ditemukan.")
    const profileResponse = await fetch(
      `${import.meta.env.VITE_API_URL ?? "http://localhost:8000"}/api/store/profile`,
      { headers: { Authorization: `Bearer ${sessionData.session.access_token}` } }
    )
    if (!profileResponse.ok) {
      await getSupabaseClient().auth.signOut({ scope: "local" })
      throw new Error("Akun ini belum terdaftar sebagai customer.")
    }
    const from = (location.state as { from?: string } | null)?.from ?? "/"
    navigate(from, { replace: true })
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setLoading(true)
    try {
      await signInCustomer(email, password)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login gagal.")
    } finally {
      setLoading(false)
    }
  }

  async function handleDemoLogin() {
    setError(null)
    setEmail(DEMO_CUSTOMER_EMAIL)
    setPassword(DEMO_CUSTOMER_PASSWORD)
    setDemoLoading(true)
    try {
      await signInCustomer(DEMO_CUSTOMER_EMAIL, DEMO_CUSTOMER_PASSWORD)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login akun demo gagal.")
    } finally {
      setDemoLoading(false)
    }
  }

  const isBusy = loading || demoLoading

  return (
    <>
      <MarketplaceHeader />
      <main className="grid min-h-[calc(100dvh-14rem)] place-items-center px-4 py-12">
        <Card className="w-full max-w-md">
          <CardHeader className="items-center text-center">
            <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <WatchIcon className="size-5" />
            </div>
            <CardTitle className="text-xl">Masuk ke Dewa Jam</CardTitle>
            <CardDescription>
              Lanjutkan belanja, kelola keranjang, dan pantau pesanan Anda.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <form className="flex flex-col gap-4" onSubmit={submit}>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="customer-email">Email</FieldLabel>
                  <Input
                    id="customer-email"
                    type="email"
                    placeholder="nama@email.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                    autoComplete="email"
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="customer-password">Password</FieldLabel>
                  <Input
                    id="customer-password"
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    autoComplete="current-password"
                  />
                </Field>
              </FieldGroup>

              {error && (
                <Alert variant="destructive">
                  <AlertCircleIcon />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <Button type="submit" className="w-full" disabled={isBusy}>
                <LogInIcon data-icon="inline-start" />
                {loading ? "Memproses..." : "Masuk"}
              </Button>
            </form>

            {import.meta.env.DEV && (
              <div className="flex flex-col gap-3 pt-1">
                <div className="flex items-center gap-3">
                  <Separator className="flex-1" />
                  <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Mode Development
                  </span>
                  <Separator className="flex-1" />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={isBusy}
                  onClick={() => void handleDemoLogin()}
                >
                  <UserCheckIcon data-icon="inline-start" />
                  {demoLoading ? "Masuk ke akun demo..." : "Masuk Akun Demo Customer"}
                </Button>
                <p className="text-center text-xs text-muted-foreground">
                  Akun demo: <span className="font-mono">{DEMO_CUSTOMER_EMAIL}</span>
                </p>
              </div>
            )}
          </CardContent>
          <CardFooter className="justify-center text-sm text-muted-foreground">
            Belum punya akun?
            <Link className="ml-1 font-medium text-foreground hover:underline" to="/signup">
              Daftar sekarang
            </Link>
          </CardFooter>
        </Card>
      </main>
      <MarketplaceFooter />
    </>
  )
}
