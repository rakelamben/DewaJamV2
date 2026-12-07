/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react"
import {
  Building2Icon,
  MapPinIcon,
  PencilIcon,
  PhoneIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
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
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "cn"
import {
  createSupplier,
  getSuppliers,
  updateSupplier,
  type SupplierRow,
} from "../../../lib/api"
import { getStatusBadgeClass } from "../../../lib/formatters"
import { useAuth } from "../../auth/AuthContext"

type SupplierForm = {
  nama: string
  kontak: string
  alamat: string
  is_active: boolean
}

const emptyForm: SupplierForm = {
  nama: "",
  kontak: "",
  alamat: "",
  is_active: true,
}

export default function MasterdataSuppliersPage() {
  const { session } = useAuth()
  const [suppliers, setSuppliers] = useState<SupplierRow[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">(
    "all"
  )

  const [sheetOpen, setSheetOpen] = useState(false)
  const [editing, setEditing] = useState<SupplierRow | null>(null)
  const [form, setForm] = useState<SupplierForm>(emptyForm)

  const load = useCallback(async () => {
    if (!session?.access_token) return
    setLoading(true)
    try {
      setSuppliers(await getSuppliers(session.access_token))
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Data supplier gagal dimuat."
      )
    } finally {
      setLoading(false)
    }
  }, [session?.access_token])

  useEffect(() => {
    void load()
  }, [load])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return suppliers.filter((s) => {
      if (statusFilter === "active" && !s.is_active) return false
      if (statusFilter === "inactive" && s.is_active) return false
      if (!q) return true
      return `${s.nama} ${s.kontak ?? ""} ${s.alamat ?? ""}`
        .toLowerCase()
        .includes(q)
    })
  }, [suppliers, search, statusFilter])

  function openCreate() {
    setEditing(null)
    setForm(emptyForm)
    setSheetOpen(true)
  }

  function openEdit(supplier: SupplierRow) {
    setEditing(supplier)
    setForm({
      nama: supplier.nama,
      kontak: supplier.kontak ?? "",
      alamat: supplier.alamat ?? "",
      is_active: supplier.is_active,
    })
    setSheetOpen(true)
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!session?.access_token || !form.nama.trim()) return
    setSaving(true)
    try {
      if (editing) {
        await updateSupplier(session.access_token, editing.supplier_id, {
          nama: form.nama.trim(),
          kontak: form.kontak.trim() || null,
          alamat: form.alamat.trim() || null,
          is_active: form.is_active,
        })
        toast.success("Data supplier diperbarui.")
      } else {
        await createSupplier(session.access_token, {
          nama: form.nama.trim(),
          kontak: form.kontak.trim() || null,
          alamat: form.alamat.trim() || null,
          is_active: form.is_active,
        })
        toast.success("Supplier baru ditambahkan.")
      }
      setSheetOpen(false)
      await load()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Supplier gagal disimpan."
      )
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(supplier: SupplierRow) {
    if (!session?.access_token) return
    try {
      await updateSupplier(session.access_token, supplier.supplier_id, {
        is_active: !supplier.is_active,
      })
      toast.success(
        `${supplier.nama} ${
          !supplier.is_active ? "diaktifkan" : "dinonaktifkan"
        }.`
      )
      await load()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Status gagal diubah."
      )
    }
  }

  return (
    <main className="grid gap-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Master Data Supplier
          </h1>
          <p className="text-sm text-muted-foreground">
            Kelola mitra pemasok untuk PO Supplier, DSS Supplier, dan catatan HPP.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={() => void load()}
            disabled={loading}
          >
            <RefreshCwIcon
              data-icon="inline-start"
              className={cn(loading && "animate-spin")}
            />
            Refresh
          </Button>
          <Button onClick={openCreate}>
            <PlusIcon data-icon="inline-start" />
            Tambah Supplier
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CardTitle>Daftar Supplier</CardTitle>
              <Badge variant="secondary" className="tabular-nums">
                {visible.length}
              </Badge>
            </div>
            <InputGroup className="w-full sm:w-72">
              <InputGroupAddon>
                <SearchIcon className="size-4 text-muted-foreground" />
              </InputGroupAddon>
              <InputGroupInput
                placeholder="Cari nama, kontak, atau alamat..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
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

          <ToggleGroup
            value={[statusFilter]}
            onValueChange={(values) => {
              const next = values[0] as "all" | "active" | "inactive" | undefined
              if (next) setStatusFilter(next)
            }}
            variant="outline"
            className="justify-start"
          >
            <ToggleGroupItem value="all">Semua</ToggleGroupItem>
            <ToggleGroupItem value="active">Aktif</ToggleGroupItem>
            <ToggleGroupItem value="inactive">Nonaktif</ToggleGroupItem>
          </ToggleGroup>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="grid gap-3">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-12 w-full rounded-lg" />
              ))}
            </div>
          ) : visible.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Building2Icon />
                </EmptyMedia>
                <EmptyTitle>Supplier tidak ditemukan</EmptyTitle>
                <EmptyDescription>
                  Tambahkan supplier baru atau sesuaikan filter pencarian.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button size="sm" onClick={openCreate}>
                  <PlusIcon data-icon="inline-start" />
                  Tambah Supplier
                </Button>
              </EmptyContent>
            </Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nama Supplier</TableHead>
                  <TableHead>Kontak</TableHead>
                  <TableHead>Alamat</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((sup) => (
                  <TableRow key={sup.supplier_id}>
                    <TableCell className="font-medium">{sup.nama}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {sup.kontak ? (
                        <span className="inline-flex items-center gap-1.5">
                          <PhoneIcon className="size-3.5" />
                          {sup.kontak}
                        </span>
                      ) : (
                        "-"
                      )}
                    </TableCell>
                    <TableCell className="max-w-sm whitespace-normal text-muted-foreground">
                      {sup.alamat ? (
                        <span className="inline-flex items-start gap-1.5">
                          <MapPinIcon className="mt-0.5 size-3.5 shrink-0" />
                          {sup.alamat}
                        </span>
                      ) : (
                        "-"
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={getStatusBadgeClass(
                          sup.is_active ? "active" : "inactive"
                        )}
                      >
                        {sup.is_active ? "Aktif" : "Nonaktif"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void toggleActive(sup)}
                        >
                          {sup.is_active ? "Nonaktifkan" : "Aktifkan"}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openEdit(sup)}
                        >
                          <PencilIcon data-icon="inline-start" />
                          Edit
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
        >
          <SheetHeader className="border-b px-6 py-4">
            <SheetTitle>
              {editing ? "Edit Supplier" : "Tambah Supplier"}
            </SheetTitle>
            <SheetDescription>
              Lengkapi nama, nomor kontak, dan alamat supplier.
            </SheetDescription>
          </SheetHeader>

          <form
            onSubmit={handleSubmit}
            className="flex min-h-0 flex-1 flex-col"
          >
            <ScrollArea className="min-h-0 flex-1">
              <div className="px-6 py-5">
                <FieldGroup>
                  <Field>
                    <FieldLabel>Nama Supplier</FieldLabel>
                    <Input
                      value={form.nama}
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          nama: event.target.value,
                        }))
                      }
                      placeholder="Contoh: PT Horologi Nusantara"
                      required
                    />
                  </Field>

                  <Field>
                    <FieldLabel>Kontak / Telepon / Email</FieldLabel>
                    <Input
                      value={form.kontak}
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          kontak: event.target.value,
                        }))
                      }
                      placeholder="Contoh: 0812-3456-7890"
                    />
                  </Field>

                  <Field>
                    <FieldLabel>Alamat</FieldLabel>
                    <Textarea
                      className="min-h-24"
                      value={form.alamat}
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          alamat: event.target.value,
                        }))
                      }
                      placeholder="Alamat lengkap gudang/kantor supplier..."
                    />
                  </Field>

                  <Field orientation="horizontal">
                    <Checkbox
                      id="supplier-active"
                      checked={form.is_active}
                      onCheckedChange={(checked) =>
                        setForm((prev) => ({
                          ...prev,
                          is_active: Boolean(checked),
                        }))
                      }
                    />
                    <FieldLabel htmlFor="supplier-active">
                      Supplier aktif (tampil di pilihan PO Supplier)
                    </FieldLabel>
                  </Field>
                </FieldGroup>
              </div>
            </ScrollArea>

            <SheetFooter className="flex-row justify-end gap-2 border-t px-6 py-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setSheetOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={saving || !form.nama.trim()}>
                {saving ? "Menyimpan..." : "Simpan"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </main>
  )
}
