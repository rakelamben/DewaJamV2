-- ============================================================================
-- EXECUTIVE INFORMATION SYSTEM (EIS) PRE-BACKEND PATCH — DEWA JAM
-- Jalankan di Supabase SQL Editor setelah schema eis_toko_jam dibuat.
-- Pastikan juga menambahkan 'eis_toko_jam' ke Exposed Schemas di:
-- Supabase Dashboard -> Project Settings -> API -> Exposed schemas
-- ============================================================================

begin;

create schema if not exists eis_toko_jam;

-- 1. Pastikan hak akses schema eis_toko_jam untuk Supabase PostgREST roles
grant usage on schema eis_toko_jam to service_role, authenticated;
grant all on all tables in schema eis_toko_jam to service_role;
grant select on all tables in schema eis_toko_jam to authenticated;
alter default privileges in schema eis_toko_jam
  grant all on tables to service_role;

-- 2. Pastikan UNIQUE index tersedia untuk Upsert ETL yang idempotent
create unique index if not exists uq_eis_sales_daily_facts_date_channel
  on eis_toko_jam.sales_daily_facts (fact_date, channel);

create unique index if not exists uq_eis_product_daily_facts_date_product
  on eis_toko_jam.product_daily_facts (fact_date, product_id);

create unique index if not exists uq_eis_inventory_snapshots_date_product
  on eis_toko_jam.inventory_snapshots (snapshot_date, product_id);

create unique index if not exists uq_eis_supplier_snapshots_date_supplier
  on eis_toko_jam.supplier_performance_snapshots (snapshot_date, supplier_id);

create unique index if not exists uq_eis_kpi_snapshots_key
  on eis_toko_jam.kpi_snapshots (kpi_id, periode_mulai, periode_selesai, scope_type, scope_value);

-- 3. Tabel Audit Eksekusi ETL (melacak status & kesegaran data EIS)
create table if not exists eis_toko_jam.etl_runs (
  run_id uuid primary key default gen_random_uuid(),
  date_from date not null,
  date_to date not null,
  snapshot_date date not null default current_date,
  status varchar(20) not null default 'running'
    check (status in ('running', 'success', 'failed')),
  summary jsonb not null default '{}'::jsonb,
  error_message text,
  triggered_by uuid references toko_jam.personnel(personnel_id),
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists idx_eis_etl_runs_started
  on eis_toko_jam.etl_runs (started_at desc);

-- 4. Deduplikasi pada eis_toko_jam.exceptions agar deteksi ulang idempotent
alter table eis_toko_jam.exceptions
  add column if not exists dedupe_key varchar(255);

create unique index if not exists uq_eis_exceptions_dedupe_key
  on eis_toko_jam.exceptions (dedupe_key)
  where dedupe_key is not null;

-- 5. Penambahan scope_type & scope_value pada kpi_targets agar selaras dengan kpi_snapshots
alter table eis_toko_jam.kpi_targets
  add column if not exists scope_type varchar(30) not null default 'company',
  add column if not exists scope_value varchar(150) not null default 'all';

alter table eis_toko_jam.kpi_targets
  drop constraint if exists kpi_targets_scope_type_check;

alter table eis_toko_jam.kpi_targets
  add constraint kpi_targets_scope_type_check
    check (scope_type in ('company', 'channel', 'category', 'brand', 'product', 'supplier'));

create unique index if not exists uq_eis_kpi_targets_period_scope
  on eis_toko_jam.kpi_targets (kpi_id, periode_tipe, periode_mulai, periode_selesai, scope_type, scope_value);

-- 6. Penambahan scope_type, scope_value, parameters & uniqueness pada forecasts
alter table eis_toko_jam.forecasts
  add column if not exists scope_type varchar(30) not null default 'company',
  add column if not exists scope_value varchar(150) not null default 'all',
  add column if not exists parameters jsonb not null default '{}'::jsonb;

create unique index if not exists uq_eis_forecasts_metric_scope_period
  on eis_toko_jam.forecasts (metric_code, scope_type, scope_value, periode_tipe, periode_mulai, method);

-- 7. Fleksibilitas nilai_persen vs nilai_nominal pada what_if_assumptions
alter table eis_toko_jam.what_if_assumptions
  alter column nilai_persen drop not null,
  alter column nilai_persen set default 0;

alter table eis_toko_jam.what_if_assumptions
  drop constraint if exists what_if_assumptions_value_check;

alter table eis_toko_jam.what_if_assumptions
  add constraint what_if_assumptions_value_check
    check (nilai_persen is not null or nilai_nominal is not null);

-- 8. Tabel Snapshot Analisis Pelanggan RFM (Recency, Frequency, Monetary)
create table if not exists eis_toko_jam.customer_rfm_snapshots (
  snapshot_id uuid primary key default gen_random_uuid(),
  snapshot_date date not null default current_date,
  customer_id uuid not null,
  customer_name varchar(200) not null,
  recency_days integer not null default 0,
  frequency_count integer not null default 0,
  monetary_total numeric not null default 0,
  r_score integer not null check (r_score between 1 and 5),
  f_score integer not null check (f_score between 1 and 5),
  m_score integer not null check (m_score between 1 and 5),
  segment varchar(40) not null,
  etl_loaded_at timestamptz not null default now(),
  unique (snapshot_date, customer_id)
);

create index if not exists idx_eis_customer_rfm_date_segment
  on eis_toko_jam.customer_rfm_snapshots (snapshot_date, segment);

-- 9. Tambahan KPI Strategis Pelanggan & Fulfillment (melengkapi 10 KPI awal)
insert into eis_toko_jam.kpi_definitions
  (kode_kpi, nama_kpi, perspektif, deskripsi, satuan, arah_baik, sumber_data, rumus_deskripsi)
values
  ('EIS_REPEAT_CUSTOMER_RATE', 'Repeat Customer Rate', 'pelanggan', 'Persentase pelanggan yang melakukan transaksi lebih dari satu kali.', 'percent', 'higher', 'toko_jam.transactions', 'COUNT(customer trx >= 2) / COUNT(unique customers) * 100'),
  ('EIS_FULFILLMENT_COMPLETION_RATE', 'Fulfillment Completion Rate', 'pelanggan', 'Persentase pesanan yang berhasil diselesaikan (delivered/picked_up).', 'percent', 'higher', 'toko_jam.fulfillments', 'COUNT(delivered/picked_up) / COUNT(*) * 100'),
  ('EIS_DECISION_COMPLETION_RATE', 'Decision Completion Rate', 'pembelajaran_pertumbuhan', 'Persentase keputusan eksekutif yang telah diselesaikan.', 'percent', 'higher', 'eis_toko_jam.decision_logs', 'COUNT(status = completed) / COUNT(non-cancelled) * 100')
on conflict (kode_kpi) do nothing;

-- 10. Seed Capabilities RBAC untuk Modul EIS (Khusus Manager & Admin)
insert into toko_jam.internal_capabilities (code, name, description, module)
values
  ('eis.view', 'View Executive Information System', 'Melihat dashboard eksekutif, scorecard, drill-down, dan laporan EIS', 'eis'),
  ('eis.etl.run', 'Run EIS ETL Sync', 'Menjalankan sinkronisasi ETL data mart EIS', 'eis'),
  ('eis.kpi.manage', 'Manage EIS Strategic KPIs', 'Mengelola target dan snapshot KPI strategis Balanced Scorecard', 'eis'),
  ('eis.exception.manage', 'Manage EIS Exceptions', 'Menjalankan deteksi dan mengelola status exception EIS', 'eis'),
  ('eis.decision.manage', 'Manage Executive Decisions & Briefings', 'Mencatat decision log eksekutif dan menerbitkan executive briefing', 'eis'),
  ('eis.scenario.manage', 'Manage Forecast & What-If Scenarios', 'Menjalankan forecasting dan simulasi skenario what-if EIS', 'eis')
on conflict (code) do update set
  name = excluded.name,
  description = excluded.description,
  module = excluded.module;

insert into toko_jam.role_capabilities (role, capability_id)
select mapping.role, capability.capability_id
from (values
  ('manager', 'eis.view'),
  ('manager', 'eis.etl.run'),
  ('manager', 'eis.kpi.manage'),
  ('manager', 'eis.exception.manage'),
  ('manager', 'eis.decision.manage'),
  ('manager', 'eis.scenario.manage')
) as mapping(role, capability_code)
join toko_jam.internal_capabilities capability
  on capability.code = mapping.capability_code
on conflict (role, capability_id) do nothing;

-- Pastikan ulang grant setelah penambahan tabel baru
grant all on all tables in schema eis_toko_jam to service_role;
grant select on all tables in schema eis_toko_jam to authenticated;

commit;

-- Reload schema cache PostgREST
notify pgrst, 'reload schema';
