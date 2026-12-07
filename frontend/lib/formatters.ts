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
  diterima: "Diterima",
  didisposisikan: "Didisposisikan",
  diproses: "Diproses",
  dikirim: "Dikirim",
  active: "Aktif",
  inactive: "Nonaktif",
  success: "Berhasil",
  paid: "Lunas",
  unpaid: "Belum Lunas",
  in_stock: "Tersedia",
  low_stock: "Stok Rendah",
  out_of_stock: "Habis",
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
  exceptions: "Exception EIS",
  "tps_toko_jam.products": "Produk",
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

export function formatMovementTypeLabel(type?: string | null): string {
  if (!type) return "-"
  const key = type.trim().toLowerCase()
  return MOVEMENT_TYPE_LABELS[key] ?? formatTitleCase(key)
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
