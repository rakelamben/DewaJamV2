import { useState, type FormEvent } from "react"
import { useNavigate } from "react-router"
import {
  AlertCircleIcon,
  BriefcaseIcon,
  CrownIcon,
  LogInIcon,
  PackageIcon,
  ShieldCheckIcon,
  StoreIcon,
  WatchIcon,
} from "lucide-react"
import { cn } from "cn"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import { getSupabaseClient } from "../lib/supabase"

const DEMO_INTERNAL_PASSWORD =
  import.meta.env.VITE_DEMO_INTERNAL_PASSWORD ?? "DemoInternal123!"

const DEMO_INTERNAL_ROLES = [
  {
    role: "admin",
    label: "Admin",
    hint: "Akses penuh (*)",
    email: "demo.admin@dewajam.test",
    icon: ShieldCheckIcon,
  },
  {
    role: "executive",
    label: "Executive",
    hint: "EIS & Strategis",
    email: "demo.executive@dewajam.test",
    icon: CrownIcon,
  },
  {
    role: "manager",
    label: "Manager",
    hint: "MIS, DSS, ES, KMS",
    email: "demo.manager@dewajam.test",
    icon: BriefcaseIcon,
  },
  {
    role: "staf_operasional",
    label: "Staf Operasional",
    hint: "POS & Sales",
    email: "demo.operasional@dewajam.test",
    icon: StoreIcon,
  },
  {
    role: "staf_gudang",
    label: "Staf Gudang",
    hint: "Warehouse & QC",
    email: "demo.gudang@dewajam.test",
    icon: PackageIcon,
  },
] as const

export function InternalLoginForm({
  className,
  ...props
}: React.ComponentProps<"div">) {
  const navigate = useNavigate()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [demoRole, setDemoRole] = useState<string | null>(null)

  async function signInInternal(targetEmail: string, targetPassword: string) {
    const { error: signInError } = await getSupabaseClient().auth.signInWithPassword({
      email: targetEmail.trim(),
      password: targetPassword,
    })
    if (signInError) throw signInError
    navigate("/internal", { replace: true })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setLoading(true)
    try {
      await signInInternal(email, password)
    } catch (signInError) {
      setError(signInError instanceof Error ? signInError.message : "Login gagal.")
    } finally {
      setLoading(false)
    }
  }

  async function handleDemoRoleLogin(targetEmail: string, role: string) {
    setError(null)
    setEmail(targetEmail)
    setPassword(DEMO_INTERNAL_PASSWORD)
    setDemoRole(role)
    try {
      await signInInternal(targetEmail, DEMO_INTERNAL_PASSWORD)
    } catch (signInError) {
      setError(signInError instanceof Error ? signInError.message : "Login demo gagal.")
    } finally {
      setDemoRole(null)
    }
  }

  const isBusy = loading || demoRole !== null

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card>
        <CardHeader className="items-center text-center">
          <div className="mb-1 flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <WatchIcon className="size-5" />
          </div>
          <CardTitle className="text-xl">Portal Internal Dewa Jam</CardTitle>
          <CardDescription>
            Masuk dengan akun personel untuk mengakses modul internal.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="email">Email</FieldLabel>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="nama@dewajam.com"
                  required
                  autoComplete="email"
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="password">Password</FieldLabel>
                <Input
                  id="password"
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
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <Separator className="flex-1" />
                <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Demo Akun (Dev)
                </span>
                <Separator className="flex-1" />
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                {DEMO_INTERNAL_ROLES.map((item) => {
                  const Icon = item.icon
                  const isActive = demoRole === item.role
                  return (
                    <Button
                      key={item.role}
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      className={cn(
                        "h-auto justify-start gap-2.5 px-3 py-2 text-left",
                        item.role === "admin" && "sm:col-span-2"
                      )}
                      onClick={() => void handleDemoRoleLogin(item.email, item.role)}
                    >
                      <Icon className="size-4 shrink-0 text-muted-foreground" />
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate text-xs font-semibold">
                          {isActive ? "Masuk..." : item.label}
                        </span>
                        <span className="truncate text-[11px] font-normal text-muted-foreground">
                          {item.hint}
                        </span>
                      </span>
                    </Button>
                  )
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
