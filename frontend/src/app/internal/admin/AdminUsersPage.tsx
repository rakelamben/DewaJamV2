import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react"
import {
  AlertTriangleIcon,
  KeyRoundIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  ShieldAlertIcon,
  UserCheckIcon,
  UserXIcon,
  UsersIcon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  createAdminUser,
  getAdminUsers,
  updateAdminUser,
  type AdminUserAccount,
  type InternalRole,
} from "../../../../lib/admin-api"
import { formatRoleLabel, getRoleTone } from "../../../../lib/formatters"
import { useAuth } from "../../../auth/AuthContext"

const ROLE_OPTIONS: Array<{ value: InternalRole; label: string }> = [
  { value: "admin", label: "Admin (SysAdmin)" },
  { value: "executive", label: "Executive" },
  { value: "manager", label: "Manager" },
  { value: "staf_operasional", label: "Staf Operasional" },
  { value: "staf_gudang", label: "Staf Gudang" },
]

export default function AdminUsersPage() {
  const { session, profile } = useAuth()
  const [accounts, setAccounts] = useState<AdminUserAccount[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [roleFilter, setRoleFilter] = useState("all")
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "disabled">("all")

  // Create Sheet
  const [createOpen, setCreateOpen] = useState(false)
  const [newNama, setNewNama] = useState("")
  const [newUsername, setNewUsername] = useState("")
  const [newEmail, setNewEmail] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [newRole, setNewRole] = useState<InternalRole>("staf_operasional")
  const [creating, setCreating] = useState(false)

  // Edit Sheet
  const [editing, setEditing] = useState<AdminUserAccount | null>(null)
  const [editNama, setEditNama] = useState("")
  const [editUsername, setEditUsername] = useState("")
  const [editRole, setEditRole] = useState<InternalRole>("staf_operasional")
  const [editPassword, setEditPassword] = useState("")
  const [saving, setSaving] = useState(false)

  // Toggle status confirmation Dialog
  const [toggleTarget, setToggleTarget] = useState<AdminUserAccount | null>(null)
  const [toggling, setToggling] = useState(false)

  const load = useCallback(async () => {
    if (!session?.access_token) return
    setLoading(true)
    setError(null)
    try {
      setAccounts(await getAdminUsers(session.access_token))
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal memuat daftar akun internal."
      setError(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }, [session?.access_token])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return accounts.filter((acc) => {
      if (roleFilter !== "all" && acc.role !== roleFilter) return false
      if (statusFilter === "active" && !acc.is_active) return false
      if (statusFilter === "disabled" && acc.is_active) return false
      if (!q) return true
      return (
        acc.nama.toLowerCase().includes(q) ||
        (acc.username ?? "").toLowerCase().includes(q) ||
        (acc.email ?? "").toLowerCase().includes(q)
      )
    })
  }, [accounts, search, roleFilter, statusFilter])

  function openEdit(acc: AdminUserAccount) {
    setEditing(acc)
    setEditNama(acc.nama)
    setEditUsername(acc.username ?? "")
    setEditRole(acc.role)
    setEditPassword("")
  }

  async function handleCreateSubmit(event: FormEvent) {
    event.preventDefault()
    if (!session?.access_token) return
    setCreating(true)
    try {
      await createAdminUser(session.access_token, {
        nama: newNama.trim(),
        username: newUsername.trim(),
        email: newEmail.trim(),
        password: newPassword,
        role: newRole,
      })
      toast.success("Akun internal baru berhasil dibuat.")
      setCreateOpen(false)
      setNewNama("")
      setNewUsername("")
      setNewEmail("")
      setNewPassword("")
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal membuat akun.")
    } finally {
      setCreating(false)
    }
  }

  async function handleEditSubmit(event: FormEvent) {
    event.preventDefault()
    if (!session?.access_token || !editing) return
    setSaving(true)
    try {
      await updateAdminUser(session.access_token, editing.personnel_id, {
        nama: editNama.trim(),
        username: editUsername.trim(),
        role: editRole,
        password: editPassword.trim() ? editPassword : undefined,
      })
      toast.success("Profil dan role akun berhasil diperbarui.")
      setEditing(null)
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui akun.")
    } finally {
      setSaving(false)
    }
  }

  async function handleConfirmToggle() {
    if (!session?.access_token || !toggleTarget) return
    setToggling(true)
    try {
      const nextState = !toggleTarget.is_active
      await updateAdminUser(session.access_token, toggleTarget.personnel_id, {
        is_active: nextState,
      })
      toast.success(
        nextState ? "Akun internal berhasil diaktifkan." : "Akun internal dinonaktifkan."
      )
      setToggleTarget(null)
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengubah status akun.")
    } finally {
      setToggling(false)
    }
  }

  return (
    <main className="grid gap-6 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-5">
        <div className="max-w-2xl space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">
            Manajemen Akun &amp; Role Internal (IAM)
          </h1>
          <p className="text-sm text-muted-foreground">
            Kelola provisioning akun Supabase Auth, penetapan role, reset password, dan
            aktivasi/penonaktifan akses personel internal.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => void load()} disabled={loading}>
            <RefreshCwIcon data-icon="inline-start" className={loading ? "animate-spin" : ""} />
            Refresh
          </Button>
          <Button onClick={() => setCreateOpen(true)}>
            <PlusIcon data-icon="inline-start" />
            Tambah Akun Internal
          </Button>
        </div>
      </header>

      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CardTitle>Daftar Akun Personel</CardTitle>
              <Badge variant="secondary" className="tabular-nums">
                {filtered.length}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Select value={roleFilter} onValueChange={(v) => v && setRoleFilter(v)}>
                <SelectTrigger className="h-9 w-44">
                  <SelectValue>
                    {roleFilter === "all" ? "Semua Role" : formatRoleLabel(roleFilter)}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="all">Semua Role</SelectItem>
                    {ROLE_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>

              <InputGroup className="w-full sm:w-64">
                <InputGroupAddon>
                  <SearchIcon className="size-4 text-muted-foreground" />
                </InputGroupAddon>
                <InputGroupInput
                  placeholder="Cari nama, username, email..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search && (
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton
                      size="icon-xs"
                      aria-label="Hapus pencarian"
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
            value={[statusFilter]}
            onValueChange={(vals) => {
              const next = vals[0] as "all" | "active" | "disabled" | undefined
              if (next) setStatusFilter(next)
            }}
          >
            <ToggleGroupItem value="all">Semua ({accounts.length})</ToggleGroupItem>
            <ToggleGroupItem value="active">
              Aktif ({accounts.filter((a) => a.is_active).length})
            </ToggleGroupItem>
            <ToggleGroupItem value="disabled">
              Nonaktif / Unlinked ({accounts.filter((a) => !a.is_active).length})
            </ToggleGroupItem>
          </ToggleGroup>
        </CardHeader>

        <CardContent className="overflow-x-auto">
          {loading && accounts.length === 0 ? (
            <div className="grid gap-3">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : error ? (
            <Alert variant="destructive">
              <AlertTriangleIcon />
              <AlertTitle>Gagal Memuat Akun</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : filtered.length === 0 ? (
            <Empty className="border py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <UsersIcon />
                </EmptyMedia>
                <EmptyTitle>Tidak Ada Akun Ditemukan</EmptyTitle>
                <EmptyDescription>
                  Sesuaikan filter pencarian atau tambahkan akun internal baru.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button onClick={() => setCreateOpen(true)}>Tambah Akun Internal</Button>
              </EmptyContent>
            </Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nama &amp; Username</TableHead>
                  <TableHead>Email Login</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Login Terakhir</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((acc) => {
                  const isSelf = acc.personnel_id === profile?.entity_id
                  return (
                    <TableRow key={acc.personnel_id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{acc.nama}</span>
                          {isSelf && <Badge variant="secondary">Akun Anda</Badge>}
                        </div>
                        <p className="font-mono text-xs text-muted-foreground">
                          @{acc.username || "-"}
                        </p>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {acc.email ?? <span className="italic">Belum terhubung Auth</span>}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={getRoleTone(acc.role).badge}>
                          {formatRoleLabel(acc.role)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            acc.is_active
                              ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                              : "border-rose-500/35 bg-rose-500/15 text-rose-800 dark:text-rose-300"
                          }
                        >
                          {acc.is_active ? "Aktif" : acc.has_auth ? "Dinonaktifkan" : "Tanpa Auth"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground tabular-nums">
                        {acc.last_sign_in_at
                          ? new Date(acc.last_sign_in_at).toLocaleString("id-ID")
                          : "Belum pernah"}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => openEdit(acc)}>
                            <KeyRoundIcon data-icon="inline-start" />
                            Ubah / Role
                          </Button>
                          {acc.has_auth && !isSelf && (
                            <Button
                              size="sm"
                              variant={acc.is_active ? "ghost" : "secondary"}
                              onClick={() => setToggleTarget(acc)}
                            >
                              {acc.is_active ? (
                                <>
                                  <UserXIcon data-icon="inline-start" />
                                  Nonaktifkan
                                </>
                              ) : (
                                <>
                                  <UserCheckIcon data-icon="inline-start" />
                                  Aktifkan
                                </>
                              )}
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Sheet Tambah Akun */}
      <Sheet open={createOpen} onOpenChange={setCreateOpen}>
        <SheetContent className="flex flex-col gap-0 p-0 sm:max-w-md">
          <SheetHeader className="border-b px-6 py-4">
            <SheetTitle>Tambah Akun Internal Baru</SheetTitle>
            <SheetDescription>
              Membuat user login di Supabase Auth dan menautkannya ke direktori personel.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={(e) => void handleCreateSubmit(e)} className="flex min-h-0 flex-1 flex-col">
            <ScrollArea className="min-h-0 flex-1">
              <div className="px-6 py-5">
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="new-nama">Nama Lengkap</FieldLabel>
                    <Input
                      id="new-nama"
                      value={newNama}
                      onChange={(e) => setNewNama(e.target.value)}
                      placeholder="Contoh: Raka Pratama"
                      required
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="new-username">Username</FieldLabel>
                    <Input
                      id="new-username"
                      value={newUsername}
                      onChange={(e) => setNewUsername(e.target.value)}
                      placeholder="Contoh: raka_gudang"
                      required
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="new-email">Email Login</FieldLabel>
                    <Input
                      id="new-email"
                      type="email"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="raka@dewajam.com"
                      required
                    />
                  </Field>
                  <Field>
                    <FieldLabel>Role Hak Akses</FieldLabel>
                    <Select value={newRole} onValueChange={(v) => v && setNewRole(v as InternalRole)}>
                      <SelectTrigger className="w-full">
                        <SelectValue>{formatRoleLabel(newRole)}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {ROLE_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="new-pass">Password Awal</FieldLabel>
                    <Input
                      id="new-pass"
                      type="password"
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimal 8 karakter"
                      required
                    />
                  </Field>
                </FieldGroup>
              </div>
            </ScrollArea>
            <SheetFooter className="border-t px-6 py-4">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={creating}>
                {creating ? "Menyimpan..." : "Buat Akun"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Sheet Ubah Akun / Mutasi Role / Reset Password */}
      <Sheet open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <SheetContent className="flex flex-col gap-0 p-0 sm:max-w-md">
          <SheetHeader className="border-b px-6 py-4">
            <SheetTitle>Kelola Akun Internal</SheetTitle>
            <SheetDescription>
              Perbarui profil, mutasi role antar level, atau reset password login.
            </SheetDescription>
          </SheetHeader>
          {editing && (
            <form onSubmit={(e) => void handleEditSubmit(e)} className="flex min-h-0 flex-1 flex-col">
              <ScrollArea className="min-h-0 flex-1">
                <div className="px-6 py-5">
                  <FieldGroup>
                    {editing.personnel_id === profile?.entity_id && (
                      <Alert>
                        <ShieldAlertIcon className="size-4" />
                        <AlertTitle>Akun Sendiri</AlertTitle>
                        <AlertDescription>
                          Demi mencegah *self-lockout*, role akun yang sedang login tidak dapat diturunkan.
                        </AlertDescription>
                      </Alert>
                    )}
                    <Field>
                      <FieldLabel htmlFor="edit-nama">Nama Lengkap</FieldLabel>
                      <Input
                        id="edit-nama"
                        value={editNama}
                        onChange={(e) => setEditNama(e.target.value)}
                        required
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="edit-username">Username</FieldLabel>
                      <Input
                        id="edit-username"
                        value={editUsername}
                        onChange={(e) => setEditUsername(e.target.value)}
                        required
                      />
                    </Field>
                    <Field>
                      <FieldLabel>Role Hak Akses</FieldLabel>
                      <Select
                        value={editRole}
                        onValueChange={(v) => v && setEditRole(v as InternalRole)}
                        disabled={editing.personnel_id === profile?.entity_id}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue>{formatRoleLabel(editRole)}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            {ROLE_OPTIONS.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="edit-pass">Reset Password (Opsional)</FieldLabel>
                      <Input
                        id="edit-pass"
                        type="password"
                        minLength={8}
                        value={editPassword}
                        onChange={(e) => setEditPassword(e.target.value)}
                        placeholder="Kosongkan jika tidak diubah"
                      />
                      <FieldDescription>
                        Isi minimal 8 karakter bila ingin mengganti password user ini.
                      </FieldDescription>
                    </Field>
                  </FieldGroup>
                </div>
              </ScrollArea>
              <SheetFooter className="border-t px-6 py-4">
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                  Batal
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? "Menyimpan..." : "Simpan Perubahan"}
                </Button>
              </SheetFooter>
            </form>
          )}
        </SheetContent>
      </Sheet>

      {/* Dialog Konfirmasi Nonaktifkan / Aktifkan */}
      <Dialog open={Boolean(toggleTarget)} onOpenChange={(open) => !open && setToggleTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {toggleTarget?.is_active ? "Nonaktifkan Akun Internal?" : "Aktifkan Kembali Akun?"}
            </DialogTitle>
            <DialogDescription>
              {toggleTarget?.is_active
                ? `Akun ${toggleTarget.nama} (${toggleTarget.email}) akan langsung diblokir dari seluruh endpoint internal.`
                : `Akun ${toggleTarget?.nama} (${toggleTarget?.email}) akan diizinkan login kembali.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setToggleTarget(null)}>
              Batal
            </Button>
            <Button
              variant={toggleTarget?.is_active ? "destructive" : "default"}
              onClick={() => void handleConfirmToggle()}
              disabled={toggling}
            >
              {toggling
                ? "Memproses..."
                : toggleTarget?.is_active
                  ? "Ya, Nonaktifkan"
                  : "Ya, Aktifkan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  )
}
