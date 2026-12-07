const ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  executive: "Executive",
  manager: "Manager",
  staf_operasional: "Staf Operasional",
  staf_gudang: "Staf Gudang",
  staff: "Staf",
}

const STATUS_LABELS: Record<string, string> = {
  open: "Terbuka",
  pending: "Menunggu",
  in_progress: "Sedang Diproses",
  sedang_diproses: "Sedang Diproses",
  belum: "Belum Diproses",
  acknowledged: "Ditinjau",
  approved: "Disetujui",
  executed: "Selesai",
  fulfilled: "Dikirim ke Cabang",
  completed: "Selesai",
  selesai: "Selesai",
  resolved: "Terselesaikan",
  rejected: "Ditolak",
  failed: "Gagal",
  canceled: "Dibatalkan",
  cancelled: "Dibatalkan",
  dibatalkan: "Dibatalkan",
  dismissed: "Diabaikan",
  draft: "Draf",
  published: "Dipublikasikan",
  archived: "Diarsipkan",
  diarsipkan: "Diarsipkan",
  dicatat: "Dicatat",
  dipesan: "Dipesan",
  diterima_sebagian: "Diterima Sebagian",
  diterima: "Diterima",
  didisposisikan: "Didisposisikan",
  diproses: "Diproses",
  dikirim: "Dikirim",
  ready: "Siap Dikirim / Diambil",
  shipped: "Dikirim",
  delivered: "Terkirim",
  picked_up: "Sudah Diambil",
  active: "Aktif",
  inactive: "Nonaktif",
  success: "Berhasil",
  paid: "Lunas",
  unpaid: "Belum Lunas",
  in_stock: "Tersedia",
  low_stock: "Stok Rendah",
  out_of_stock: "Habis",
  normal: "Normal",
  low: "Stok Rendah",
  out: "Habis",
  green: "Tercapai",
  yellow: "Peringatan",
  red: "Kritis",
  unknown: "Belum Ada Target",
  calculated: "Tersimulasi",
  achieved: "Tercapai",
  no_target: "Belum Ada Target",
  terjadwal: "Terjadwal",
  hadir: "Hadir",
  izin: "Izin",
  alpha: "Alpha",
  sufficient: "Aman",
  warning: "Peringatan",
  critical: "Kritis",
}

const SEVERITY_LABELS: Record<string, string> = {
  info: "Info",
  success: "Berhasil",
  warning: "Peringatan",
  critical: "Kritis",
}

const PRIORITY_LABELS: Record<string, string> = {
  low: "Rendah",
  normal: "Normal",
  high: "Tinggi",
  urgent: "Segera",
  critical: "Kritis",
}

const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  laporan_stok: "Laporan Stok",
  memo_internal: "Memo Internal",
  sop: "SOP",
  berita_acara: "Berita Acara",
  bukti_mutasi: "Bukti Mutasi",
  lainnya: "Lainnya",
}

const KNOWLEDGE_TYPE_LABELS: Record<string, string> = {
  policy: "Policy / SOP",
  faq: "FAQ",
  article: "Artikel",
  video: "Video",
  case_study: "Studi Kasus",
}

const VERSION_CHANGE_LABELS: Record<string, string> = {
  create: "Dibuat",
  update: "Diperbarui",
  publish: "Dipublikasikan",
  archive: "Diarsipkan",
  restore: "Dipulihkan",
  version_restore: "Pemulihan Versi",
}

const MOVEMENT_TYPE_LABELS: Record<string, string> = {
  purchase_in: "Pembelian Masuk",
  sale_out: "Penjualan Keluar",
  stock_in: "Stok Masuk",
  adjustment: "Penyesuaian Stok",
  damaged: "Barang Rusak",
  return_in: "Retur Masuk",
  return_out: "Retur Keluar",
}

const MODULE_LABELS: Record<string, string> = {
  pos: "POS Kasir",
  warehouse: "Gudang",
  workflow: "Workflow Approval",
  correspondence: "Persuratan",
  documents: "Dokumen Internal",
  messages: "Pesan Internal",
  notifications: "Notifikasi",
  kms: "Knowledge Base",
  mis: "MIS",
  dss: "DSS",
  es: "Sistem Pakar",
  eis: "EIS",
  auth: "Autentikasi",
}

const ACTION_LABELS: Record<string, string> = {
  create: "Buat Baru",
  update: "Perbarui",
  delete: "Hapus",
  cancel: "Batalkan",
  approve: "Setujui",
  reject: "Tolak",
  execute: "Eksekusi",
  archive: "Arsipkan",
  status_change: "Ubah Status",
  login: "Masuk",
  export: "Ekspor",
}

const TABLE_SOURCE_LABELS: Record<string, string> = {
  "toko_jam.workflow_requests": "Workflow Approval",
  "oas_toko_jam.workflow_requests": "Workflow Approval",
  workflow_requests: "Workflow Approval",
  "eis_toko_jam.exceptions": "Exception EIS",
  "eis_toko_jam.sales_daily_facts": "Fakta Penjualan",
  exceptions: "Exception EIS",
  "tps_toko_jam.products": "Produk",
  "tps_toko_jam.supplier_purchases": "PO Supplier",
  "toko_jam.supplier_purchases": "PO Supplier",
  products: "Produk",
  "tps_toko_jam.transactions": "Transaksi",
  transactions: "Transaksi",
  "oas_toko_jam.correspondence": "Persuratan",
  correspondence: "Persuratan",
  "oas_toko_jam.correspondence_dispositions": "Disposisi Surat",
  correspondence_dispositions: "Disposisi Surat",
  "tps_toko_jam.suppliers": "Supplier",
  suppliers: "Supplier",
}

const COLUMN_LABELS: Record<string, string> = {
  nama_barang: "Nama Produk",
  kategori: "Kategori",
  brand: "Brand",
  stok: "Stok",
  stock_threshold: "Batas Stok",
  stock_status: "Status Stok",
  harga: "Harga Jual",
  harga_beli: "Harga Beli (HPP)",
  hpp: "HPP",
  total_hpp: "Total HPP",
  gross_profit: "Laba Kotor",
  inventory_cost_value: "Nilai Persediaan (HPP)",
  inventory_retail_value: "Potensi Nilai Jual",
  qty: "Jumlah",
  qty_sold: "Terjual",
  revenue: "Pendapatan",
  total_revenue: "Total Pendapatan",
  profit: "Laba Kotor",
  total_profit: "Total Laba",
  margin: "Margin (%)",
  transactions: "Transaksi",
  total_transactions: "Total Transaksi",
  items: "Item Terjual",
  total_items: "Total Item",
  average_transaction: "Rata-rata Transaksi",
  unique_customers: "Pelanggan Unik",
  inventory_value: "Nilai Persediaan",
  total_stock: "Total Stok",
  low_stock_count: "Stok Rendah",
  out_of_stock_count: "Stok Habis",
  date: "Tanggal",
  channel: "Channel",
  payment_method: "Metode Bayar",
  status: "Status",
  recommended_qty: "Saran Jumlah",
  recommended_action: "Saran Tindakan",
  estimated_cost: "Estimasi Biaya",
  estimated_revenue: "Estimasi Pendapatan",
  priority: "Prioritas",
  reason: "Alasan",
  discount_pct: "Diskon (%)",
  target_margin: "Target Margin",
  note: "Catatan",
  catatan: "Catatan",
}

const FORECAST_METHOD_LABELS: Record<string, string> = {
  moving_average: "Moving Average",
  exponential_smoothing: "Exponential Smoothing",
}

const PERSPECTIVE_LABELS: Record<string, string> = {
  keuangan: "Keuangan",
  pelanggan: "Pelanggan",
  proses_internal: "Proses Internal",
  pembelajaran_pertumbuhan: "Pembelajaran & Pertumbuhan",
}

export function formatTitleCase(value?: string | null): string {
  if (!value) return "-"
  return value
    .trim()
    .replace(/[._]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ")
}

export function formatRoleLabel(role?: string | null): string {
  if (!role) return "Personel"
  const key = role.trim().toLowerCase()
  return ROLE_LABELS[key] ?? formatTitleCase(key)
}

const ROLE_TONE_CLASSES: Record<string, { badge: string; avatar: string; order: number }> = {
  executive: {
    badge: "border-amber-500/35 bg-amber-500/15 text-amber-800 dark:text-amber-300",
    avatar: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
    order: 1,
  },
  manager: {
    badge: "border-violet-500/35 bg-violet-500/15 text-violet-800 dark:text-violet-300",
    avatar: "bg-violet-500/15 text-violet-800 dark:text-violet-300",
    order: 2,
  },
  admin: {
    badge: "border-rose-500/35 bg-rose-500/15 text-rose-800 dark:text-rose-300",
    avatar: "bg-rose-500/15 text-rose-800 dark:text-rose-300",
    order: 3,
  },
  staf_operasional: {
    badge: "border-sky-500/35 bg-sky-500/15 text-sky-800 dark:text-sky-300",
    avatar: "bg-sky-500/15 text-sky-800 dark:text-sky-300",
    order: 4,
  },
  staf_gudang: {
    badge: "border-emerald-500/35 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
    avatar: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
    order: 5,
  },
}

export function getRoleTone(role?: string | null) {
  const key = (role ?? "").trim().toLowerCase()
  return (
    ROLE_TONE_CLASSES[key] ?? {
      badge: "border-border bg-muted text-muted-foreground",
      avatar: "bg-muted text-muted-foreground",
      order: 99,
    }
  )
}

const TONE_GREEN =
  "border-emerald-500/35 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
const TONE_BLUE =
  "border-sky-500/35 bg-sky-500/15 text-sky-800 dark:text-sky-300"
const TONE_VIOLET =
  "border-violet-500/35 bg-violet-500/15 text-violet-800 dark:text-violet-300"
const TONE_AMBER =
  "border-amber-500/35 bg-amber-500/15 text-amber-800 dark:text-amber-300"
const TONE_RED =
  "border-rose-500/35 bg-rose-500/15 text-rose-800 dark:text-rose-300"
const TONE_MUTED = "border-border bg-muted text-muted-foreground"

export function getStatusBadgeClass(status?: string | null): string {
  const key = (status ?? "").trim().toLowerCase()
  if (
    [
      "approved",
      "executed",
      "fulfilled",
      "completed",
      "selesai",
      "resolved",
      "active",
      "success",
      "published",
      "paid",
      "in_stock",
      "normal",
      "sufficient",
      "achieved",
      "green",
      "hadir",
    ].includes(key)
  ) {
    return TONE_GREEN
  }
  if (
    [
      "in_progress",
      "sedang_diproses",
      "diproses",
      "didisposisikan",
      "dicatat",
      "diterima",
      "dikirim",
      "acknowledged",
      "calculated",
      "terjadwal",
    ].includes(key)
  ) {
    return TONE_BLUE
  }
  if (
    ["pending", "belum", "open", "draft", "warning", "yellow", "low_stock", "low", "izin"].includes(key)
  ) {
    return TONE_AMBER
  }
  if (
    [
      "rejected",
      "failed",
      "canceled",
      "cancelled",
      "dibatalkan",
      "critical",
      "red",
      "out_of_stock",
      "out",
      "inactive",
      "alpha",
    ].includes(key)
  ) {
    return TONE_RED
  }
  return TONE_MUTED
}

export function getDocumentTypeBadgeClass(type?: string | null): string {
  switch ((type ?? "").trim().toLowerCase()) {
    case "laporan_stok":
      return TONE_GREEN
    case "memo_internal":
      return TONE_BLUE
    case "sop":
      return TONE_VIOLET
    case "berita_acara":
      return TONE_AMBER
    case "bukti_mutasi":
      return TONE_RED
    default:
      return TONE_MUTED
  }
}

export function getSeverityBadgeClass(severity?: string | null): string {
  switch ((severity ?? "").trim().toLowerCase()) {
    case "critical":
      return TONE_RED
    case "warning":
      return TONE_AMBER
    case "success":
      return TONE_GREEN
    default:
      return TONE_BLUE
  }
}

export function getPriorityBadgeClass(priority?: string | null): string {
  switch ((priority ?? "").trim().toLowerCase()) {
    case "urgent":
    case "critical":
      return TONE_RED
    case "high":
    case "segera":
    case "penting":
    case "rahasia":
      return TONE_AMBER
    case "normal":
      return TONE_BLUE
    default:
      return TONE_MUTED
  }
}

export function getPaymentMethodBadgeClass(method?: string | null): string {
  switch ((method ?? "").trim().toLowerCase()) {
    case "tunai":
      return TONE_GREEN
    case "qris":
      return TONE_VIOLET
    case "debit":
      return TONE_BLUE
    default:
      return TONE_MUTED
  }
}

export function getModuleBadgeClass(module?: string | null): string {
  switch ((module ?? "").trim().toLowerCase()) {
    case "pos":
      return TONE_BLUE
    case "warehouse":
      return TONE_GREEN
    case "workflow":
      return TONE_AMBER
    case "correspondence":
    case "documents":
      return TONE_VIOLET
    case "eis":
    case "dss":
    case "es":
      return TONE_RED
    default:
      return TONE_MUTED
  }
}

export function formatStatusLabel(status?: string | null): string {
  if (!status) return "-"
  const key = status.trim().toLowerCase()
  return STATUS_LABELS[key] ?? formatTitleCase(key)
}

export function formatSeverityLabel(severity?: string | null): string {
  if (!severity) return "Info"
  const key = severity.trim().toLowerCase()
  return SEVERITY_LABELS[key] ?? formatTitleCase(key)
}

export function formatPriorityLabel(priority?: string | null): string {
  if (!priority) return "Normal"
  const key = priority.trim().toLowerCase()
  return PRIORITY_LABELS[key] ?? formatTitleCase(key)
}

export function formatDocumentTypeLabel(type?: string | null): string {
  if (!type) return "Lainnya"
  const key = type.trim().toLowerCase()
  return DOCUMENT_TYPE_LABELS[key] ?? formatTitleCase(key)
}

export function formatKnowledgeTypeLabel(type?: string | null): string {
  if (!type) return "Knowledge"
  const key = type.trim().toLowerCase()
  return KNOWLEDGE_TYPE_LABELS[key] ?? formatTitleCase(key)
}

export function formatVersionChangeTypeLabel(type?: string | null): string {
  if (!type) return "Pembaruan"
  const key = type.trim().toLowerCase()
  return VERSION_CHANGE_LABELS[key] ?? formatTitleCase(key)
}

export function getKnowledgeTypeBadgeClass(type?: string | null): string {
  switch ((type ?? "").trim().toLowerCase()) {
    case "policy":
      return TONE_BLUE
    case "faq":
      return TONE_GREEN
    case "article":
      return TONE_VIOLET
    case "video":
      return TONE_RED
    case "case_study":
      return TONE_AMBER
    default:
      return TONE_MUTED
  }
}

export function formatMovementTypeLabel(type?: string | null): string {
  if (!type) return "-"
  const key = type.trim().toLowerCase()
  return MOVEMENT_TYPE_LABELS[key] ?? formatTitleCase(key)
}

export function getMovementTypeBadgeClass(type?: string | null): string {
  switch ((type ?? "").trim().toLowerCase()) {
    case "purchase_in":
    case "stock_in":
      return TONE_GREEN
    case "sale_out":
      return TONE_BLUE
    case "return_in":
      return TONE_VIOLET
    case "return_out":
    case "adjustment":
      return TONE_AMBER
    case "damaged":
      return TONE_RED
    default:
      return TONE_MUTED
  }
}

export function getPurchaseStatusBadgeClass(status?: string | null): string {
  switch ((status ?? "").trim().toLowerCase()) {
    case "diterima":
      return TONE_GREEN
    case "dipesan":
      return TONE_BLUE
    case "diterima_sebagian":
      return TONE_AMBER
    case "dibatalkan":
      return TONE_RED
    default:
      return TONE_MUTED
  }
}

export function getFulfillmentStatusBadgeClass(status?: string | null): string {
  switch ((status ?? "").trim().toLowerCase()) {
    case "delivered":
    case "picked_up":
      return TONE_GREEN
    case "shipped":
    case "ready":
      return TONE_BLUE
    case "pending":
      return TONE_AMBER
    default:
      return TONE_MUTED
  }
}

export function formatModuleLabel(module?: string | null): string {
  if (!module) return "-"
  const key = module.trim().toLowerCase()
  return MODULE_LABELS[key] ?? formatTitleCase(key)
}

export function formatActionLabel(action?: string | null): string {
  if (!action) return "-"
  const key = action.trim().toLowerCase()
  return ACTION_LABELS[key] ?? formatTitleCase(key)
}

export function formatTableSourceLabel(table?: string | null): string {
  if (!table) return "-"
  const key = table.trim().toLowerCase()
  return TABLE_SOURCE_LABELS[key] ?? formatTitleCase(key.split(".").pop())
}

export function formatColumnLabel(key: string): string {
  const normalized = key.trim().toLowerCase()
  return COLUMN_LABELS[normalized] ?? formatTitleCase(normalized)
}

export function isHiddenIdColumn(key: string): boolean {
  const normalized = key.trim().toLowerCase()
  return normalized === "id" || normalized.endsWith("_id")
}

export function formatForecastMethodLabel(method?: string | null): string {
  if (!method) return "-"
  const key = method.trim().toLowerCase()
  return FORECAST_METHOD_LABELS[key] ?? formatTitleCase(key)
}

export function formatPerspectiveLabel(perspektif?: string | null): string {
  if (!perspektif) return "-"
  const key = perspektif.trim().toLowerCase()
  return PERSPECTIVE_LABELS[key] ?? formatTitleCase(key)
}

export function getRfmSegmentBadgeClass(segment?: string | null): string {
  switch ((segment ?? "").trim().toLowerCase()) {
    case "champions":
      return TONE_GREEN
    case "loyal":
      return TONE_BLUE
    case "potential":
      return TONE_VIOLET
    case "at risk":
      return TONE_AMBER
    case "hibernating":
      return TONE_MUTED
    default:
      return TONE_MUTED
  }
}

export function formatEnumValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "-"
  if (typeof value === "string") {
    const lower = value.trim().toLowerCase()
    if (STATUS_LABELS[lower]) return STATUS_LABELS[lower]
    if (ROLE_LABELS[lower]) return ROLE_LABELS[lower]
    if (MOVEMENT_TYPE_LABELS[lower]) return MOVEMENT_TYPE_LABELS[lower]
    if (DOCUMENT_TYPE_LABELS[lower]) return DOCUMENT_TYPE_LABELS[lower]
  }
  return String(value)
}
