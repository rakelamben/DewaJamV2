import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react"
import { Link } from "react-router"
import {
  CalendarClockIcon,
  CheckCircle2Icon,
  ClockIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  SendIcon,
  Trash2Icon,
  UserCheckIcon,
  UserXIcon,
  UsersIcon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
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
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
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
import { cn } from "cn"
import {
  formatRoleLabel,
  formatStatusLabel,
  getRoleTone,
  getStatusBadgeClass,
} from "../../../lib/formatters"
import {
  checkInShift,
  createShift,
  deleteShift,
  getInternalPersonnel,
  getShifts,
  updateShift,
  type InternalPersonnel,
  type StaffShift,
} from "../../../lib/api"
import { useAuth } from "../../auth/AuthContext"

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("")
}

function localIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

const ROLE_FILTERS = [
  "all",
  "executive",
  "manager",
  "admin",
  "staf_operasional",
  "staf_gudang",
] as const

const SHIFT_STATUS_OPTIONS = [
  { value: "terjadwal", label: "Terjadwal" },
  { value: "hadir", label: "Hadir" },
  { value: "izin", label: "Izin" },
  { value: "alpha", label: "Alpha" },
] as const

const SHIFT_PRESETS = [
  { label: "Pagi (09:00–17:00)", start: "09:00", end: "17:00" },
  { label: "Siang (13:00–21:00)", start: "13:00", end: "21:00" },
  { label: "Full (09:00–21:00)", start: "09:00", end: "21:00" },
] as const

export default function PersonnelPage() {
  const { session, profile, can } = useAuth()
  const canSendMessage = can("oas.messages.send")
  const canViewShifts = can("oas.shifts.view")
  const canManageShifts = can("oas.shifts.manage")

  const [activeTab, setActiveTab] = useState<"directory" | "shifts">(
    "directory"
  )
  const [items, setItems] = useState<InternalPersonnel[]>([])
  const [shifts, setShifts] = useState<StaffShift[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [roleFilter, setRoleFilter] = useState("all")

  // Shift filter & form state
  const [shiftSearch, setShiftSearch] = useState("")
  const [shiftDateFilter, setShiftDateFilter] = useState<
    "all" | "today" | "next7"
  >("all")
  const [shiftStatusFilter, setShiftStatusFilter] = useState<
    "all" | "terjadwal" | "hadir" | "absen" | "izin" | "alpha"
  >("all")
  const [shiftSheetOpen, setShiftSheetOpen] = useState(false)
  const [editingShift, setEditingShift] = useState<StaffShift | null>(null)
  const [shiftPersonnelId, setShiftPersonnelId] = useState("")
  const [shiftDate, setShiftDate] = useState(() => localIsoDate(new Date()))
  const [shiftStart, setShiftStart] = useState("09:00")
  const [shiftEnd, setShiftEnd] = useState("17:00")
  const [shiftStatus, setShiftStatus] = useState("terjadwal")
  const [savingShift, setSavingShift] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<StaffShift | null>(null)
  const [deleting, setDeleting] = useState(false)

  const todayWib = useMemo(() => localIsoDate(new Date()), [])

  const load = useCallback(async () => {
    if (!session?.access_token) return
    setLoading(true)
    try {
      const [directoryRows, shiftRows] = await Promise.all([
        getInternalPersonnel(session.access_token),
        canViewShifts
          ? getShifts(session.access_token).catch(() => [])
          : Promise.resolve([]),
      ])
      setItems(directoryRows)
      setShifts(shiftRows)
      const firstStaff = directoryRows.find(
        (p) =>
          (p.role || p.personnel_type) === "staf_operasional" ||
          (p.role || p.personnel_type) === "staf_gudang"
      )
      if (!shiftPersonnelId && firstStaff) {
        setShiftPersonnelId(firstStaff.personnel_id)
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Direktori gagal dimuat."
      )
    } finally {
      setLoading(false)
    }
  }, [session?.access_token, canViewShifts, shiftPersonnelId])

  useEffect(() => {
    void load()
  }, [load])

  const staffOptions = useMemo(
    () =>
      items.filter(
        (p) =>
          (p.role || p.personnel_type) === "staf_operasional" ||
          (p.role || p.personnel_type) === "staf_gudang"
      ),
    [items]
  )

  const selectedShiftPersonLabel = useMemo(() => {
    const found = items.find((p) => p.personnel_id === shiftPersonnelId)
    return found
      ? `${found.nama} (${formatRoleLabel(found.role || found.personnel_type)})`
      : "Pilih staf..."
  }, [items, shiftPersonnelId])

  const filteredItems = useMemo(() => {
    const q = search.toLowerCase().trim()
    return items
      .filter((person) => {
        const effectiveRole = (
          person.role ||
          person.personnel_type ||
          ""
        ).toLowerCase()
        if (roleFilter !== "all" && effectiveRole !== roleFilter) return false
        if (!q) return true
        return [person.nama, formatRoleLabel(effectiveRole)].some((field) =>
          field.toLowerCase().includes(q)
        )
      })
      .sort((a, b) => {
        const aSelf = a.personnel_id === profile?.entity_id
        const bSelf = b.personnel_id === profile?.entity_id
        if (aSelf !== bSelf) return aSelf ? -1 : 1
        const toneA = getRoleTone(a.role || a.personnel_type).order
        const toneB = getRoleTone(b.role || b.personnel_type).order
        if (toneA !== toneB) return toneA - toneB
        return a.nama.localeCompare(b.nama, "id")
      })
  }, [items, roleFilter, search, profile?.entity_id])

  const shiftCounts = useMemo(() => {
    let terjadwal = 0
    let hadir = 0
    let absen = 0
    for (const s of shifts) {
      if (s.status_kehadiran === "terjadwal") terjadwal += 1
      else if (s.status_kehadiran === "hadir") hadir += 1
      else absen += 1
    }
    return { total: shifts.length, terjadwal, hadir, absen }
  }, [shifts])

  const visibleShifts = useMemo(() => {
    const q = shiftSearch.trim().toLowerCase()
    const next7End = (() => {
      const d = new Date()
      d.setDate(d.getDate() + 7)
      return localIsoDate(d)
    })()

    return shifts.filter((s) => {
      if (shiftStatusFilter === "absen") {
        if (s.status_kehadiran !== "izin" && s.status_kehadiran !== "alpha") {
          return false
        }
      } else if (
        shiftStatusFilter !== "all" &&
        s.status_kehadiran !== shiftStatusFilter
      ) {
        return false
      }

      if (shiftDateFilter === "today" && s.tanggal !== todayWib) return false
      if (
        shiftDateFilter === "next7" &&
        (s.tanggal < todayWib || s.tanggal > next7End)
      ) {
        return false
      }

      if (!q) return true
      return `${s.personnel_name ?? ""} ${s.tanggal}`.toLowerCase().includes(q)
    })
  }, [shifts, shiftStatusFilter, shiftDateFilter, shiftSearch, todayWib])

  const isInvalidShiftTime = shiftEnd <= shiftStart

  function openCreateShiftSheet() {
    setEditingShift(null)
    setShiftDate(todayWib)
    setShiftStart("09:00")
    setShiftEnd("17:00")
    setShiftStatus("terjadwal")
    if (!shiftPersonnelId && staffOptions[0]) {
      setShiftPersonnelId(staffOptions[0].personnel_id)
    }
    setShiftSheetOpen(true)
  }

  function openEditShiftSheet(shift: StaffShift) {
    setEditingShift(shift)
    setShiftPersonnelId(shift.personnel_id)
    setShiftDate(shift.tanggal)
    setShiftStart(String(shift.jam_mulai).slice(0, 5))
    setShiftEnd(String(shift.jam_selesai).slice(0, 5))
    setShiftStatus(shift.status_kehadiran)
    setShiftSheetOpen(true)
  }

  async function handleSaveShift(event: FormEvent) {
    event.preventDefault()
    if (!session?.access_token || !canManageShifts) return
    if (!shiftPersonnelId || !shiftDate || !shiftStart || !shiftEnd) {
      toast.error("Lengkapi staf, tanggal, dan jam shift.")
      return
    }
    if (isInvalidShiftTime) {
      toast.error("Jam selesai harus lebih besar dari jam mulai.")
      return
    }
    setSavingShift(true)
    try {
      if (editingShift) {
        await updateShift(session.access_token, editingShift.shift_id, {
          tanggal: shiftDate,
          jam_mulai: shiftStart,
          jam_selesai: shiftEnd,
          status_kehadiran: shiftStatus,
        })
        toast.success("Jadwal shift berhasil diperbarui.")
      } else {
        await createShift(session.access_token, {
          personnel_id: shiftPersonnelId,
          tanggal: shiftDate,
          jam_mulai: shiftStart,
          jam_selesai: shiftEnd,
          status_kehadiran: shiftStatus,
        })
        toast.success("Jadwal shift ditambahkan & notifikasi dikirim ke staf.")
      }
      setShiftSheetOpen(false)
      await load()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal menyimpan jadwal shift."
      )
    } finally {
      setSavingShift(false)
    }
  }

  async function handleUpdateAttendance(shiftId: string, status: string) {
    if (!session?.access_token || !canManageShifts) return
    try {
      await updateShift(session.access_token, shiftId, {
        status_kehadiran: status,
      })
      toast.success(`Kehadiran diperbarui menjadi ${formatStatusLabel(status)}.`)
      await load()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal memperbarui kehadiran."
      )
    }
  }

  async function handleCheckIn(shiftId: string) {
    if (!session?.access_token) return
    try {
      await checkInShift(session.access_token, shiftId)
      toast.success("Check-in berhasil! Kehadiran Anda tercatat Hadir.")
      await load()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Check-in shift gagal."
      )
    }
  }

  async function handleDeleteShift() {
    if (!session?.access_token || !deleteTarget) return
    setDeleting(true)
    try {
      await deleteShift(session.access_token, deleteTarget.shift_id)
      toast.success("Jadwal shift dihapus.")
      setDeleteTarget(null)
      await load()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal menghapus shift."
      )
    } finally {
      setDeleting(false)
    }
  }

  return (
    <main className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Personel &amp; Shift
          </h1>
          <p className="text-sm text-muted-foreground">
            Direktori personel internal serta manajemen jadwal shift dan
            kehadiran staf.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => void load()}
            disabled={loading}
          >
            <RefreshCwIcon
              data-icon="inline-start"
              className={loading ? "animate-spin" : undefined}
            />
            Refresh
          </Button>
          {canManageShifts && activeTab === "shifts" && (
            <Button onClick={openCreateShiftSheet}>
              <PlusIcon data-icon="inline-start" />
              Tambah Shift
            </Button>
          )}
        </div>
      </div>

      {canViewShifts && (
        <ToggleGroup
          value={[activeTab]}
          onValueChange={(values) => {
            const next = values[0]
            if (next === "directory" || next === "shifts") {
              setActiveTab(next)
            }
          }}
          variant="outline"
          className="justify-start"
        >
          <ToggleGroupItem value="directory">
            <UsersIcon data-icon="inline-start" />
            Direktori Staf ({items.length})
          </ToggleGroupItem>
          <ToggleGroupItem value="shifts">
            <CalendarClockIcon data-icon="inline-start" />
            Jadwal Shift &amp; Kehadiran ({shifts.length})
          </ToggleGroupItem>
        </ToggleGroup>
      )}

      {/* Tab 1: Direktori Staf */}
      {activeTab === "directory" && (
        <Card>
          <CardHeader className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="flex items-center gap-2">
                <span>Personel Internal</span>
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
              <div className="flex flex-col gap-3">
                {[1, 2, 3, 4, 5].map((idx) => (
                  <Skeleton key={idx} className="h-12 w-full" />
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
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nama Personel</TableHead>
                      <TableHead>Jabatan / Role</TableHead>
                      <TableHead>Status</TableHead>
                      {canSendMessage && (
                        <TableHead className="text-right">Aksi</TableHead>
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredItems.map((person) => {
                      const effectiveRole = person.role || person.personnel_type
                      const tone = getRoleTone(effectiveRole)
                      const isSelf = person.personnel_id === profile?.entity_id
                      const isActive = person.status === "active"

                      return (
                        <TableRow
                          key={person.personnel_id}
                          className={isSelf ? "bg-accent/25" : undefined}
                        >
                          <TableCell>
                            <div className="flex items-center gap-3">
                              <Avatar className="size-9 shrink-0">
                                <AvatarFallback
                                  className={cn(
                                    "text-xs font-semibold",
                                    tone.avatar
                                  )}
                                >
                                  {getInitials(person.nama)}
                                </AvatarFallback>
                              </Avatar>
                              <div className="flex items-center gap-2">
                                <span className="font-medium">
                                  {person.nama}
                                </span>
                                {isSelf && <Badge variant="default">Anda</Badge>}
                              </div>
                            </div>
                          </TableCell>

                          <TableCell>
                            <Badge
                              variant="outline"
                              className={cn("font-medium", tone.badge)}
                            >
                              {formatRoleLabel(effectiveRole)}
                            </Badge>
                          </TableCell>

                          <TableCell>
                            {isActive ? (
                              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                                <span className="size-1.5 rounded-full bg-emerald-500" />
                                {formatStatusLabel(person.status)}
                              </span>
                            ) : (
                              <Badge variant="destructive">
                                {formatStatusLabel(person.status)}
                              </Badge>
                            )}
                          </TableCell>

                          {canSendMessage && (
                            <TableCell className="text-right">
                              {!isSelf && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-9 px-3"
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
                            </TableCell>
                          )}
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Tab 2: Jadwal Shift & Kehadiran */}
      {activeTab === "shifts" && canViewShifts && (
        <div className="grid gap-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card
              className={cn(
                "cursor-pointer transition-colors hover:border-primary/40",
                shiftStatusFilter === "all" &&
                  "border-primary/50 ring-1 ring-primary/20"
              )}
              onClick={() => setShiftStatusFilter("all")}
            >
              <CardContent className="flex items-center gap-3 p-5">
                <div className="rounded-lg bg-primary/10 p-2.5 text-primary">
                  <CalendarClockIcon className="size-5" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Total Shift</p>
                  <p className="text-2xl font-semibold tabular-nums">
                    {shiftCounts.total}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card
              className={cn(
                "cursor-pointer transition-colors hover:border-sky-500/40",
                shiftStatusFilter === "terjadwal" &&
                  "border-sky-500/60 ring-1 ring-sky-500/20"
              )}
              onClick={() => setShiftStatusFilter("terjadwal")}
            >
              <CardContent className="flex items-center gap-3 p-5">
                <div className="rounded-lg bg-sky-500/15 p-2.5 text-sky-700 dark:text-sky-400">
                  <ClockIcon className="size-5" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Terjadwal</p>
                  <p className="text-2xl font-semibold text-sky-700 tabular-nums dark:text-sky-400">
                    {shiftCounts.terjadwal}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card
              className={cn(
                "cursor-pointer transition-colors hover:border-emerald-500/40",
                shiftStatusFilter === "hadir" &&
                  "border-emerald-500/60 ring-1 ring-emerald-500/20"
              )}
              onClick={() => setShiftStatusFilter("hadir")}
            >
              <CardContent className="flex items-center gap-3 p-5">
                <div className="rounded-lg bg-emerald-500/15 p-2.5 text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2Icon className="size-5" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Hadir</p>
                  <p className="text-2xl font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                    {shiftCounts.hadir}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card
              className={cn(
                "cursor-pointer transition-colors hover:border-amber-500/40",
                shiftStatusFilter === "absen" &&
                  "border-amber-500/60 ring-1 ring-amber-500/20"
              )}
              onClick={() => setShiftStatusFilter("absen")}
            >
              <CardContent className="flex items-center gap-3 p-5">
                <div className="rounded-lg bg-amber-500/15 p-2.5 text-amber-700 dark:text-amber-400">
                  <UserXIcon className="size-5" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Izin / Alpha</p>
                  <p className="text-2xl font-semibold text-amber-700 tabular-nums dark:text-amber-400">
                    {shiftCounts.absen}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CardTitle>Jadwal Shift Staf</CardTitle>
                  <Badge variant="secondary" className="tabular-nums">
                    {visibleShifts.length}
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {canManageShifts && (
                    <InputGroup className="w-full sm:w-64">
                      <InputGroupAddon>
                        <SearchIcon className="size-4 text-muted-foreground" />
                      </InputGroupAddon>
                      <InputGroupInput
                        placeholder="Cari nama staf atau tanggal..."
                        value={shiftSearch}
                        onChange={(event) => setShiftSearch(event.target.value)}
                      />
                      {shiftSearch && (
                        <InputGroupAddon align="inline-end">
                          <InputGroupButton
                            size="icon-xs"
                            aria-label="Hapus pencarian shift"
                            onClick={() => setShiftSearch("")}
                          >
                            <XIcon />
                          </InputGroupButton>
                        </InputGroupAddon>
                      )}
                    </InputGroup>
                  )}

                  <ToggleGroup
                    value={[shiftDateFilter]}
                    onValueChange={(values) => {
                      const next = values[0] as
                        | "all"
                        | "today"
                        | "next7"
                        | undefined
                      if (next) setShiftDateFilter(next)
                    }}
                    variant="outline"
                  >
                    <ToggleGroupItem value="all">Semua Tanggal</ToggleGroupItem>
                    <ToggleGroupItem value="today">Hari Ini</ToggleGroupItem>
                    <ToggleGroupItem value="next7">7 Hari</ToggleGroupItem>
                  </ToggleGroup>
                </div>
              </div>

              <ToggleGroup
                value={[shiftStatusFilter]}
                onValueChange={(values) => {
                  const next = values[0] as
                    | "all"
                    | "terjadwal"
                    | "hadir"
                    | "absen"
                    | "izin"
                    | "alpha"
                    | undefined
                  if (next) setShiftStatusFilter(next)
                }}
                variant="outline"
                className="flex-wrap justify-start"
              >
                <ToggleGroupItem value="all">Semua</ToggleGroupItem>
                <ToggleGroupItem value="terjadwal">Terjadwal</ToggleGroupItem>
                <ToggleGroupItem value="hadir">Hadir</ToggleGroupItem>
                <ToggleGroupItem value="izin">Izin</ToggleGroupItem>
                <ToggleGroupItem value="alpha">Alpha</ToggleGroupItem>
              </ToggleGroup>
            </CardHeader>

            <CardContent>
              {loading ? (
                <div className="grid gap-3">
                  {Array.from({ length: 4 }).map((_, index) => (
                    <Skeleton key={index} className="h-12 w-full rounded-lg" />
                  ))}
                </div>
              ) : visibleShifts.length === 0 ? (
                <Empty className="border">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <CalendarClockIcon />
                    </EmptyMedia>
                    <EmptyTitle>Belum ada jadwal shift</EmptyTitle>
                    <EmptyDescription>
                      Jadwal shift dan status kehadiran staf akan muncul di
                      sini.
                    </EmptyDescription>
                  </EmptyHeader>
                  {canManageShifts && (
                    <EmptyContent>
                      <Button size="sm" onClick={openCreateShiftSheet}>
                        <PlusIcon data-icon="inline-start" />
                        Tambah Shift
                      </Button>
                    </EmptyContent>
                  )}
                </Empty>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tanggal</TableHead>
                      <TableHead>Jam Shift</TableHead>
                      <TableHead>Staf</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Kehadiran</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visibleShifts.map((shift) => {
                      const canSelfCheckIn =
                        shift.personnel_id === profile?.entity_id &&
                        shift.status_kehadiran === "terjadwal" &&
                        shift.tanggal === todayWib

                      return (
                        <TableRow key={shift.shift_id}>
                          <TableCell className="whitespace-nowrap font-medium tabular-nums">
                            {shift.tanggal}
                            {shift.tanggal === todayWib && (
                              <Badge variant="secondary" className="ml-2 text-xs">
                                Hari Ini
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">
                            {String(shift.jam_mulai).slice(0, 5)} –{" "}
                            {String(shift.jam_selesai).slice(0, 5)}
                          </TableCell>
                          <TableCell className="font-medium">
                            {shift.personnel_name || "Staf"}
                          </TableCell>
                          <TableCell>
                            {shift.personnel_role ? (
                              <Badge variant="outline">
                                {formatRoleLabel(shift.personnel_role)}
                              </Badge>
                            ) : (
                              "-"
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={getStatusBadgeClass(
                                shift.status_kehadiran
                              )}
                            >
                              {formatStatusLabel(shift.status_kehadiran)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1.5">
                              {canSelfCheckIn && (
                                <Button
                                  size="sm"
                                  onClick={() => void handleCheckIn(shift.shift_id)}
                                >
                                  <UserCheckIcon data-icon="inline-start" />
                                  Check-In Hadir
                                </Button>
                              )}
                              {canManageShifts && (
                                <>
                                  {shift.status_kehadiran !== "hadir" && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() =>
                                        void handleUpdateAttendance(
                                          shift.shift_id,
                                          "hadir"
                                        )
                                      }
                                    >
                                      Hadir
                                    </Button>
                                  )}
                                  {shift.status_kehadiran !== "izin" && (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() =>
                                        void handleUpdateAttendance(
                                          shift.shift_id,
                                          "izin"
                                        )
                                      }
                                    >
                                      Izin
                                    </Button>
                                  )}
                                  {shift.status_kehadiran !== "alpha" && (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() =>
                                        void handleUpdateAttendance(
                                          shift.shift_id,
                                          "alpha"
                                        )
                                      }
                                    >
                                      Alpha
                                    </Button>
                                  )}
                                  <Button
                                    size="icon-sm"
                                    variant="ghost"
                                    aria-label="Edit shift"
                                    onClick={() => openEditShiftSheet(shift)}
                                  >
                                    <PencilIcon className="size-4" />
                                  </Button>
                                  <Button
                                    size="icon-sm"
                                    variant="ghost"
                                    aria-label="Hapus shift"
                                    onClick={() => setDeleteTarget(shift)}
                                  >
                                    <Trash2Icon className="size-4 text-destructive" />
                                  </Button>
                                </>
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
        </div>
      )}

      {/* Right Sheet: Tambah / Edit Shift */}
      <Sheet open={shiftSheetOpen} onOpenChange={setShiftSheetOpen}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
        >
          <SheetHeader className="border-b px-6 py-4">
            <SheetTitle>
              {editingShift ? "Edit Jadwal Shift" : "Tambah Jadwal Shift"}
            </SheetTitle>
            <SheetDescription>
              {editingShift
                ? "Perbarui tanggal, jam kerja, atau status kehadiran shift."
                : "Jadwalkan shift kerja staf kasir atau gudang."}
            </SheetDescription>
          </SheetHeader>

          <form
            onSubmit={handleSaveShift}
            className="flex min-h-0 flex-1 flex-col"
          >
            <ScrollArea className="min-h-0 flex-1">
              <div className="px-6 py-5">
                <FieldGroup>
                  <Field>
                    <FieldLabel>Staf</FieldLabel>
                    <Select
                      value={shiftPersonnelId}
                      onValueChange={(value) =>
                        setShiftPersonnelId(value ?? "")
                      }
                      disabled={Boolean(editingShift)}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Pilih staf...">
                          {selectedShiftPersonLabel}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {staffOptions.map((staf) => (
                            <SelectItem
                              key={staf.personnel_id}
                              value={staf.personnel_id}
                            >
                              {staf.nama} (
                              {formatRoleLabel(
                                staf.role || staf.personnel_type
                              )}
                              )
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field>
                    <FieldLabel>Tanggal</FieldLabel>
                    <Input
                      type="date"
                      value={shiftDate}
                      onChange={(event) => setShiftDate(event.target.value)}
                      required
                    />
                  </Field>

                  <Field>
                    <FieldLabel>Preset Jam Shift</FieldLabel>
                    <div className="flex flex-wrap gap-1.5">
                      {SHIFT_PRESETS.map((preset) => (
                        <Button
                          key={preset.label}
                          type="button"
                          size="xs"
                          variant={
                            shiftStart === preset.start &&
                            shiftEnd === preset.end
                              ? "secondary"
                              : "outline"
                          }
                          onClick={() => {
                            setShiftStart(preset.start)
                            setShiftEnd(preset.end)
                          }}
                        >
                          {preset.label}
                        </Button>
                      ))}
                    </div>
                  </Field>

                  <div className="grid grid-cols-2 gap-3">
                    <Field>
                      <FieldLabel>Jam Mulai</FieldLabel>
                      <Input
                        type="time"
                        value={shiftStart}
                        onChange={(event) => setShiftStart(event.target.value)}
                        required
                      />
                    </Field>
                    <Field>
                      <FieldLabel>Jam Selesai</FieldLabel>
                      <Input
                        type="time"
                        value={shiftEnd}
                        onChange={(event) => setShiftEnd(event.target.value)}
                        required
                      />
                    </Field>
                  </div>
                  {isInvalidShiftTime && (
                    <p className="text-xs font-medium text-destructive">
                      Jam selesai harus lebih besar dari jam mulai.
                    </p>
                  )}

                  <Field>
                    <FieldLabel>Status Kehadiran</FieldLabel>
                    <Select
                      value={shiftStatus}
                      onValueChange={(value) =>
                        setShiftStatus(value ?? "terjadwal")
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue>
                          {SHIFT_STATUS_OPTIONS.find(
                            (o) => o.value === shiftStatus
                          )?.label ?? "Terjadwal"}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {SHIFT_STATUS_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                </FieldGroup>
              </div>
            </ScrollArea>

            <SheetFooter className="flex-row justify-end gap-2 border-t px-6 py-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShiftSheetOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={savingShift || !shiftPersonnelId || isInvalidShiftTime}
              >
                {savingShift ? "Menyimpan..." : "Simpan Jadwal"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Delete Shift Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Jadwal Shift?</DialogTitle>
            <DialogDescription>
              Jadwal shift untuk{" "}
              <strong>{deleteTarget?.personnel_name || "staf"}</strong> pada{" "}
              <strong>{deleteTarget?.tanggal}</strong> akan dihapus permanen.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleting}
              onClick={() => void handleDeleteShift()}
            >
              {deleting ? "Menghapus..." : "Ya, Hapus"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  )
}
