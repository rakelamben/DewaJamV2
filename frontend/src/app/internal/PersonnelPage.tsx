import { useCallback, useEffect, useMemo, useState } from "react"
import { Link } from "react-router"
import {
  RefreshCwIcon,
  SearchIcon,
  SendIcon,
  UsersIcon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { formatRoleLabel, formatStatusLabel } from "../../../lib/formatters"
import { getInternalPersonnel, type InternalPersonnel } from "../../../lib/api"
import { useAuth } from "../../auth/AuthContext"

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("")
}

const ROLE_FILTERS = [
  "all",
  "admin",
  "executive",
  "manager",
  "staf_operasional",
  "staf_gudang",
] as const

export default function PersonnelPage() {
  const { session, profile, can } = useAuth()
  const canSendMessage = can("oas.messages.send")

  const [items, setItems] = useState<InternalPersonnel[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [roleFilter, setRoleFilter] = useState("all")

  const load = useCallback(async () => {
    if (!session?.access_token) return
    setLoading(true)
    try {
      setItems(await getInternalPersonnel(session.access_token))
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Direktori gagal dimuat."
      )
    } finally {
      setLoading(false)
    }
  }, [session?.access_token])

  useEffect(() => {
    void load()
  }, [load])

  const filteredItems = useMemo(() => {
    const q = search.toLowerCase().trim()
    return items.filter((person) => {
      const effectiveRole = (person.role || person.personnel_type || "").toLowerCase()
      if (roleFilter !== "all" && effectiveRole !== roleFilter) return false
      if (!q) return true
      return [person.nama, formatRoleLabel(effectiveRole)].some((field) =>
        field.toLowerCase().includes(q)
      )
    })
  }, [items, roleFilter, search])

  return (
    <main className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Direktori Personnel
          </h1>
          <p className="text-sm text-muted-foreground">
            Daftar personel internal Dewa Jam lintas divisi.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-10 px-4"
          onClick={() => void load()}
          disabled={loading}
        >
          <RefreshCwIcon
            data-icon="inline-start"
            className={loading ? "animate-spin" : undefined}
          />
          Refresh
        </Button>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2">
              <span>Personel Aktif</span>
              <Badge variant="secondary" className="tabular-nums">
                {filteredItems.length}
              </Badge>
            </CardTitle>

            <div className="w-full sm:w-72">
              <InputGroup className="h-10">
                <InputGroupAddon align="inline-start">
                  <SearchIcon />
                </InputGroupAddon>
                <InputGroupInput
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Cari nama atau jabatan..."
                  aria-label="Cari personnel"
                />
                {search && (
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton
                      size="icon-sm"
                      aria-label="Bersihkan pencarian"
                      onClick={() => setSearch("")}
                    >
                      <XIcon />
                    </InputGroupButton>
                  </InputGroupAddon>
                )}
              </InputGroup>
            </div>
          </div>

          <ToggleGroup
            value={[roleFilter]}
            onValueChange={(values) => {
              const next = values.find((v) => v !== roleFilter) ?? values[0]
              if (next) setRoleFilter(next)
            }}
            variant="outline"
            className="flex flex-wrap gap-1.5"
          >
            {ROLE_FILTERS.map((role) => (
              <ToggleGroupItem
                key={role}
                value={role}
                className="h-9 px-3 text-sm"
              >
                {role === "all" ? "Semua Role" : formatRoleLabel(role)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((idx) => (
                <Skeleton key={idx} className="h-28 w-full" />
              ))}
            </div>
          ) : filteredItems.length === 0 ? (
            <Empty className="border-0 py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <UsersIcon />
                </EmptyMedia>
                <EmptyTitle>Personel tidak ditemukan</EmptyTitle>
                <EmptyDescription>
                  Coba ubah filter jabatan atau kata kunci pencarian.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredItems.map((person) => {
                const effectiveRole = person.role || person.personnel_type
                const isSelf = person.personnel_id === profile?.entity_id
                return (
                  <div
                    key={person.personnel_id}
                    className="flex flex-col justify-between gap-3 rounded-lg border bg-card p-4"
                  >
                    <div className="flex items-start gap-3">
                      <Avatar className="size-10 shrink-0">
                        <AvatarFallback>{getInitials(person.nama)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">
                          {person.nama}
                          {isSelf && (
                            <span className="ml-1.5 text-xs text-muted-foreground">
                              (Anda)
                            </span>
                          )}
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          <Badge variant="outline">
                            {formatRoleLabel(effectiveRole)}
                          </Badge>
                          <Badge
                            variant={
                              person.status === "active"
                                ? "secondary"
                                : "destructive"
                            }
                          >
                            {formatStatusLabel(person.status)}
                          </Badge>
                        </div>
                      </div>
                    </div>

                    {canSendMessage && !isSelf && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-9 w-full"
                        render={
                          <Link
                            to={`/internal/oas/messages?to=${encodeURIComponent(person.personnel_id)}`}
                          />
                        }
                      >
                        <SendIcon data-icon="inline-start" />
                        Kirim Pesan
                      </Button>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </main>
  )
}
