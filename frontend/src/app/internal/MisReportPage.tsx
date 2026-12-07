/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useMemo, useState } from "react"
import {
  DownloadIcon,
  FileSpreadsheetIcon,
  RefreshCwIcon,
  SearchIcon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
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
  exportMisReport,
  getMisReport,
  type MisReport,
} from "../../../lib/api"
import {
  formatColumnLabel,
  formatEnumValue,
  formatStatusLabel,
  getStatusBadgeClass,
  isHiddenIdColumn,
} from "../../../lib/formatters"
import { useAuth } from "../../auth/AuthContext"

type ReportType = "sales" | "profitability" | "inventory"

const REPORT_TITLES: Record<ReportType, string> = {
  sales: "Sales Report",
  profitability: "Profitability Report",
  inventory: "Inventory Report",
}

const CHANNEL_LABELS: Record<string, string> = {
  all: "Semua Channel",
  pos: "POS Kasir",
  marketplace: "Marketplace",
  inplace: "Di Toko",
}

const STOCK_STATUS_LABELS: Record<string, string> = {
  all: "Semua Status Stok",
  in_stock: "Tersedia",
  low_stock: "Stok Rendah",
  out_of_stock: "Habis",
}

function localIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

function getPresetDates(preset: "7d" | "30d" | "month"): {
  from: string
  to: string
} {
  const now = new Date()
  const to = localIsoDate(now)
  if (preset === "7d") {
    const start = new Date(now)
    start.setDate(start.getDate() - 6)
    return { from: localIsoDate(start), to }
  }
  if (preset === "month") {
    const start = new Date(now.getFullYear(), now.getMonth(), 1)
    return { from: localIsoDate(start), to }
  }
  const start = new Date(now)
  start.setDate(start.getDate() - 29)
  return { from: localIsoDate(start), to }
}

const money = (value: number) =>
  `Rp ${Math.round(value).toLocaleString("id-ID")}`

function isMoneyColumn(key: string): boolean {
  const k = key.toLowerCase()
  return (
    k.includes("revenue") ||
    k.includes("profit") ||
    k.includes("harga") ||
    k.includes("value") ||
    k === "hpp"
  )
}

function isNumericColumn(key: string): boolean {
  const k = key.toLowerCase()
  return (
    isMoneyColumn(k) ||
    k.includes("margin") ||
    k.includes("qty") ||
    k.includes("stok") ||
    k.includes("reorder") ||
    k === "transactions" ||
    k === "items" ||
    k === "canceled"
  )
}

function formatDateCell(value: string): string {
  const parsed = new Date(value.length === 10 ? `${value}T00:00:00` : value)
  if (Number.isNaN(parsed.getTime())) return value
  if (value.length === 10) {
    return parsed.toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })
  }
  return parsed.toLocaleString("id-ID")
}

function renderCell(
  key: string,
  value: string | number | null
): React.ReactNode {
  if (value === null || value === undefined || value === "") return "-"
  if (key === "stock_status") {
    const s = String(value)
    return (
      <Badge variant="outline" className={getStatusBadgeClass(s)}>
        {formatStatusLabel(s)}
      </Badge>
    )
  }
  if (key === "channel") {
    const c = String(value).toLowerCase()
    return (
      <Badge variant="secondary">
        {CHANNEL_LABELS[c] ?? formatEnumValue(c)}
      </Badge>
    )
  }
  if (
    typeof value === "string" &&
    (key === "date" || key.endsWith("_at"))
  ) {
    return formatDateCell(value)
  }
  if (typeof value === "number") {
    if (isMoneyColumn(key)) return money(value)
    if (key.toLowerCase().includes("margin")) return `${value.toFixed(1)}%`
    return value.toLocaleString("id-ID")
  }
  return formatEnumValue(value)
}

export default function MisReportPage({ report }: { report: ReportType }) {
  const { session, can } = useAuth()
  const initialDates = getPresetDates("30d")

  const [preset, setPreset] = useState<"7d" | "30d" | "month" | "custom">("30d")
  const [dateFrom, setDateFrom] = useState(initialDates.from)
  const [dateTo, setDateTo] = useState(initialDates.to)
  const [channel, setChannel] = useState("all")
  const [stockStatus, setStockStatus] = useState("all")
  const [category, setCategory] = useState("all")
  const [search, setSearch] = useState("")

  const [data, setData] = useState<MisReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)

  const load = useCallback(async () => {
    if (!session) return
    setLoading(true)
    try {
      setData(
        await getMisReport(session.access_token, report, {
          date_from: dateFrom,
          date_to: dateTo,
          channel: report === "sales" && channel !== "all" ? channel : undefined,
          stock_status: report === "inventory" ? stockStatus : undefined,
          category:
            (report === "inventory" || report === "profitability") &&
            category !== "all"
              ? category
              : undefined,
        })
      )
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Laporan gagal dimuat."
      )
    } finally {
      setLoading(false)
    }
  }, [session, report, dateFrom, dateTo, channel, stockStatus, category])

  useEffect(() => {
    void load()
  }, [load])

  function applyPreset(next: "7d" | "30d" | "month") {
    const dates = getPresetDates(next)
    setPreset(next)
    setDateFrom(dates.from)
    setDateTo(dates.to)
  }

  async function download() {
    if (!session) return
    setExporting(true)
    try {
      const blob = await exportMisReport(session.access_token, report, {
        date_from: dateFrom,
        date_to: dateTo,
        channel: report === "sales" && channel !== "all" ? channel : undefined,
        stock_status: report === "inventory" ? stockStatus : undefined,
        category:
          (report === "inventory" || report === "profitability") &&
          category !== "all"
            ? category
            : undefined,
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = `${report}-report-${dateFrom}-${dateTo}.csv`
      link.click()
      URL.revokeObjectURL(url)
      toast.success("Laporan CSV berhasil diunduh.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Export gagal.")
    } finally {
      setExporting(false)
    }
  }

  const columns = useMemo(
    () =>
      data?.items[0]
        ? Object.keys(data.items[0]).filter((col) => !isHiddenIdColumn(col))
        : [],
    [data]
  )

  const filteredItems = useMemo(() => {
    const rows = data?.items ?? []
    const keyword = search.trim().toLowerCase()
    if (!keyword) return rows
    return rows.filter((row) =>
      columns.some((col) =>
        String(row[col] ?? "")
          .toLowerCase()
          .includes(keyword)
      )
    )
  }, [data, columns, search])

  return (
    <main className="grid gap-6 p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {REPORT_TITLES[report]}
          </h1>
          <p className="text-sm text-muted-foreground">
            Periode {formatDateCell(dateFrom)} s.d. {formatDateCell(dateTo)}.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <ToggleGroup
            value={preset === "custom" ? [] : [preset]}
            onValueChange={(values) => {
              const next = values[0] as "7d" | "30d" | "month" | undefined
              if (next) applyPreset(next)
            }}
            variant="outline"
          >
            <ToggleGroupItem value="7d">7 Hari</ToggleGroupItem>
            <ToggleGroupItem value="30d">30 Hari</ToggleGroupItem>
            <ToggleGroupItem value="month">Bulan Ini</ToggleGroupItem>
          </ToggleGroup>

          <div>
            <label className="mb-1 block text-xs text-muted-foreground">
              Mulai
            </label>
            <Input
              type="date"
              value={dateFrom}
              onChange={(event) => {
                setPreset("custom")
                setDateFrom(event.target.value)
              }}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">
              Sampai
            </label>
            <Input
              type="date"
              value={dateTo}
              onChange={(event) => {
                setPreset("custom")
                setDateTo(event.target.value)
              }}
            />
          </div>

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
          {can("mis.report.export") && (
            <Button
              variant="outline"
              onClick={() => void download()}
              disabled={exporting}
            >
              <DownloadIcon data-icon="inline-start" />
              {exporting ? "Mengekspor..." : "Export CSV"}
            </Button>
          )}
        </div>
      </div>

      {/* Summary KPI Cards */}
      {data && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {Object.entries(data.summary).map(([key, value]) => (
            <Card key={key}>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">
                  {formatColumnLabel(key)}
                </p>
                <p className="mt-1.5 text-lg font-semibold tabular-nums">
                  {typeof value === "number" && isMoneyColumn(key)
                    ? money(value)
                    : typeof value === "number" &&
                      key.toLowerCase().includes("margin")
                    ? `${value.toFixed(1)}%`
                    : typeof value === "number"
                    ? value.toLocaleString("id-ID")
                    : formatEnumValue(value)}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Report Table Card */}
      <Card>
        <CardHeader className="gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CardTitle>Rincian Data</CardTitle>
              <Badge variant="secondary" className="tabular-nums">
                {filteredItems.length}
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <InputGroup className="w-full sm:w-64">
                <InputGroupAddon>
                  <SearchIcon className="size-4 text-muted-foreground" />
                </InputGroupAddon>
                <InputGroupInput
                  placeholder="Cari di tabel..."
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

              {report === "sales" && (
                <Select
                  value={channel}
                  onValueChange={(value) => setChannel(value ?? "all")}
                >
                  <SelectTrigger className="w-40">
                    <SelectValue>
                      {CHANNEL_LABELS[channel] ?? "Semua Channel"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="all">Semua Channel</SelectItem>
                      <SelectItem value="pos">POS Kasir</SelectItem>
                      <SelectItem value="marketplace">Marketplace</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              )}

              {(report === "inventory" || report === "profitability") &&
                (data?.categories?.length ?? 0) > 0 && (
                  <Select
                    value={category}
                    onValueChange={(value) => setCategory(value ?? "all")}
                  >
                    <SelectTrigger className="w-44">
                      <SelectValue>
                        {category === "all" ? "Semua Kategori" : category}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="all">Semua Kategori</SelectItem>
                        {data?.categories?.map((cat) => (
                          <SelectItem key={cat} value={cat}>
                            {cat}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                )}

              {report === "inventory" && (
                <Select
                  value={stockStatus}
                  onValueChange={(value) => setStockStatus(value ?? "all")}
                >
                  <SelectTrigger className="w-44">
                    <SelectValue>
                      {STOCK_STATUS_LABELS[stockStatus] ??
                        "Semua Status Stok"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="all">Semua Status Stok</SelectItem>
                      <SelectItem value="in_stock">Tersedia</SelectItem>
                      <SelectItem value="low_stock">Stok Rendah</SelectItem>
                      <SelectItem value="out_of_stock">Habis</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {loading && !data ? (
            <div className="grid gap-3">
              {Array.from({ length: 6 }).map((_, index) => (
                <Skeleton key={index} className="h-11 w-full rounded-lg" />
              ))}
            </div>
          ) : filteredItems.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <FileSpreadsheetIcon />
                </EmptyMedia>
                <EmptyTitle>Tidak ada data laporan</EmptyTitle>
                <EmptyDescription>
                  Coba ubah rentang tanggal atau filter untuk melihat rincian
                  data.
                </EmptyDescription>
              </EmptyHeader>
              {(search ||
                channel !== "all" ||
                stockStatus !== "all" ||
                category !== "all") && (
                <EmptyContent>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearch("")
                      setChannel("all")
                      setStockStatus("all")
                      setCategory("all")
                    }}
                  >
                    Reset Filter
                  </Button>
                </EmptyContent>
              )}
            </Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  {columns.map((column) => (
                    <TableHead
                      key={column}
                      className={cn(
                        "whitespace-nowrap",
                        isNumericColumn(column) && "text-right"
                      )}
                    >
                      {formatColumnLabel(column)}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredItems.map((row, index) => (
                  <TableRow key={index}>
                    {columns.map((column) => (
                      <TableCell
                        key={column}
                        className={cn(
                          "whitespace-nowrap tabular-nums",
                          isNumericColumn(column) && "text-right"
                        )}
                      >
                        {renderCell(column, row[column])}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </main>
  )
}
