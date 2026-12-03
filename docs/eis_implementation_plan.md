# Rencana Implementasi EIS Toko Jam

Dokumen ini berisi analisis fitur EIS, rancangan schema baru `eis_toko_jam`, dan SQL yang dapat dijalankan secara manual melalui Supabase SQL Editor.

## 1. Analisis Kecocokan Fitur

Model data proyek sudah memiliki sumber data yang cukup untuk EIS:

- Penjualan: `toko_jam.transactions`, `toko_jam.transaction_items`
- Pelanggan: `toko_jam.customers`
- Produk, kategori, brand, dan stok: `toko_jam.products`
- HPP: `toko_jam.mis_product_costs`
- Ringkasan MIS: `toko_jam.mis_daily_sales_summary`, `toko_jam.mis_product_daily_summary`
- KPI: `toko_jam.mis_kpi_definitions`, `toko_jam.mis_kpi_targets`
- Supplier: `toko_jam.suppliers`, `toko_jam.supplier_purchases`, `toko_jam.supplier_purchase_items`
- Workflow: `toko_jam.workflow_requests`, `toko_jam.workflow_approvals`
- Kehadiran: `toko_jam.shifts`
- DSS dan rekomendasi: `toko_jam.iss_dss_results`
- Dokumen dan pengguna: `toko_jam.documents`, `toko_jam.personnel`

Schema EIS berfungsi sebagai lapisan data analitik dan pengambilan keputusan. Data operasional tetap berada di schema `toko_jam`, kemudian data agregatnya ditarik melalui proses ETL/refresh dan disimpan di `eis_toko_jam`.

Dengan desain ini, EIS tidak menyalin seluruh tabel operasional. EIS hanya menyimpan fakta dan snapshot yang dibutuhkan untuk analisis eksekutif. Dashboard EIS membaca tabel fakta di schema `eis_toko_jam`, bukan membaca langsung tabel operasional.

Alur data:

```text
toko_jam.transactions dan tabel operasional lainnya
             |
             v
        backend ETL service
             |
             v
eis_toko_jam.sales_daily_facts
eis_toko_jam.product_daily_facts
eis_toko_jam.inventory_snapshots
eis_toko_jam.supplier_performance_snapshots
             |
             v
Dashboard, KPI, exception, forecast, dan decision log EIS
```

## 2. Fitur yang Dipilih

### Tahap pertama

1. Executive Dashboard
2. Balanced Scorecard atau KPI strategis
3. Drill-down berdasarkan channel, kategori, brand, dan produk
4. Exception Reporting
5. Analisis tren dasar
6. Analisis produk dan profitabilitas
7. Analisis supplier dan rantai pasok
8. Executive Decision Log

### Tahap kedua

1. Forecasting moving average atau exponential smoothing
2. Analisis pelanggan RFM
3. What-if scenario
4. Executive briefing dan ekspor laporan

### Pertimbangan

- Gross profit dan margin tersedia dari tabel MIS.
- Nilai persediaan dapat dihitung dari `products.stok * mis_product_costs.harga_beli`.
- Repeat customer dapat dihitung dari histori transaksi.
- CLV sebaiknya ditambahkan setelah definisi bisnisnya disepakati.
- Fulfillment pada tahap awal dianalisis berdasarkan status transaksi karena belum ada tabel pengiriman khusus.
- Forecasting dan what-if scenario memerlukan proses perhitungan backend yang hasilnya disimpan di schema EIS.

## 3. Rencana Implementasi

### Tahap 1: Fondasi

- Membuat schema `eis_toko_jam`.
- Membuat tabel fakta dan snapshot EIS.
- Menambahkan proses ETL di backend untuk mengisi tabel fakta EIS.
- Membuat definisi KPI strategis dan target KPI.
- Menyimpan snapshot nilai KPI.
- Menyimpan aturan dan hasil exception.

### Tahap 2: Dashboard

- Membuat view dashboard eksekutif.
- Membuat view penjualan per channel.
- Membuat view profitabilitas produk.
- Membuat view produk dengan stok rendah.
- Membuat view performa supplier.

### Tahap 3: Analitik lanjutan

- Menyimpan hasil forecast.
- Menyimpan skenario what-if dan asumsi.
- Menyimpan executive briefing.
- Menyimpan decision log dan tindak lanjut.

## 4. Struktur Tabel EIS

| Tabel                              | Fungsi                                                  |
| ---------------------------------- | ------------------------------------------------------- |
| `sales_daily_facts`              | Agregat penjualan harian per channel hasil ETL dari MIS |
| `product_daily_facts`            | Agregat penjualan dan profit harian per produk          |
| `inventory_snapshots`            | Snapshot stok dan nilai persediaan per produk           |
| `supplier_performance_snapshots` | Snapshot kinerja supplier                               |
| `kpi_definitions`                | Definisi KPI strategis dan perspektifnya                |
| `kpi_targets`                    | Target KPI berdasarkan periode                          |
| `kpi_snapshots`                  | Nilai aktual KPI dan status warna                       |
| `exception_rules`                | Aturan deteksi penyimpangan                             |
| `exceptions`                     | Temuan exception yang perlu ditindaklanjuti             |
| `forecasts`                      | Hasil forecast berkala                                  |
| `what_if_scenarios`              | Skenario perubahan asumsi bisnis                        |
| `what_if_assumptions`            | Detail asumsi dalam skenario                            |
| `decision_logs`                  | Catatan keputusan eksekutif                             |
| `executive_briefings`            | Ringkasan eksekutif periodik                            |

## 5. SQL Supabase

Jalankan setelah schema `toko_jam` dan tabel MIS tersedia. SQL ini hanya membuat schema, tabel relasional, constraint, index, dan data master awal. Tidak ada function, trigger, view, atau proses bisnis yang dijalankan di Supabase.

```sql
begin;

create schema if not exists eis_toko_jam;

-- =========================================================
-- Tabel fakta dan snapshot EIS
-- =========================================================

create table if not exists eis_toko_jam.sales_daily_facts (
    fact_id uuid primary key default gen_random_uuid(),
    fact_date date not null,
    channel varchar(50) not null,
    transaction_count integer not null default 0,
    cancelled_transaction_count integer not null default 0,
    item_count integer not null default 0,
    gross_sales numeric not null default 0,
    shipping_revenue numeric not null default 0,
    total_revenue numeric not null default 0,
    total_cost numeric not null default 0,
    gross_profit numeric not null default 0,
    unique_customer_count integer not null default 0,
    new_customer_count integer not null default 0,
    source_generated_at timestamptz,
    etl_loaded_at timestamptz not null default now(),
    unique (fact_date, channel)
);

create index if not exists idx_eis_sales_daily_facts_date
    on eis_toko_jam.sales_daily_facts (fact_date, channel);

create table if not exists eis_toko_jam.product_daily_facts (
    fact_id uuid primary key default gen_random_uuid(),
    fact_date date not null,
    product_id uuid not null,
    product_name varchar(200) not null,
    category varchar(150),
    brand varchar(150),
    quantity_sold integer not null default 0,
    revenue numeric not null default 0,
    total_cost numeric not null default 0,
    profit numeric not null default 0,
    ending_stock integer not null default 0,
    source_generated_at timestamptz,
    etl_loaded_at timestamptz not null default now(),
    unique (fact_date, product_id)
);

create index if not exists idx_eis_product_daily_facts_date_product
    on eis_toko_jam.product_daily_facts (fact_date, product_id);

create table if not exists eis_toko_jam.inventory_snapshots (
    snapshot_id uuid primary key default gen_random_uuid(),
    snapshot_date date not null,
    product_id uuid not null,
    product_name varchar(200) not null,
    category varchar(150),
    brand varchar(150),
    stock_quantity integer not null default 0,
    minimum_stock integer not null default 0,
    reorder_point integer not null default 0,
    unit_cost numeric not null default 0,
    inventory_value numeric not null default 0,
    stock_status varchar(20) not null check (stock_status in ('normal', 'low', 'out')),
    source_updated_at timestamptz,
    etl_loaded_at timestamptz not null default now(),
    unique (snapshot_date, product_id)
);

create index if not exists idx_eis_inventory_snapshots_date
    on eis_toko_jam.inventory_snapshots (snapshot_date, stock_status);

create table if not exists eis_toko_jam.supplier_performance_snapshots (
    snapshot_id uuid primary key default gen_random_uuid(),
    snapshot_date date not null,
    supplier_id uuid not null,
    supplier_name varchar(200) not null,
    purchase_order_count integer not null default 0,
    quantity_ordered numeric not null default 0,
    quantity_received numeric not null default 0,
    quantity_damaged numeric not null default 0,
    quantity_returned numeric not null default 0,
    fill_rate_percent numeric not null default 0,
    defect_rate_percent numeric not null default 0,
    on_time_rate_percent numeric not null default 0,
    etl_loaded_at timestamptz not null default now(),
    unique (snapshot_date, supplier_id)
);

create index if not exists idx_eis_supplier_snapshots_date
    on eis_toko_jam.supplier_performance_snapshots (snapshot_date, supplier_id);

create table if not exists eis_toko_jam.kpi_definitions (
    kpi_id uuid primary key default gen_random_uuid(),
    kode_kpi varchar(100) not null unique,
    nama_kpi varchar(150) not null,
    perspektif varchar(30) not null check (
        perspektif in ('keuangan', 'pelanggan', 'proses_internal', 'pembelajaran_pertumbuhan')
    ),
    deskripsi text,
    satuan varchar(30) not null,
    arah_baik varchar(10) not null default 'higher' check (arah_baik in ('higher', 'lower')),
    sumber_data varchar(150) not null,
    rumus_deskripsi text,
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists eis_toko_jam.kpi_targets (
    target_id uuid primary key default gen_random_uuid(),
    kpi_id uuid not null references eis_toko_jam.kpi_definitions(kpi_id),
    periode_tipe varchar(20) not null check (periode_tipe in ('daily', 'weekly', 'monthly', 'quarterly', 'yearly')),
    periode_mulai date not null,
    periode_selesai date not null,
    nilai_target numeric not null,
    nilai_peringatan numeric,
    nilai_kritis numeric,
    created_by uuid references toko_jam.personnel(personnel_id),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    check (periode_selesai >= periode_mulai)
);

create index if not exists idx_eis_kpi_targets_period
    on eis_toko_jam.kpi_targets (periode_mulai, periode_selesai);

create table if not exists eis_toko_jam.kpi_snapshots (
    snapshot_id uuid primary key default gen_random_uuid(),
    kpi_id uuid not null references eis_toko_jam.kpi_definitions(kpi_id),
    periode_mulai date not null,
    periode_selesai date not null,
    scope_type varchar(30) not null default 'company' check (
        scope_type in ('company', 'channel', 'category', 'brand', 'product', 'supplier')
    ),
    scope_value varchar(150) not null default 'all',
    actual_value numeric not null default 0,
    target_value numeric,
    warning_value numeric,
    critical_value numeric,
    status varchar(20) not null default 'unknown' check (status in ('green', 'yellow', 'red', 'unknown')),
    source_generated_at timestamptz,
    generated_at timestamptz not null default now(),
    unique (kpi_id, periode_mulai, periode_selesai, scope_type, scope_value)
);

create index if not exists idx_eis_kpi_snapshots_period
    on eis_toko_jam.kpi_snapshots (periode_mulai, periode_selesai);

create table if not exists eis_toko_jam.exception_rules (
    rule_id uuid primary key default gen_random_uuid(),
    kode_rule varchar(100) not null unique,
    nama_rule varchar(150) not null,
    deskripsi text,
    sumber_data varchar(150) not null,
    parameter jsonb not null default '{}'::jsonb,
    severity_default varchar(20) not null default 'warning' check (severity_default in ('info', 'warning', 'critical')),
    is_active boolean not null default true,
    created_at timestamptz not null default now()
);

create table if not exists eis_toko_jam.exceptions (
    exception_id uuid primary key default gen_random_uuid(),
    rule_id uuid references eis_toko_jam.exception_rules(rule_id),
    detected_at timestamptz not null default now(),
    severity varchar(20) not null check (severity in ('info', 'warning', 'critical')),
    title varchar(200) not null,
    description text not null,
    reference_table varchar(100),
    reference_id uuid,
    context jsonb not null default '{}'::jsonb,
    status varchar(20) not null default 'open' check (status in ('open', 'acknowledged', 'resolved', 'dismissed')),
    acknowledged_by uuid references toko_jam.personnel(personnel_id),
    acknowledged_at timestamptz,
    resolved_by uuid references toko_jam.personnel(personnel_id),
    resolved_at timestamptz
);

create index if not exists idx_eis_exceptions_status
    on eis_toko_jam.exceptions (status, severity, detected_at desc);

create table if not exists eis_toko_jam.forecasts (
    forecast_id uuid primary key default gen_random_uuid(),
    metric_code varchar(100) not null,
    metric_name varchar(150) not null,
    periode_tipe varchar(20) not null check (periode_tipe in ('monthly', 'quarterly')),
    periode_mulai date not null,
    periode_selesai date not null,
    method varchar(50) not null check (method in ('moving_average', 'exponential_smoothing')),
    forecast_value numeric not null,
    lower_bound numeric,
    upper_bound numeric,
    actual_value numeric,
    generated_at timestamptz not null default now(),
    generated_by uuid references toko_jam.personnel(personnel_id)
);

create index if not exists idx_eis_forecasts_metric_period
    on eis_toko_jam.forecasts (metric_code, periode_mulai);

create table if not exists eis_toko_jam.what_if_scenarios (
    scenario_id uuid primary key default gen_random_uuid(),
    kode varchar(100) not null unique,
    nama varchar(150) not null,
    deskripsi text,
    periode_mulai date not null,
    periode_selesai date not null,
    status varchar(20) not null default 'draft' check (status in ('draft', 'calculated', 'approved', 'archived')),
    base_revenue numeric,
    base_cost numeric,
    base_profit numeric,
    projected_revenue numeric,
    projected_cost numeric,
    projected_profit numeric,
    created_by uuid references toko_jam.personnel(personnel_id),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists eis_toko_jam.what_if_assumptions (
    assumption_id uuid primary key default gen_random_uuid(),
    scenario_id uuid not null references eis_toko_jam.what_if_scenarios(scenario_id) on delete cascade,
    assumption_type varchar(30) not null check (assumption_type in ('price_change', 'discount_change', 'cost_change', 'quantity_change')),
    product_id uuid references toko_jam.products(product_id),
    kategori varchar(150),
    nilai_persen numeric not null,
    nilai_nominal numeric,
    catatan text
);

create table if not exists eis_toko_jam.decision_logs (
    decision_id uuid primary key default gen_random_uuid(),
    judul varchar(200) not null,
    tanggal_keputusan date not null default current_date,
    keputusan text not null,
    alasan text,
    sumber_temuan text,
    reference_table varchar(100),
    reference_id uuid,
    prioritas varchar(20) not null default 'normal' check (prioritas in ('low', 'normal', 'high', 'critical')),
    status varchar(20) not null default 'open' check (status in ('open', 'in_progress', 'completed', 'cancelled')),
    tindak_lanjut text,
    due_date date,
    completed_at timestamptz,
    created_by uuid not null references toko_jam.personnel(personnel_id),
    assigned_to uuid references toko_jam.personnel(personnel_id),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists idx_eis_decision_logs_status
    on eis_toko_jam.decision_logs (status, due_date);

create table if not exists eis_toko_jam.executive_briefings (
    briefing_id uuid primary key default gen_random_uuid(),
    judul varchar(200) not null,
    periode_mulai date not null,
    periode_selesai date not null,
    tipe_periode varchar(20) not null check (tipe_periode in ('weekly', 'monthly', 'quarterly', 'yearly')),
    ringkasan text,
    highlights jsonb not null default '[]'::jsonb,
    risks jsonb not null default '[]'::jsonb,
    recommendations jsonb not null default '[]'::jsonb,
    status varchar(20) not null default 'draft' check (status in ('draft', 'published', 'archived')),
    document_id uuid references toko_jam.documents(document_id),
    created_by uuid references toko_jam.personnel(personnel_id),
    created_at timestamptz not null default now(),
    published_at timestamptz
);

insert into eis_toko_jam.kpi_definitions
    (kode_kpi, nama_kpi, perspektif, deskripsi, satuan, arah_baik, sumber_data, rumus_deskripsi)
values
    ('EIS_TOTAL_REVENUE', 'Total Pendapatan', 'keuangan', 'Total pendapatan penjualan pada periode tertentu.', 'IDR', 'higher', 'toko_jam.mis_daily_sales_summary', 'SUM(total_pendapatan)'),
    ('EIS_GROSS_PROFIT', 'Gross Profit', 'keuangan', 'Pendapatan setelah dikurangi harga pokok penjualan.', 'IDR', 'higher', 'toko_jam.mis_daily_sales_summary', 'SUM(gross_profit)'),
    ('EIS_GROSS_MARGIN', 'Gross Margin', 'keuangan', 'Persentase laba kotor terhadap pendapatan.', 'percent', 'higher', 'toko_jam.mis_daily_sales_summary', 'SUM(gross_profit) / SUM(total_pendapatan) * 100'),
    ('EIS_TRANSACTION_COUNT', 'Jumlah Transaksi', 'keuangan', 'Jumlah transaksi berhasil.', 'transaction', 'higher', 'toko_jam.mis_daily_sales_summary', 'SUM(jumlah_transaksi)'),
    ('EIS_AVERAGE_ORDER_VALUE', 'Average Order Value', 'keuangan', 'Rata-rata nilai pendapatan per transaksi.', 'IDR', 'higher', 'toko_jam.mis_daily_sales_summary', 'SUM(total_pendapatan) / SUM(jumlah_transaksi)'),
    ('EIS_NEW_CUSTOMER', 'Pelanggan Baru', 'pelanggan', 'Jumlah pelanggan baru pada periode tertentu.', 'customer', 'higher', 'toko_jam.mis_daily_sales_summary', 'SUM(pelanggan_baru)'),
    ('EIS_STOCKOUT_RATE', 'Stockout Rate', 'proses_internal', 'Persentase produk dengan stok sama dengan nol.', 'percent', 'lower', 'toko_jam.products', 'COUNT(stok = 0) / COUNT(*) * 100'),
    ('EIS_LOW_STOCK_COUNT', 'Produk Stok Rendah', 'proses_internal', 'Jumlah produk yang berada di bawah reorder point.', 'product', 'lower', 'toko_jam.products', 'COUNT(stok <= reorder_point)'),
    ('EIS_SUPPLIER_FILL_RATE', 'Supplier Fill Rate', 'proses_internal', 'Perbandingan jumlah barang diterima dan jumlah barang dipesan.', 'percent', 'higher', 'toko_jam.supplier_purchase_items', 'SUM(qty_terima) / SUM(qty_pesan) * 100'),
    ('EIS_SHIFT_ATTENDANCE_RATE', 'Tingkat Kehadiran Shift', 'pembelajaran_pertumbuhan', 'Persentase shift hadir dibandingkan seluruh shift.', 'percent', 'higher', 'toko_jam.shifts', 'COUNT(status_kehadiran = hadir) / COUNT(*) * 100')
on conflict (kode_kpi) do nothing;

insert into eis_toko_jam.exception_rules
    (kode_rule, nama_rule, deskripsi, sumber_data, parameter, severity_default)
values
    ('LOW_STOCK', 'Stok di bawah reorder point', 'Produk perlu mendapat perhatian karena stok berada di bawah batas pemesanan ulang.', 'toko_jam.products', '{"condition":"stok <= reorder_point"}'::jsonb, 'warning'),
    ('NEGATIVE_MARGIN', 'Margin produk negatif', 'Produk menghasilkan profit negatif pada periode laporan.', 'toko_jam.mis_product_daily_summary', '{"condition":"profit < 0"}'::jsonb, 'critical'),
    ('HIGH_CANCELLATION', 'Tingkat pembatalan transaksi tinggi', 'Jumlah transaksi batal melewati ambang batas.', 'toko_jam.mis_daily_sales_summary', '{"cancellation_rate_percent":10}'::jsonb, 'warning'),
    ('PENDING_WORKFLOW', 'Workflow approval tertunda', 'Workflow masih pending melewati batas waktu.', 'toko_jam.workflow_requests', '{"max_pending_days":3}'::jsonb, 'warning'),
    ('LATE_SUPPLIER_PO', 'Purchase order supplier terlambat', 'PO belum diterima setelah tanggal estimasi.', 'toko_jam.supplier_purchases', '{"condition":"current_date > tanggal_estimasi_terima"}'::jsonb, 'warning')
on conflict (kode_rule) do nothing;

commit;
```

## 6. Proses ETL di Backend

SQL di atas tidak menjalankan proses ETL. Backend bertanggung jawab untuk menarik data dari tabel MIS dan tabel operasional di `toko_jam`, menghitung agregat, lalu menyimpan hasilnya ke tabel fakta di `eis_toko_jam`.

Backend perlu menyediakan service atau job dengan alur berikut:

1. Menerima `date_from` dan `date_to`.
2. Membaca `toko_jam.mis_daily_sales_summary`.
3. Membaca `toko_jam.mis_product_daily_summary` dan melakukan join ke data produk bila membutuhkan nama produk.
4. Membaca `toko_jam.products` dan `toko_jam.mis_product_costs` untuk inventory snapshot.
5. Membaca `toko_jam.supplier_purchases` dan `toko_jam.supplier_purchase_items` untuk supplier snapshot.
6. Menghapus fakta EIS pada periode yang sedang dimuat ulang.
7. Menyimpan hasil agregasi ke `eis_toko_jam.sales_daily_facts`, `product_daily_facts`, `inventory_snapshots`, dan `supplier_performance_snapshots`.
8. Menghitung KPI, exception, forecast, dan dashboard melalui backend.

Contoh pseudo-code backend:

```text
refresh_eis(date_from, date_to):
    delete sales_daily_facts pada periode
    delete product_daily_facts pada periode
    delete snapshot stok untuk tanggal snapshot
    delete snapshot supplier untuk tanggal snapshot

    insert sales_daily_facts dari toko_jam.mis_daily_sales_summary
    insert product_daily_facts dari toko_jam.mis_product_daily_summary
    insert inventory_snapshots dari products dan mis_product_costs
    insert supplier_performance_snapshots dari supplier_purchases dan supplier_purchase_items

    hitung KPI, exception, forecast, dan hasil dashboard di backend
```

## 7. Validasi Setelah Menjalankan SQL

```sql
select schema_name
from information_schema.schemata
where schema_name = 'eis_toko_jam';

select table_name
from information_schema.tables
where table_schema = 'eis_toko_jam'
order by table_name;

select count(*) as sales_fact_rows
from eis_toko_jam.sales_daily_facts;

select count(*) as product_fact_rows
from eis_toko_jam.product_daily_facts;

select count(*) as inventory_snapshot_rows
from eis_toko_jam.inventory_snapshots;
```

## 8. Catatan Pengembangan

SQL ini hanya membuat struktur tabel relasional dan data master awal EIS. Seluruh ETL, agregasi, kalkulasi KPI, exception detection, forecasting, what-if calculation, dan penyajian dashboard dilakukan oleh backend.

Urutan pengambilan data yang direkomendasikan:

1. Refresh `toko_jam.mis_daily_sales_summary` dan `toko_jam.mis_product_daily_summary`.
2. Jalankan backend ETL untuk mengisi tabel fakta EIS.
3. Jalankan proses kalkulasi KPI dan exception menggunakan tabel `eis_toko_jam`.
4. Dashboard membaca tabel EIS melalui endpoint backend.

Dengan urutan tersebut, EIS menyimpan data analitiknya sendiri, sementara data sumber tetap dikelola oleh schema `toko_jam`.

Sebelum digunakan untuk production, tambahkan Row Level Security dan permission agar hanya manager atau admin yang dapat membaca data EIS dan membuat decision log.
