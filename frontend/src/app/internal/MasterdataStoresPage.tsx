/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react"
import {
  ClockIcon,
  ExternalLinkIcon,
  MapPinIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  StoreIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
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
import { cn } from "cn"
import {
  createMasterStore,
  deleteMasterStore,
  getMasterStores,
  updateMasterStore,
  type MasterStore,
  type MasterStoreInput,
} from "../../../lib/api"
import { getStatusBadgeClass } from "../../../lib/formatters"
import { useAuth } from "../../auth/AuthContext"

type StoreForm = {
  name: string
  address: string
  google_maps_url: string
  opening_hours: string
  is_active: boolean
}

const emptyForm: StoreForm = {
  name: "",
  address: "",
  google_maps_url: "",
  opening_hours: "",
  is_active: true,
}

const toForm = (store: MasterStore): StoreForm => ({
  name: store.name,
  address: store.address,
  google_maps_url: store.google_maps_url,
  opening_hours: store.opening_hours ?? "",
  is_active: store.is_active,
})

const toPayload = (form: StoreForm): MasterStoreInput => ({
  name: form.name.trim(),
  address: form.address.trim(),
  google_maps_url: form.google_maps_url.trim(),
  opening_hours: form.opening_hours.trim() || null,
  is_active: form.is_active,
})

export default function MasterdataStoresPage() {
  const { session } = useAuth()
  const [stores, setStores] = useState<MasterStore[]>([])
  const [search, setSearch] = useState("")
  const [form, setForm] = useState<StoreForm>(emptyForm)
  const [editing, setEditing] = useState<MasterStore | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<MasterStore | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    if (!session?.access_token) return
    setLoading(true)
    try {
      setStores(await getMasterStores(session.access_token))
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Store gagal dimuat."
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
    if (!q) return stores
    return stores.filter((store) =>
      `${store.name} ${store.address}`.toLowerCase().includes(q)
    )
  }, [stores, search])

  function openCreate() {
    setEditing(null)
    setForm(emptyForm)
    setSheetOpen(true)
  }

  function openEdit(store: MasterStore) {
    setEditing(store)
    setForm(toForm(store))
    setSheetOpen(true)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!session?.access_token) return
    setSaving(true)
    try {
      const payload = toPayload(form)
      const saved = editing
        ? await updateMasterStore(
            session.access_token,
            editing.store_id,
            payload
          )
        : await createMasterStore(session.access_token, payload)
      setStores((current) =>
        editing
          ? current.map((item) =>
              item.store_id === saved.store_id ? saved : item
            )
          : [saved, ...current]
      )
      setSheetOpen(false)
      toast.success(editing ? "Store diperbarui." : "Store ditambahkan.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Store gagal disimpan."
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!session?.access_token || !deleteTarget) return
    setDeleting(true)
    try {
      await deleteMasterStore(session.access_token, deleteTarget.store_id)
      setStores((current) =>
        current.filter((item) => item.store_id !== deleteTarget.store_id)
      )
      toast.success("Store dihapus.")
      setDeleteTarget(null)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Store gagal dihapus."
      )
    } finally {
      setDeleting(false)
    }
  }

  return (
    <main className="grid gap-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Master Data Store
          </h1>
          <p className="text-sm text-muted-foreground">
            Kelola lokasi cabang untuk pickup marketplace dan suplai etalase.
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
            Tambah Store
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CardTitle>Daftar Cabang / Store</CardTitle>
              <Badge variant="secondary" className="tabular-nums">
                {visible.length}
              </Badge>
            </div>
            <InputGroup className="w-full sm:w-72">
              <InputGroupAddon>
                <SearchIcon className="size-4 text-muted-foreground" />
              </InputGroupAddon>
              <InputGroupInput
                placeholder="Cari nama cabang atau alamat..."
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
                  <StoreIcon />
                </EmptyMedia>
                <EmptyTitle>Store tidak ditemukan</EmptyTitle>
                <EmptyDescription>
                  Tambahkan cabang baru atau sesuaikan kata kunci pencarian.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button size="sm" onClick={openCreate}>
                  <PlusIcon data-icon="inline-start" />
                  Tambah Store
                </Button>
              </EmptyContent>
            </Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Store</TableHead>
                  <TableHead>Alamat</TableHead>
                  <TableHead>Jam Operasional</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((store) => (
                  <TableRow key={store.store_id}>
                    <TableCell className="font-medium">{store.name}</TableCell>
                    <TableCell className="max-w-md whitespace-normal text-muted-foreground">
                      <span className="inline-flex items-start gap-1.5">
                        <MapPinIcon className="mt-0.5 size-3.5 shrink-0" />
                        <span>{store.address}</span>
                      </span>
                      {store.google_maps_url && (
                        <a
                          className="ml-2 inline-flex items-center gap-0.5 text-xs text-primary hover:underline"
                          href={store.google_maps_url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Maps
                          <ExternalLinkIcon className="size-3" />
                        </a>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {store.opening_hours ? (
                        <span className="inline-flex items-center gap-1.5">
                          <ClockIcon className="size-3.5" />
                          {store.opening_hours}
                        </span>
                      ) : (
                        "-"
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={getStatusBadgeClass(
                          store.is_active ? "active" : "inactive"
                        )}
                      >
                        {store.is_active ? "Aktif" : "Nonaktif"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Edit store"
                          onClick={() => openEdit(store)}
                        >
                          <PencilIcon className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Hapus store"
                          onClick={() => setDeleteTarget(store)}
                        >
                          <Trash2Icon className="size-4 text-destructive" />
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

      {/* Right Sheet: Tambah / Edit Store */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
        >
          <SheetHeader className="border-b px-6 py-4">
            <SheetTitle>
              {editing ? "Edit Store" : "Tambah Store"}
            </SheetTitle>
            <SheetDescription>
              Lengkapi informasi cabang untuk layanan ambil di toko dan suplai
              etalase.
            </SheetDescription>
          </SheetHeader>

          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
            <ScrollArea className="min-h-0 flex-1">
              <div className="px-6 py-5">
                <FieldGroup>
                  <Field>
                    <FieldLabel>Nama Store</FieldLabel>
                    <Input
                      value={form.name}
                      onChange={(event) =>
                        setForm({ ...form, name: event.target.value })
                      }
                      required
                    />
                  </Field>

                  <Field>
                    <FieldLabel>Alamat</FieldLabel>
                    <Textarea
                      className="min-h-24"
                      value={form.address}
                      onChange={(event) =>
                        setForm({ ...form, address: event.target.value })
                      }
                      required
                    />
                  </Field>

                  <Field>
                    <FieldLabel>Google Maps URL</FieldLabel>
                    <Input
                      type="url"
                      value={form.google_maps_url}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          google_maps_url: event.target.value,
                        })
                      }
                      required
                    />
                  </Field>

                  <Field>
                    <FieldLabel>Jam Operasional</FieldLabel>
                    <Input
                      placeholder="Senin-Minggu, 09:00-21:00"
                      value={form.opening_hours}
                      onChange={(event) =>
                        setForm({ ...form, opening_hours: event.target.value })
                      }
                    />
                  </Field>

                  <Field orientation="horizontal">
                    <Checkbox
                      id="store-active"
                      checked={form.is_active}
                      onCheckedChange={(checked) =>
                        setForm({ ...form, is_active: Boolean(checked) })
                      }
                    />
                    <FieldLabel htmlFor="store-active">Store aktif</FieldLabel>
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
              <Button type="submit" disabled={saving}>
                {saving ? "Menyimpan..." : "Simpan Store"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Dialog Hapus Store */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Store?</DialogTitle>
            <DialogDescription>
              Cabang <strong>{deleteTarget?.name}</strong> akan dihapus
              permanen.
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
              onClick={() => void handleDelete()}
            >
              {deleting ? "Menghapus..." : "Ya, Hapus"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  )
}
