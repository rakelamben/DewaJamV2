-- ============================================================================
-- REFACTOR SCHEMA DATABASE PER MODUL (*_toko_jam) — DEWA JAM
-- ============================================================================
-- Jalankan di Supabase SQL Editor.
-- Skrip ini 100% IDEMPOTENT dan menggunakan ALTER TABLE ... SET SCHEMA ...
-- sehingga seluruh data, PK, FK, constraint, dan index tetap utuh.
--
-- PENTING: Setelah menjalankan skrip ini, buka:
-- Supabase Dashboard -> Project Settings -> API -> Exposed schemas
-- Pastikan berisi:
--   public, core_toko_jam, tps_toko_jam, oas_toko_jam, kms_toko_jam,
--   mis_toko_jam, iss_toko_jam, eis_toko_jam
-- ============================================================================

begin;

-- 1. Buat 6 schema baru seragam berakhiran _toko_jam (eis_toko_jam sudah ada)
create schema if not exists core_toko_jam;
create schema if not exists tps_toko_jam;
create schema if not exists oas_toko_jam;
create schema if not exists kms_toko_jam;
create schema if not exists mis_toko_jam;
create schema if not exists iss_toko_jam;
create schema if not exists eis_toko_jam;

-- 2. Pindahkan 59 tabel aktif dari toko_jam -> schema masing-masing modul
do $$
declare
  mapping record;
begin
  for mapping in
    select *
    from (values
      -- core_toko_jam (7 tabel: IAM, Personnel & RBAC)
      ('user_profiles', 'core_toko_jam'),
      ('personnel', 'core_toko_jam'),
      ('admins', 'core_toko_jam'),
      ('managers', 'core_toko_jam'),
      ('staff', 'core_toko_jam'),
      ('internal_capabilities', 'core_toko_jam'),
      ('role_capabilities', 'core_toko_jam'),

      -- tps_toko_jam (14 tabel: POS, Marketplace, Warehouse, Master Data & Procurement)
      ('products', 'tps_toko_jam'),
      ('stores', 'tps_toko_jam'),
      ('customers', 'tps_toko_jam'),
      ('customer_addresses', 'tps_toko_jam'),
      ('carts', 'tps_toko_jam'),
      ('cart_items', 'tps_toko_jam'),
      ('transactions', 'tps_toko_jam'),
      ('transaction_items', 'tps_toko_jam'),
      ('payments', 'tps_toko_jam'),
      ('fulfillments', 'tps_toko_jam'),
      ('suppliers', 'tps_toko_jam'),
      ('supplier_purchases', 'tps_toko_jam'),
      ('supplier_purchase_items', 'tps_toko_jam'),
      ('mis_stock_movements', 'tps_toko_jam'),

      -- oas_toko_jam (12 tabel: Notifications, Audit, Messages, Documents, Workflows, Correspondence, Shifts)
      ('internal_notifications', 'oas_toko_jam'),
      ('activity_logs', 'oas_toko_jam'),
      ('messages', 'oas_toko_jam'),
      ('documents', 'oas_toko_jam'),
      ('shifts', 'oas_toko_jam'),
      ('workflow_requests', 'oas_toko_jam'),
      ('workflow_approvals', 'oas_toko_jam'),
      ('workflow_status_history', 'oas_toko_jam'),
      ('correspondence', 'oas_toko_jam'),
      ('correspondence_dispositions', 'oas_toko_jam'),
      ('correspondence_status_history', 'oas_toko_jam'),
      ('correspondence_disposition_history', 'oas_toko_jam'),

      -- kms_toko_jam (9 tabel: Knowledge Management System)
      ('knowledge_categories', 'kms_toko_jam'),
      ('knowledge_policies', 'kms_toko_jam'),
      ('knowledge_faqs', 'kms_toko_jam'),
      ('knowledge_articles', 'kms_toko_jam'),
      ('knowledge_videos', 'kms_toko_jam'),
      ('knowledge_case_studies', 'kms_toko_jam'),
      ('knowledge_attachments', 'kms_toko_jam'),
      ('knowledge_bookmarks', 'kms_toko_jam'),
      ('knowledge_versions', 'kms_toko_jam'),

      -- mis_toko_jam (5 tabel: Management Information System)
      ('mis_product_costs', 'mis_toko_jam'),
      ('mis_kpi_definitions', 'mis_toko_jam'),
      ('mis_kpi_targets', 'mis_toko_jam'),
      ('mis_daily_sales_summary', 'mis_toko_jam'),
      ('mis_product_daily_summary', 'mis_toko_jam'),

      -- iss_toko_jam (12 tabel: DSS + ES)
      ('iss_dss_scenarios', 'iss_toko_jam'),
      ('iss_dss_criteria', 'iss_toko_jam'),
      ('iss_dss_weight_sets', 'iss_toko_jam'),
      ('iss_dss_pairwise', 'iss_toko_jam'),
      ('iss_dss_weights', 'iss_toko_jam'),
      ('iss_dss_runs', 'iss_toko_jam'),
      ('iss_dss_results', 'iss_toko_jam'),
      ('iss_es_domains', 'iss_toko_jam'),
      ('iss_es_facts', 'iss_toko_jam'),
      ('iss_es_rules', 'iss_toko_jam'),
      ('iss_es_consultations', 'iss_toko_jam'),
      ('iss_es_results', 'iss_toko_jam')
    ) as t(tbl, target_schema)
  loop
    if exists (
      select 1
      from information_schema.tables
      where table_schema = 'toko_jam'
        and table_type = 'BASE TABLE'
        and table_name = mapping.tbl
    ) then
      execute format('alter table toko_jam.%I set schema %I', mapping.tbl, mapping.target_schema);
    end if;
  end loop;

  -- Pindahkan view KMS jika ada
  if exists (
    select 1
    from information_schema.views
    where table_schema = 'toko_jam'
      and table_name = 'knowledge_search_view'
  ) then
    execute 'alter view toko_jam.knowledge_search_view set schema kms_toko_jam';
  end if;

  -- Pindahkan functions & trigger functions dari toko_jam agar trigger tetap utuh
  for mapping in
    select
      p.proname as fn_name,
      pg_get_function_identity_arguments(p.oid) as fn_args,
      case
        when p.proname in ('refresh_mis_summary', 'ringkasan_admin') then 'mis_toko_jam'
        when p.proname in ('generate_no_invoice', 'batalkan_transaksi', 'edit_transaksi_items', 'buat_transaksi') then 'tps_toko_jam'
        else 'core_toko_jam'
      end as target_schema
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'toko_jam'
  loop
    execute format(
      'alter function toko_jam.%I(%s) set schema %I',
      mapping.fn_name,
      mapping.fn_args,
      mapping.target_schema
    );
  end loop;
end $$;

-- 3. Hak akses PostgREST (service_role & authenticated) untuk seluruh 7 schema
do $$
declare
  s text;
begin
  foreach s in array array[
    'core_toko_jam',
    'tps_toko_jam',
    'oas_toko_jam',
    'kms_toko_jam',
    'mis_toko_jam',
    'iss_toko_jam',
    'eis_toko_jam'
  ] loop
    execute format('grant usage on schema %I to service_role, authenticated', s);
    execute format('grant all on all tables in schema %I to service_role', s);
    execute format('grant select on all tables in schema %I to authenticated', s);
    execute format('alter default privileges in schema %I grant all on tables to service_role', s);
    execute format('alter default privileges in schema %I grant select on tables to authenticated', s);
  end loop;
end $$;

-- 4. Perbarui RLS policy storage.objects agar merujuk ke core_toko_jam.user_profiles
drop policy if exists "kms personnel can upload attachments" on storage.objects;
create policy "kms personnel can upload attachments"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'internal-documents'
  and name like auth.uid()::text || '/kms/%'
  and exists (
    select 1 from core_toko_jam.user_profiles profile
    where profile.auth_user_id = auth.uid()
      and profile.entity_type = 'personnel'
  )
);

drop policy if exists "kms personnel can view attachments" on storage.objects;
create policy "kms personnel can view attachments"
on storage.objects for select to authenticated
using (
  bucket_id = 'internal-documents'
  and exists (
    select 1 from core_toko_jam.user_profiles profile
    where profile.auth_user_id = auth.uid()
      and profile.entity_type = 'personnel'
  )
);

drop policy if exists "kms personnel can delete attachments" on storage.objects;
create policy "kms personnel can delete attachments"
on storage.objects for delete to authenticated
using (
  bucket_id = 'internal-documents'
  and name like auth.uid()::text || '/kms/%'
);

-- 5. Sinkronisasi katalog capability code-first ke core_toko_jam.internal_capabilities
insert into core_toko_jam.internal_capabilities (code, name, description, module)
values
  ('core.access', 'Akses Internal', 'Akses dasar ke portal internal', 'core'),
  ('core.personnel.view', 'Lihat Direktori Personel', 'Melihat daftar personel internal', 'core'),
  ('tps.pos.access', 'Akses POS', 'Mengakses layar Point of Sale', 'tps'),
  ('tps.pos.view', 'Lihat Transaksi POS', 'Melihat daftar dan detail transaksi POS', 'tps'),
  ('tps.pos.create', 'Buat & Batal Transaksi POS', 'Membuat dan membatalkan transaksi POS', 'tps'),
  ('tps.warehouse.view', 'Lihat Stok Gudang', 'Melihat stok produk dan riwayat mutasi gudang', 'tps'),
  ('tps.warehouse.create', 'Catat Mutasi Gudang', 'Mencatat mutasi stok langsung di gudang', 'tps'),
  ('tps.products.view', 'Lihat Master Produk', 'Melihat daftar master produk', 'tps'),
  ('tps.products.manage', 'Kelola Master Produk', 'Membuat, mengubah, dan menghapus master produk', 'tps'),
  ('tps.stores.view', 'Lihat Master Store', 'Melihat daftar master toko/cabang', 'tps'),
  ('tps.stores.manage', 'Kelola Master Store', 'Membuat, mengubah, dan menghapus master toko', 'tps'),
  ('tps.suppliers.view', 'Lihat Master Supplier', 'Melihat daftar supplier', 'tps'),
  ('tps.suppliers.manage', 'Kelola Master Supplier', 'Menambah dan mengelola master supplier', 'tps'),
  ('oas.notifications.view', 'Lihat Notifikasi', 'Melihat notifikasi internal', 'oas'),
  ('oas.notifications.manage', 'Kelola Notifikasi', 'Menandai notifikasi sudah dibaca', 'oas'),
  ('oas.activity_logs.view', 'Lihat Activity Log', 'Melihat jejak audit aktivitas sistem', 'oas'),
  ('oas.messages.view', 'Lihat Pesan Internal', 'Melihat kotak masuk pesan internal', 'oas'),
  ('oas.messages.send', 'Kirim Pesan Internal', 'Mengirim pesan ke personel atau role lain', 'oas'),
  ('oas.documents.view', 'Lihat & Unduh Dokumen', 'Melihat dan mengunduh dokumen internal', 'oas'),
  ('oas.documents.manage', 'Unggah & Kelola Dokumen', 'Mengunggah dan membuat dokumen internal', 'oas'),
  ('oas.workflows.view', 'Lihat Workflow', 'Melihat pengajuan workflow', 'oas'),
  ('oas.workflows.create', 'Ajukan Workflow', 'Membuat pengajuan workflow baru', 'oas'),
  ('oas.workflows.approve', 'Approve / Reject Workflow', 'Menyetujui atau menolak pengajuan workflow', 'oas'),
  ('oas.correspondence.view', 'Lihat Persuratan', 'Melihat surat masuk/keluar dan disposisi', 'oas'),
  ('oas.correspondence.create', 'Catat Persuratan', 'Mencatat surat masuk atau keluar', 'oas'),
  ('oas.correspondence.manage', 'Kelola & Disposisi Surat', 'Mengubah, mengarsipkan, dan membuat disposisi surat', 'oas'),
  ('oas.correspondence.disposition', 'Tindak Lanjut Disposisi', 'Memperbarui status disposisi surat', 'oas'),
  ('kms.view', 'Lihat Knowledge Base', 'Membaca, mencari, dan mengunduh lampiran knowledge', 'kms'),
  ('kms.bookmark', 'Bookmark Knowledge', 'Menyimpan bookmark konten knowledge pribadi', 'kms'),
  ('kms.manage', 'Kelola Knowledge Base', 'Membuat, mengubah, menerbitkan, mengarsipkan, versioning & lampiran', 'kms'),
  ('mis.dashboard.view', 'Lihat Dashboard MIS', 'Melihat dashboard ringkasan MIS', 'mis'),
  ('mis.sales.view', 'Lihat Sales Report', 'Melihat laporan penjualan MIS', 'mis'),
  ('mis.profitability.view', 'Lihat Profitability Report', 'Melihat laporan profitabilitas & HPP', 'mis'),
  ('mis.inventory.view', 'Lihat Inventory Report', 'Melihat laporan kesehatan inventaris', 'mis'),
  ('mis.report.export', 'Export Laporan MIS', 'Mengekspor laporan MIS ke CSV', 'mis'),
  ('mis.kpi.view', 'Lihat KPI MIS', 'Melihat definisi, target, dan performa KPI MIS', 'mis'),
  ('mis.kpi.manage', 'Kelola Target KPI MIS', 'Membuat dan mengubah target KPI MIS', 'mis'),
  ('dss.view', 'Lihat DSS', 'Melihat skenario, bobot, dan hasil DSS', 'dss'),
  ('dss.run', 'Jalankan Analisis DSS', 'Menjalankan simulasi & ranking TOPSIS DSS', 'dss'),
  ('dss.weights.manage', 'Kelola Bobot AHP DSS', 'Mengatur matriks pairwise AHP dan aktivasi bobot', 'dss'),
  ('dss.decide', 'Putuskan Rekomendasi DSS', 'Menerima atau menolak hasil rekomendasi DSS', 'dss'),
  ('es.view', 'Lihat Sistem Pakar', 'Melihat domain, riwayat, dan penjelasan Sistem Pakar', 'es'),
  ('es.consult', 'Jalankan Konsultasi ES', 'Menjalankan inferensi konsultasi Sistem Pakar', 'es'),
  ('es.rules.manage', 'Kelola Rule Base ES', 'Membuat dan mengubah aturan pakar dan CF', 'es'),
  ('es.decide', 'Putuskan Rekomendasi ES', 'Menerima atau menolak rekomendasi hasil ES', 'es'),
  ('eis.view', 'Lihat EIS', 'Melihat overview, scorecard, analytics, exceptions, planning, decisions', 'eis'),
  ('eis.etl.run', 'Jalankan ETL EIS', 'Menjalankan sinkronisasi data mart EIS', 'eis'),
  ('eis.kpi.manage', 'Kelola Target KPI EIS', 'Mengelola target KPI Balanced Scorecard', 'eis'),
  ('eis.exception.manage', 'Kelola Exception EIS', 'Memindai dan memperbarui status exception EIS', 'eis'),
  ('eis.decision.manage', 'Kelola Decision & Briefing EIS', 'Mencatat decision log dan executive briefing', 'eis'),
  ('eis.scenario.manage', 'Kelola Forecast & What-If EIS', 'Menjalankan forecasting dan simulasi what-if', 'eis')
on conflict (code) do update set
  name = excluded.name,
  description = excluded.description,
  module = excluded.module;

commit;

-- 6. Reload PostgREST schema cache
notify pgrst, 'reload schema';
