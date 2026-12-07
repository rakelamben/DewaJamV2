"""Code-first single source of truth for RBAC capabilities across all modules."""

ALLOWED_INTERNAL_ROLES = {
    "admin",
    "executive",
    "manager",
    "staf_operasional",
    "staf_gudang",
}

# Canonical capability catalog grouped by module (code-first).
CAPABILITY_CATALOG: list[tuple[str, str, str, str]] = [
    # Core
    ("core.access", "Akses Internal", "Akses dasar ke portal internal", "core"),
    ("core.personnel.view", "Lihat Direktori Personel", "Melihat daftar personel internal", "core"),
    # TPS
    ("tps.pos.access", "Akses POS", "Mengakses layar Point of Sale", "tps"),
    ("tps.pos.view", "Lihat Transaksi POS", "Melihat daftar dan detail transaksi POS", "tps"),
    ("tps.pos.create", "Buat & Batal Transaksi POS", "Membuat dan membatalkan transaksi POS", "tps"),
    ("tps.warehouse.view", "Lihat Stok Gudang", "Melihat stok produk dan riwayat mutasi gudang", "tps"),
    ("tps.warehouse.create", "Catat Mutasi Gudang", "Mencatat mutasi stok langsung di gudang", "tps"),
    ("tps.products.view", "Lihat Master Produk", "Melihat daftar master produk", "tps"),
    ("tps.products.manage", "Kelola Master Produk", "Membuat, mengubah, dan menghapus master produk", "tps"),
    ("tps.stores.view", "Lihat Master Store", "Melihat daftar master toko/cabang", "tps"),
    ("tps.stores.manage", "Kelola Master Store", "Membuat, mengubah, dan menghapus master toko", "tps"),
    ("tps.suppliers.view", "Lihat Master Supplier", "Melihat daftar supplier", "tps"),
    ("tps.suppliers.manage", "Kelola Master Supplier", "Menambah dan mengelola master supplier", "tps"),
    # OAS
    ("oas.notifications.view", "Lihat Notifikasi", "Melihat notifikasi internal", "oas"),
    ("oas.notifications.manage", "Kelola Notifikasi", "Menandai notifikasi sudah dibaca", "oas"),
    ("oas.activity_logs.view", "Lihat Activity Log", "Melihat jejak audit aktivitas sistem", "oas"),
    ("oas.messages.view", "Lihat Pesan Internal", "Melihat kotak masuk pesan internal", "oas"),
    ("oas.messages.send", "Kirim Pesan Internal", "Mengirim pesan ke personel atau role lain", "oas"),
    ("oas.documents.view", "Lihat & Unduh Dokumen", "Melihat dan mengunduh dokumen internal", "oas"),
    ("oas.documents.manage", "Unggah & Kelola Dokumen", "Mengunggah dan membuat dokumen internal", "oas"),
    ("oas.workflows.view", "Lihat Workflow", "Melihat pengajuan workflow", "oas"),
    ("oas.workflows.create", "Ajukan Workflow", "Membuat pengajuan workflow baru", "oas"),
    ("oas.workflows.approve", "Approve / Reject Workflow", "Menyetujui atau menolak pengajuan workflow", "oas"),
    ("oas.correspondence.view", "Lihat Persuratan", "Melihat surat masuk/keluar dan disposisi", "oas"),
    ("oas.correspondence.create", "Catat Persuratan", "Mencatat surat masuk atau keluar", "oas"),
    ("oas.correspondence.manage", "Kelola & Disposisi Surat", "Mengubah, mengarsipkan, dan membuat disposisi surat", "oas"),
    ("oas.correspondence.disposition", "Tindak Lanjut Disposisi", "Memperbarui status disposisi surat", "oas"),
    # KMS
    ("kms.view", "Lihat Knowledge Base", "Membaca, mencari, dan mengunduh lampiran knowledge", "kms"),
    ("kms.bookmark", "Bookmark Knowledge", "Menyimpan bookmark konten knowledge pribadi", "kms"),
    ("kms.manage", "Kelola Knowledge Base", "Membuat, mengubah, menerbitkan, mengarsipkan, versioning & lampiran", "kms"),
    # MIS
    ("mis.dashboard.view", "Lihat Dashboard MIS", "Melihat dashboard ringkasan MIS", "mis"),
    ("mis.sales.view", "Lihat Sales Report", "Melihat laporan penjualan MIS", "mis"),
    ("mis.profitability.view", "Lihat Profitability Report", "Melihat laporan profitabilitas & HPP", "mis"),
    ("mis.inventory.view", "Lihat Inventory Report", "Melihat laporan kesehatan inventaris", "mis"),
    ("mis.report.export", "Export Laporan MIS", "Mengekspor laporan MIS ke CSV", "mis"),
    ("mis.kpi.view", "Lihat KPI MIS", "Melihat definisi, target, dan performa KPI MIS", "mis"),
    ("mis.kpi.manage", "Kelola Target KPI MIS", "Membuat dan mengubah target KPI MIS", "mis"),
    # DSS
    ("dss.view", "Lihat DSS", "Melihat skenario, bobot, dan hasil DSS", "dss"),
    ("dss.run", "Jalankan Analisis DSS", "Menjalankan simulasi & ranking TOPSIS DSS", "dss"),
    ("dss.weights.manage", "Kelola Bobot AHP DSS", "Mengatur matriks pairwise AHP dan aktivasi bobot", "dss"),
    ("dss.decide", "Putuskan Rekomendasi DSS", "Menerima atau menolak hasil rekomendasi DSS", "dss"),
    # ES
    ("es.view", "Lihat Sistem Pakar", "Melihat domain, riwayat, dan penjelasan Sistem Pakar", "es"),
    ("es.consult", "Jalankan Konsultasi ES", "Menjalankan inferensi konsultasi Sistem Pakar", "es"),
    ("es.rules.manage", "Kelola Rule Base ES", "Membuat dan mengubah aturan pakar dan CF", "es"),
    ("es.decide", "Putuskan Rekomendasi ES", "Menerima atau menolak rekomendasi hasil ES", "es"),
    # EIS
    ("eis.view", "Lihat EIS", "Melihat overview, scorecard, analytics, exceptions, planning, decisions", "eis"),
    ("eis.etl.run", "Jalankan ETL EIS", "Menjalankan sinkronisasi data mart EIS", "eis"),
    ("eis.kpi.manage", "Kelola Target KPI EIS", "Mengelola target KPI Balanced Scorecard", "eis"),
    ("eis.exception.manage", "Kelola Exception EIS", "Memindai dan memperbarui status exception EIS", "eis"),
    ("eis.decision.manage", "Kelola Decision & Briefing EIS", "Mencatat decision log dan executive briefing", "eis"),
    ("eis.scenario.manage", "Kelola Forecast & What-If EIS", "Menjalankan forecasting dan simulasi what-if", "eis"),
]

_ALL_CAPABILITIES = {code for code, *_ in CAPABILITY_CATALOG}

_EIS_MANAGE_CAPABILITIES = {
    "eis.etl.run",
    "eis.kpi.manage",
    "eis.exception.manage",
    "eis.decision.manage",
    "eis.scenario.manage",
}

_COMMON_STAFF_CAPABILITIES = {
    "core.access",
    "core.personnel.view",
    "oas.notifications.view",
    "oas.notifications.manage",
    "oas.messages.view",
    "oas.messages.send",
    "oas.documents.view",
    "oas.documents.manage",
    "oas.workflows.view",
    "oas.workflows.create",
    "oas.correspondence.view",
    "oas.correspondence.disposition",
    "kms.view",
    "kms.bookmark",
    "es.view",
    "es.consult",
    "es.decide",
}

# Operational Back-Office: Warehouse, ES Warehouse, Daily OAS (read + disposition), KMS
# Strict Separation of Duties: NO MIS/DSS, NO oas.workflows.approve / NO oas.correspondence.create|manage
_STAF_GUDANG_CAPABILITIES = _COMMON_STAFF_CAPABILITIES | {
    "tps.warehouse.view",
    "tps.warehouse.create",
    "tps.products.view",
    "tps.suppliers.view",
}

# Operational Front-Office: POS & Daily Shift Sales, ES Cross-Sell, Daily OAS (read + disposition), KMS
_STAF_OPERASIONAL_CAPABILITIES = _COMMON_STAFF_CAPABILITIES | {
    "tps.pos.access",
    "tps.pos.view",
    "tps.pos.create",
    "tps.products.view",
    "tps.stores.view",
}

# Tactical Level (Middle Management): Full MIS, DSS, ES, KMS, OAS, TPS Master; View-Only EIS
_MANAGER_CAPABILITIES = _ALL_CAPABILITIES - _EIS_MANAGE_CAPABILITIES

# Strategic Level (Top Management / Owner): Full EIS + Read/Export MIS + Decide DSS + Consult ES + Audit
_EXECUTIVE_CAPABILITIES = {
    "core.access",
    "core.personnel.view",
    "tps.products.view",
    "tps.stores.view",
    "tps.suppliers.view",
    "oas.notifications.view",
    "oas.notifications.manage",
    "oas.activity_logs.view",
    "oas.messages.view",
    "oas.messages.send",
    "oas.documents.view",
    "oas.documents.manage",
    "oas.workflows.view",
    "oas.correspondence.view",
    "oas.correspondence.create",
    "oas.correspondence.manage",
    "oas.correspondence.disposition",
    "kms.view",
    "kms.bookmark",
    "mis.dashboard.view",
    "mis.sales.view",
    "mis.profitability.view",
    "mis.inventory.view",
    "mis.report.export",
    "mis.kpi.view",
    "dss.view",
    "dss.decide",
    "es.view",
    "es.consult",
    "es.decide",
    "eis.view",
    "eis.etl.run",
    "eis.kpi.manage",
    "eis.exception.manage",
    "eis.decision.manage",
    "eis.scenario.manage",
}

ROLE_CAPABILITIES: dict[str, set[str]] = {
    "admin": {"*"},
    "executive": _EXECUTIVE_CAPABILITIES,
    "manager": _MANAGER_CAPABILITIES,
    "staf_operasional": _STAF_OPERASIONAL_CAPABILITIES,
    "staf_gudang": _STAF_GUDANG_CAPABILITIES,
}


def get_role_capabilities(role: str) -> list[str]:
    caps = ROLE_CAPABILITIES.get(role, set())
    if "*" in caps:
        return ["*"]
    return sorted(caps)
