-- WARNING: This schema is for context only and is not meant to be run.
-- Table order and constraints may not be valid for execution.


-- schema: eis_toko_jam
CREATE TABLE eis_toko_jam.sales_daily_facts (
  fact_id uuid NOT NULL DEFAULT gen_random_uuid(),
  fact_date date NOT NULL,
  channel character varying NOT NULL,
  transaction_count integer NOT NULL DEFAULT 0,
  cancelled_transaction_count integer NOT NULL DEFAULT 0,
  item_count integer NOT NULL DEFAULT 0,
  gross_sales numeric NOT NULL DEFAULT 0,
  shipping_revenue numeric NOT NULL DEFAULT 0,
  total_revenue numeric NOT NULL DEFAULT 0,
  total_cost numeric NOT NULL DEFAULT 0,
  gross_profit numeric NOT NULL DEFAULT 0,
  unique_customer_count integer NOT NULL DEFAULT 0,
  new_customer_count integer NOT NULL DEFAULT 0,
  source_generated_at timestamp with time zone,
  etl_loaded_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT sales_daily_facts_pkey PRIMARY KEY (fact_id)
);
CREATE TABLE eis_toko_jam.product_daily_facts (
  fact_id uuid NOT NULL DEFAULT gen_random_uuid(),
  fact_date date NOT NULL,
  product_id uuid NOT NULL,
  product_name character varying NOT NULL,
  category character varying,
  brand character varying,
  quantity_sold integer NOT NULL DEFAULT 0,
  revenue numeric NOT NULL DEFAULT 0,
  total_cost numeric NOT NULL DEFAULT 0,
  profit numeric NOT NULL DEFAULT 0,
  ending_stock integer NOT NULL DEFAULT 0,
  source_generated_at timestamp with time zone,
  etl_loaded_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT product_daily_facts_pkey PRIMARY KEY (fact_id)
);
CREATE TABLE eis_toko_jam.inventory_snapshots (
  snapshot_id uuid NOT NULL DEFAULT gen_random_uuid(),
  snapshot_date date NOT NULL,
  product_id uuid NOT NULL,
  product_name character varying NOT NULL,
  category character varying,
  brand character varying,
  stock_quantity integer NOT NULL DEFAULT 0,
  minimum_stock integer NOT NULL DEFAULT 0,
  reorder_point integer NOT NULL DEFAULT 0,
  unit_cost numeric NOT NULL DEFAULT 0,
  inventory_value numeric NOT NULL DEFAULT 0,
  stock_status character varying NOT NULL CHECK (stock_status::text = ANY (ARRAY['normal'::character varying, 'low'::character varying, 'out'::character varying]::text[])),
  source_updated_at timestamp with time zone,
  etl_loaded_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT inventory_snapshots_pkey PRIMARY KEY (snapshot_id)
);
CREATE TABLE eis_toko_jam.supplier_performance_snapshots (
  snapshot_id uuid NOT NULL DEFAULT gen_random_uuid(),
  snapshot_date date NOT NULL,
  supplier_id uuid NOT NULL,
  supplier_name character varying NOT NULL,
  purchase_order_count integer NOT NULL DEFAULT 0,
  quantity_ordered numeric NOT NULL DEFAULT 0,
  quantity_received numeric NOT NULL DEFAULT 0,
  quantity_damaged numeric NOT NULL DEFAULT 0,
  quantity_returned numeric NOT NULL DEFAULT 0,
  fill_rate_percent numeric NOT NULL DEFAULT 0,
  defect_rate_percent numeric NOT NULL DEFAULT 0,
  on_time_rate_percent numeric NOT NULL DEFAULT 0,
  etl_loaded_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT supplier_performance_snapshots_pkey PRIMARY KEY (snapshot_id)
);
CREATE TABLE eis_toko_jam.kpi_definitions (
  kpi_id uuid NOT NULL DEFAULT gen_random_uuid(),
  kode_kpi character varying NOT NULL UNIQUE,
  nama_kpi character varying NOT NULL,
  perspektif character varying NOT NULL CHECK (perspektif::text = ANY (ARRAY['keuangan'::character varying, 'pelanggan'::character varying, 'proses_internal'::character varying, 'pembelajaran_pertumbuhan'::character varying]::text[])),
  deskripsi text,
  satuan character varying NOT NULL,
  arah_baik character varying NOT NULL DEFAULT 'higher'::character varying CHECK (arah_baik::text = ANY (ARRAY['higher'::character varying, 'lower'::character varying]::text[])),
  sumber_data character varying NOT NULL,
  rumus_deskripsi text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT kpi_definitions_pkey PRIMARY KEY (kpi_id)
);
CREATE TABLE eis_toko_jam.kpi_targets (
  target_id uuid NOT NULL DEFAULT gen_random_uuid(),
  kpi_id uuid NOT NULL,
  periode_tipe character varying NOT NULL CHECK (periode_tipe::text = ANY (ARRAY['daily'::character varying, 'weekly'::character varying, 'monthly'::character varying, 'quarterly'::character varying, 'yearly'::character varying]::text[])),
  periode_mulai date NOT NULL,
  periode_selesai date NOT NULL,
  nilai_target numeric NOT NULL,
  nilai_peringatan numeric,
  nilai_kritis numeric,
  created_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT kpi_targets_pkey PRIMARY KEY (target_id),
  CONSTRAINT kpi_targets_kpi_id_fkey FOREIGN KEY (kpi_id) REFERENCES eis_toko_jam.kpi_definitions(kpi_id),
  CONSTRAINT kpi_targets_created_by_fkey FOREIGN KEY (created_by) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE eis_toko_jam.kpi_snapshots (
  snapshot_id uuid NOT NULL DEFAULT gen_random_uuid(),
  kpi_id uuid NOT NULL,
  periode_mulai date NOT NULL,
  periode_selesai date NOT NULL,
  scope_type character varying NOT NULL DEFAULT 'company'::character varying CHECK (scope_type::text = ANY (ARRAY['company'::character varying, 'channel'::character varying, 'category'::character varying, 'brand'::character varying, 'product'::character varying, 'supplier'::character varying]::text[])),
  scope_value character varying NOT NULL DEFAULT 'all'::character varying,
  actual_value numeric NOT NULL DEFAULT 0,
  target_value numeric,
  warning_value numeric,
  critical_value numeric,
  status character varying NOT NULL DEFAULT 'unknown'::character varying CHECK (status::text = ANY (ARRAY['green'::character varying, 'yellow'::character varying, 'red'::character varying, 'unknown'::character varying]::text[])),
  source_generated_at timestamp with time zone,
  generated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT kpi_snapshots_pkey PRIMARY KEY (snapshot_id),
  CONSTRAINT kpi_snapshots_kpi_id_fkey FOREIGN KEY (kpi_id) REFERENCES eis_toko_jam.kpi_definitions(kpi_id)
);
CREATE TABLE eis_toko_jam.exception_rules (
  rule_id uuid NOT NULL DEFAULT gen_random_uuid(),
  kode_rule character varying NOT NULL UNIQUE,
  nama_rule character varying NOT NULL,
  deskripsi text,
  sumber_data character varying NOT NULL,
  parameter jsonb NOT NULL DEFAULT '{}'::jsonb,
  severity_default character varying NOT NULL DEFAULT 'warning'::character varying CHECK (severity_default::text = ANY (ARRAY['info'::character varying, 'warning'::character varying, 'critical'::character varying]::text[])),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT exception_rules_pkey PRIMARY KEY (rule_id)
);
CREATE TABLE eis_toko_jam.exceptions (
  exception_id uuid NOT NULL DEFAULT gen_random_uuid(),
  rule_id uuid,
  detected_at timestamp with time zone NOT NULL DEFAULT now(),
  severity character varying NOT NULL CHECK (severity::text = ANY (ARRAY['info'::character varying, 'warning'::character varying, 'critical'::character varying]::text[])),
  title character varying NOT NULL,
  description text NOT NULL,
  reference_table character varying,
  reference_id uuid,
  context jsonb NOT NULL DEFAULT '{}'::jsonb,
  status character varying NOT NULL DEFAULT 'open'::character varying CHECK (status::text = ANY (ARRAY['open'::character varying, 'acknowledged'::character varying, 'resolved'::character varying, 'dismissed'::character varying]::text[])),
  acknowledged_by uuid,
  acknowledged_at timestamp with time zone,
  resolved_by uuid,
  resolved_at timestamp with time zone,
  CONSTRAINT exceptions_pkey PRIMARY KEY (exception_id),
  CONSTRAINT exceptions_rule_id_fkey FOREIGN KEY (rule_id) REFERENCES eis_toko_jam.exception_rules(rule_id),
  CONSTRAINT exceptions_acknowledged_by_fkey FOREIGN KEY (acknowledged_by) REFERENCES toko_jam.personnel(personnel_id),
  CONSTRAINT exceptions_resolved_by_fkey FOREIGN KEY (resolved_by) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE eis_toko_jam.forecasts (
  forecast_id uuid NOT NULL DEFAULT gen_random_uuid(),
  metric_code character varying NOT NULL,
  metric_name character varying NOT NULL,
  periode_tipe character varying NOT NULL CHECK (periode_tipe::text = ANY (ARRAY['monthly'::character varying, 'quarterly'::character varying]::text[])),
  periode_mulai date NOT NULL,
  periode_selesai date NOT NULL,
  method character varying NOT NULL CHECK (method::text = ANY (ARRAY['moving_average'::character varying, 'exponential_smoothing'::character varying]::text[])),
  forecast_value numeric NOT NULL,
  lower_bound numeric,
  upper_bound numeric,
  actual_value numeric,
  generated_at timestamp with time zone NOT NULL DEFAULT now(),
  generated_by uuid,
  CONSTRAINT forecasts_pkey PRIMARY KEY (forecast_id),
  CONSTRAINT forecasts_generated_by_fkey FOREIGN KEY (generated_by) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE eis_toko_jam.what_if_scenarios (
  scenario_id uuid NOT NULL DEFAULT gen_random_uuid(),
  kode character varying NOT NULL UNIQUE,
  nama character varying NOT NULL,
  deskripsi text,
  periode_mulai date NOT NULL,
  periode_selesai date NOT NULL,
  status character varying NOT NULL DEFAULT 'draft'::character varying CHECK (status::text = ANY (ARRAY['draft'::character varying, 'calculated'::character varying, 'approved'::character varying, 'archived'::character varying]::text[])),
  base_revenue numeric,
  base_cost numeric,
  base_profit numeric,
  projected_revenue numeric,
  projected_cost numeric,
  projected_profit numeric,
  created_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT what_if_scenarios_pkey PRIMARY KEY (scenario_id),
  CONSTRAINT what_if_scenarios_created_by_fkey FOREIGN KEY (created_by) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE eis_toko_jam.what_if_assumptions (
  assumption_id uuid NOT NULL DEFAULT gen_random_uuid(),
  scenario_id uuid NOT NULL,
  assumption_type character varying NOT NULL CHECK (assumption_type::text = ANY (ARRAY['price_change'::character varying, 'discount_change'::character varying, 'cost_change'::character varying, 'quantity_change'::character varying]::text[])),
  product_id uuid,
  kategori character varying,
  nilai_persen numeric NOT NULL,
  nilai_nominal numeric,
  catatan text,
  CONSTRAINT what_if_assumptions_pkey PRIMARY KEY (assumption_id),
  CONSTRAINT what_if_assumptions_scenario_id_fkey FOREIGN KEY (scenario_id) REFERENCES eis_toko_jam.what_if_scenarios(scenario_id),
  CONSTRAINT what_if_assumptions_product_id_fkey FOREIGN KEY (product_id) REFERENCES toko_jam.products(product_id)
);
CREATE TABLE eis_toko_jam.decision_logs (
  decision_id uuid NOT NULL DEFAULT gen_random_uuid(),
  judul character varying NOT NULL,
  tanggal_keputusan date NOT NULL DEFAULT CURRENT_DATE,
  keputusan text NOT NULL,
  alasan text,
  sumber_temuan text,
  reference_table character varying,
  reference_id uuid,
  prioritas character varying NOT NULL DEFAULT 'normal'::character varying CHECK (prioritas::text = ANY (ARRAY['low'::character varying, 'normal'::character varying, 'high'::character varying, 'critical'::character varying]::text[])),
  status character varying NOT NULL DEFAULT 'open'::character varying CHECK (status::text = ANY (ARRAY['open'::character varying, 'in_progress'::character varying, 'completed'::character varying, 'cancelled'::character varying]::text[])),
  tindak_lanjut text,
  due_date date,
  completed_at timestamp with time zone,
  created_by uuid NOT NULL,
  assigned_to uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT decision_logs_pkey PRIMARY KEY (decision_id),
  CONSTRAINT decision_logs_created_by_fkey FOREIGN KEY (created_by) REFERENCES toko_jam.personnel(personnel_id),
  CONSTRAINT decision_logs_assigned_to_fkey FOREIGN KEY (assigned_to) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE eis_toko_jam.executive_briefings (
  briefing_id uuid NOT NULL DEFAULT gen_random_uuid(),
  judul character varying NOT NULL,
  periode_mulai date NOT NULL,
  periode_selesai date NOT NULL,
  tipe_periode character varying NOT NULL CHECK (tipe_periode::text = ANY (ARRAY['weekly'::character varying, 'monthly'::character varying, 'quarterly'::character varying, 'yearly'::character varying]::text[])),
  ringkasan text,
  highlights jsonb NOT NULL DEFAULT '[]'::jsonb,
  risks jsonb NOT NULL DEFAULT '[]'::jsonb,
  recommendations jsonb NOT NULL DEFAULT '[]'::jsonb,
  status character varying NOT NULL DEFAULT 'draft'::character varying CHECK (status::text = ANY (ARRAY['draft'::character varying, 'published'::character varying, 'archived'::character varying]::text[])),
  document_id uuid,
  created_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  published_at timestamp with time zone,
  CONSTRAINT executive_briefings_pkey PRIMARY KEY (briefing_id),
  CONSTRAINT executive_briefings_document_id_fkey FOREIGN KEY (document_id) REFERENCES toko_jam.documents(document_id),
  CONSTRAINT executive_briefings_created_by_fkey FOREIGN KEY (created_by) REFERENCES toko_jam.personnel(personnel_id)
);


-- schema: toko_jam
-- WARNING: This schema is for context only and is not meant to be run.
-- Table order and constraints may not be valid for execution.

CREATE TABLE toko_jam.admins (
  admin_id uuid NOT NULL DEFAULT gen_random_uuid(),
  username character varying NOT NULL UNIQUE,
  password_hash text NOT NULL,
  nama character varying NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  personnel_id uuid NOT NULL UNIQUE,
  CONSTRAINT admins_pkey PRIMARY KEY (admin_id),
  CONSTRAINT admins_personnel_id_fkey FOREIGN KEY (personnel_id) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE toko_jam.customers (
  customer_id uuid NOT NULL DEFAULT gen_random_uuid(),
  nama character varying NOT NULL,
  no_hp character varying NOT NULL UNIQUE,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT customers_pkey PRIMARY KEY (customer_id)
);
CREATE TABLE toko_jam.products (
  product_id uuid NOT NULL DEFAULT gen_random_uuid(),
  nama_barang character varying NOT NULL,
  kategori character varying NOT NULL CHECK (kategori::text = ANY (ARRAY['Jam Tangan Pria'::character varying, 'Jam Tangan Wanita'::character varying, 'Jam Tangan Anak-anak'::character varying, 'Smartwatch'::character varying, 'Jam Tangan Luxury'::character varying, 'Strap & Aksesoris'::character varying]::text[])),
  harga numeric NOT NULL CHECK (harga >= 0::numeric),
  stok integer NOT NULL DEFAULT 0 CHECK (stok >= 0),
  deskripsi text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  gambar_url text,
  tags ARRAY NOT NULL DEFAULT '{}'::text[],
  brand character varying,
  minimum_stok integer DEFAULT 0,
  reorder_point integer DEFAULT 0,
  specs jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT products_pkey PRIMARY KEY (product_id)
);
CREATE TABLE toko_jam.transactions (
  transaction_id uuid NOT NULL DEFAULT gen_random_uuid(),
  no_invoice character varying NOT NULL UNIQUE,
  customer_id uuid,
  tanggal_transaksi timestamp with time zone NOT NULL DEFAULT now(),
  total_harga numeric NOT NULL DEFAULT 0 CHECK (total_harga >= 0::numeric),
  status character varying NOT NULL DEFAULT 'selesai'::character varying CHECK (status::text = ANY (ARRAY['selesai'::character varying, 'dibatalkan'::character varying, 'processing'::character varying, 'completed'::character varying, 'canceled'::character varying]::text[])),
  personnel_id uuid,
  channel character varying NOT NULL DEFAULT 'pos'::character varying CHECK (channel::text = ANY (ARRAY['pos'::character varying, 'marketplace'::character varying, 'inplace'::character varying]::text[])),
  order_status character varying NOT NULL DEFAULT 'pending'::character varying CHECK (order_status::text = ANY (ARRAY['pending'::character varying, 'paid'::character varying, 'processing'::character varying, 'completed'::character varying, 'cancelled'::character varying, 'canceled'::character varying]::text[])),
  payment_status character varying NOT NULL DEFAULT 'unpaid'::character varying CHECK (payment_status::text = ANY (ARRAY['unpaid'::character varying, 'paid'::character varying, 'failed'::character varying, 'canceled'::character varying]::text[])),
  payment_method character varying,
  fulfillment_method character varying CHECK (fulfillment_method IS NULL OR (fulfillment_method::text = ANY (ARRAY['delivery'::character varying, 'pickup'::character varying]::text[]))),
  subtotal numeric NOT NULL DEFAULT '0'::numeric,
  shipping_fee numeric DEFAULT '0'::numeric,
  paid_amount numeric,
  change_amount numeric,
  buyer_name_snapshot character varying,
  buyer_phone_snapshot character varying,
  CONSTRAINT transactions_pkey PRIMARY KEY (transaction_id),
  CONSTRAINT transactions_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES toko_jam.customers(customer_id),
  CONSTRAINT transactions_personnel_id_fkey FOREIGN KEY (personnel_id) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE toko_jam.transaction_items (
  item_id uuid NOT NULL DEFAULT gen_random_uuid(),
  transaction_id uuid NOT NULL,
  product_id uuid,
  nama_barang_snapshot character varying NOT NULL,
  harga_satuan numeric NOT NULL CHECK (harga_satuan >= 0::numeric),
  qty integer NOT NULL CHECK (qty > 0),
  subtotal numeric NOT NULL CHECK (subtotal >= 0::numeric),
  CONSTRAINT transaction_items_pkey PRIMARY KEY (item_id),
  CONSTRAINT transaction_items_transaction_id_fkey FOREIGN KEY (transaction_id) REFERENCES toko_jam.transactions(transaction_id),
  CONSTRAINT transaction_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES toko_jam.products(product_id)
);
CREATE TABLE toko_jam.personnel (
  personnel_id uuid NOT NULL DEFAULT gen_random_uuid(),
  personnel_type character varying NOT NULL CHECK (personnel_type::text = ANY (ARRAY['admin'::character varying::text, 'staff'::character varying::text, 'manager'::character varying::text])),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT personnel_pkey PRIMARY KEY (personnel_id)
);
CREATE TABLE toko_jam.managers (
  manager_id uuid NOT NULL DEFAULT gen_random_uuid(),
  personnel_id uuid NOT NULL UNIQUE,
  username character varying NOT NULL UNIQUE,
  password_hash text,
  nama character varying NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT managers_pkey PRIMARY KEY (manager_id),
  CONSTRAINT managers_personnel_id_fkey FOREIGN KEY (personnel_id) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE toko_jam.staff (
  staff_id uuid NOT NULL DEFAULT gen_random_uuid(),
  personnel_id uuid NOT NULL UNIQUE,
  manager_id uuid,
  username character varying NOT NULL UNIQUE,
  password_hash text,
  nama character varying NOT NULL,
  role character varying NOT NULL CHECK (role::text = ANY (ARRAY['staf_gudang'::character varying::text, 'staf_operasional'::character varying::text])),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT staff_pkey PRIMARY KEY (staff_id),
  CONSTRAINT staff_personnel_id_fkey FOREIGN KEY (personnel_id) REFERENCES toko_jam.personnel(personnel_id),
  CONSTRAINT staff_manager_id_fkey FOREIGN KEY (manager_id) REFERENCES toko_jam.managers(manager_id)
);
CREATE TABLE toko_jam.documents (
  document_id uuid NOT NULL DEFAULT gen_random_uuid(),
  tipe_dokumen character varying NOT NULL,
  judul character varying NOT NULL,
  deskripsi text,
  file_url text,
  status character varying NOT NULL DEFAULT 'draft'::character varying CHECK (status::text = ANY (ARRAY['draft'::character varying, 'final'::character varying, 'arsip'::character varying]::text[])),
  created_by uuid NOT NULL,
  transaction_id uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  storage_bucket character varying,
  storage_path text,
  file_name character varying,
  mime_type character varying,
  file_size bigint,
  checksum character varying,
  updated_by uuid,
  updated_at timestamp with time zone,
  archived_at timestamp with time zone,
  reference_table character varying,
  reference_id uuid,
  visibility character varying DEFAULT 'internal'::character varying,
  CONSTRAINT documents_pkey PRIMARY KEY (document_id),
  CONSTRAINT documents_created_by_fkey FOREIGN KEY (created_by) REFERENCES toko_jam.personnel(personnel_id),
  CONSTRAINT documents_transaction_id_fkey FOREIGN KEY (transaction_id) REFERENCES toko_jam.transactions(transaction_id)
);
CREATE TABLE toko_jam.messages (
  message_id uuid NOT NULL DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL,
  receiver_id uuid,
  subject character varying,
  body text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  read_at timestamp with time zone,
  target_role character varying,
  reference_table character varying,
  reference_id uuid,
  CONSTRAINT messages_pkey PRIMARY KEY (message_id),
  CONSTRAINT messages_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES toko_jam.personnel(personnel_id),
  CONSTRAINT messages_receiver_id_fkey FOREIGN KEY (receiver_id) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE toko_jam.notifications (
  notification_id uuid NOT NULL DEFAULT gen_random_uuid(),
  tipe character varying NOT NULL CHECK (tipe::text = ANY (ARRAY['stok_rendah'::character varying::text, 'transaksi_baru'::character varying::text, 'dokumen_baru'::character varying::text, 'workflow'::character varying::text, 'surat_masuk'::character varying::text])),
  reference_table character varying,
  reference_id uuid,
  message text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  target_personnel_id uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT notifications_pkey PRIMARY KEY (notification_id),
  CONSTRAINT notifications_target_personnel_id_fkey FOREIGN KEY (target_personnel_id) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE toko_jam.shifts (
  shift_id uuid NOT NULL DEFAULT gen_random_uuid(),
  personnel_id uuid NOT NULL,
  tanggal date NOT NULL,
  jam_mulai time without time zone NOT NULL,
  jam_selesai time without time zone NOT NULL,
  status_kehadiran character varying NOT NULL DEFAULT 'terjadwal'::character varying CHECK (status_kehadiran::text = ANY (ARRAY['terjadwal'::character varying::text, 'hadir'::character varying::text, 'izin'::character varying::text, 'alpha'::character varying::text])),
  created_by uuid NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT shifts_pkey PRIMARY KEY (shift_id),
  CONSTRAINT shifts_personnel_id_fkey FOREIGN KEY (personnel_id) REFERENCES toko_jam.personnel(personnel_id),
  CONSTRAINT shifts_created_by_fkey FOREIGN KEY (created_by) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE toko_jam.activity_logs (
  log_id uuid NOT NULL DEFAULT gen_random_uuid(),
  personnel_id uuid NOT NULL,
  action character varying NOT NULL CHECK (action::text = ANY (ARRAY['create'::character varying::text, 'update'::character varying::text, 'delete'::character varying::text])),
  table_name character varying NOT NULL,
  record_id uuid,
  detail jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT activity_logs_pkey PRIMARY KEY (log_id),
  CONSTRAINT activity_logs_personnel_id_fkey FOREIGN KEY (personnel_id) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE toko_jam.workflow_requests (
  request_id uuid NOT NULL DEFAULT gen_random_uuid(),
  tipe_request character varying NOT NULL,
  reference_table character varying,
  reference_id uuid,
  deskripsi text,
  requested_by uuid NOT NULL,
  current_status character varying NOT NULL DEFAULT 'pending'::character varying CHECK (current_status::text = ANY (ARRAY['pending'::character varying::text, 'approved'::character varying::text, 'rejected'::character varying::text])),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  title character varying,
  priority character varying DEFAULT 'normal'::character varying,
  requested_at timestamp with time zone,
  approved_at timestamp with time zone,
  rejected_at timestamp with time zone,
  executed_at timestamp with time zone,
  cancelled_at timestamp with time zone,
  executed_by uuid,
  execution_error text,
  metadata jsonb DEFAULT '{}'::jsonb,
  updated_at timestamp with time zone,
  CONSTRAINT workflow_requests_pkey PRIMARY KEY (request_id),
  CONSTRAINT workflow_requests_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE toko_jam.workflow_approvals (
  approval_id uuid NOT NULL DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL UNIQUE,
  approver_id uuid,
  status character varying NOT NULL DEFAULT 'pending'::character varying CHECK (status::text = ANY (ARRAY['pending'::character varying::text, 'approved'::character varying::text, 'rejected'::character varying::text])),
  catatan text,
  approved_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  decision character varying,
  decision_reason text,
  decided_at timestamp with time zone,
  CONSTRAINT workflow_approvals_pkey PRIMARY KEY (approval_id),
  CONSTRAINT workflow_approvals_request_id_fkey FOREIGN KEY (request_id) REFERENCES toko_jam.workflow_requests(request_id),
  CONSTRAINT workflow_approvals_approver_id_fkey FOREIGN KEY (approver_id) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE toko_jam.correspondence (
  correspondence_id uuid NOT NULL DEFAULT gen_random_uuid(),
  nomor_agenda character varying NOT NULL UNIQUE,
  tipe character varying NOT NULL CHECK (tipe::text = ANY (ARRAY['masuk'::character varying::text, 'keluar'::character varying::text])),
  perihal character varying NOT NULL,
  asal_tujuan character varying NOT NULL,
  tanggal_surat date,
  tanggal_terima date,
  file_url text,
  status character varying NOT NULL DEFAULT 'diterima'::character varying CHECK (status::text = ANY (ARRAY['diterima'::character varying::text, 'diproses'::character varying::text, 'selesai'::character varying::text])),
  created_by uuid NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  nomor_surat character varying,
  jenis_surat character varying,
  sifat_surat character varying DEFAULT 'biasa'::character varying,
  ringkasan text,
  tanggal_kirim date,
  storage_bucket character varying,
  storage_path text,
  file_name character varying,
  mime_type character varying,
  file_size bigint,
  reference_table character varying,
  reference_id uuid,
  updated_by uuid,
  updated_at timestamp with time zone,
  archived_at timestamp with time zone,
  visibility character varying DEFAULT 'internal'::character varying,
  CONSTRAINT correspondence_pkey PRIMARY KEY (correspondence_id),
  CONSTRAINT correspondence_created_by_fkey FOREIGN KEY (created_by) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE toko_jam.correspondence_dispositions (
  disposition_id uuid NOT NULL DEFAULT gen_random_uuid(),
  correspondence_id uuid NOT NULL,
  disposisi_ke uuid NOT NULL,
  instruksi text,
  status character varying NOT NULL DEFAULT 'belum'::character varying CHECK (status::text = ANY (ARRAY['belum'::character varying::text, 'sedang_diproses'::character varying::text, 'selesai'::character varying::text])),
  catatan text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid,
  assigned_at timestamp with time zone,
  started_at timestamp with time zone,
  completed_at timestamp with time zone,
  updated_at timestamp with time zone,
  due_date date,
  priority character varying DEFAULT 'normal'::character varying,
  completion_note text,
  attachment_document_id uuid,
  updated_by uuid,
  CONSTRAINT correspondence_dispositions_pkey PRIMARY KEY (disposition_id),
  CONSTRAINT correspondence_dispositions_correspondence_id_fkey FOREIGN KEY (correspondence_id) REFERENCES toko_jam.correspondence(correspondence_id),
  CONSTRAINT correspondence_dispositions_disposisi_ke_fkey FOREIGN KEY (disposisi_ke) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE toko_jam.knowledge_categories (
  category_id uuid NOT NULL DEFAULT gen_random_uuid(),
  nama_kategori character varying NOT NULL UNIQUE,
  deskripsi character varying,
  urutan integer DEFAULT 0,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT knowledge_categories_pkey PRIMARY KEY (category_id)
);
CREATE TABLE toko_jam.knowledge_policies (
  policy_id uuid NOT NULL DEFAULT gen_random_uuid(),
  category_id uuid,
  judul character varying NOT NULL,
  ringkasan text NOT NULL,
  konten text NOT NULL,
  prioritas integer NOT NULL DEFAULT 2 CHECK (prioritas = ANY (ARRAY[1, 2, 3])),
  nomor_versi character varying NOT NULL DEFAULT 'v1.0'::character varying,
  catatan_revisi text,
  tags ARRAY,
  created_by uuid,
  is_published boolean DEFAULT true,
  view_count integer DEFAULT 0,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  status character varying DEFAULT 'draft'::character varying,
  published_at timestamp with time zone,
  published_by uuid,
  archived_at timestamp with time zone,
  archived_by uuid,
  updated_by uuid,
  CONSTRAINT knowledge_policies_pkey PRIMARY KEY (policy_id),
  CONSTRAINT knowledge_policies_category_id_fkey FOREIGN KEY (category_id) REFERENCES toko_jam.knowledge_categories(category_id),
  CONSTRAINT knowledge_policies_created_by_fkey FOREIGN KEY (created_by) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE toko_jam.knowledge_faqs (
  faq_id uuid NOT NULL DEFAULT gen_random_uuid(),
  category_id uuid,
  pertanyaan text NOT NULL,
  jawaban text NOT NULL,
  nomor_versi character varying NOT NULL DEFAULT 'v1.0'::character varying,
  catatan_revisi text,
  tags ARRAY,
  created_by uuid,
  is_published boolean DEFAULT true,
  view_count integer DEFAULT 0,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  status character varying DEFAULT 'draft'::character varying,
  published_at timestamp with time zone,
  published_by uuid,
  archived_at timestamp with time zone,
  archived_by uuid,
  updated_by uuid,
  CONSTRAINT knowledge_faqs_pkey PRIMARY KEY (faq_id),
  CONSTRAINT knowledge_faqs_category_id_fkey FOREIGN KEY (category_id) REFERENCES toko_jam.knowledge_categories(category_id),
  CONSTRAINT knowledge_faqs_created_by_fkey FOREIGN KEY (created_by) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE toko_jam.knowledge_videos (
  video_id uuid NOT NULL DEFAULT gen_random_uuid(),
  category_id uuid,
  judul character varying NOT NULL,
  deskripsi text NOT NULL,
  video_url character varying NOT NULL,
  durasi_menit integer NOT NULL,
  thumbnail_url character varying,
  nomor_versi character varying NOT NULL DEFAULT 'v1.0'::character varying,
  catatan_revisi text,
  tags ARRAY,
  created_by uuid,
  is_published boolean DEFAULT true,
  view_count integer DEFAULT 0,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  status character varying DEFAULT 'draft'::character varying,
  published_at timestamp with time zone,
  published_by uuid,
  archived_at timestamp with time zone,
  archived_by uuid,
  updated_by uuid,
  CONSTRAINT knowledge_videos_pkey PRIMARY KEY (video_id),
  CONSTRAINT knowledge_videos_category_id_fkey FOREIGN KEY (category_id) REFERENCES toko_jam.knowledge_categories(category_id),
  CONSTRAINT knowledge_videos_created_by_fkey FOREIGN KEY (created_by) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE toko_jam.knowledge_case_studies (
  case_study_id uuid NOT NULL DEFAULT gen_random_uuid(),
  category_id uuid,
  judul character varying NOT NULL,
  ringkasan text NOT NULL,
  kronologi text NOT NULL,
  analisis text NOT NULL,
  solusi text NOT NULL,
  pelajaran text NOT NULL,
  nomor_versi character varying NOT NULL DEFAULT 'v1.0'::character varying,
  catatan_revisi text,
  tags ARRAY,
  created_by uuid,
  is_published boolean DEFAULT true,
  view_count integer DEFAULT 0,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  status character varying DEFAULT 'draft'::character varying,
  published_at timestamp with time zone,
  published_by uuid,
  archived_at timestamp with time zone,
  archived_by uuid,
  updated_by uuid,
  CONSTRAINT knowledge_case_studies_pkey PRIMARY KEY (case_study_id),
  CONSTRAINT knowledge_case_studies_category_id_fkey FOREIGN KEY (category_id) REFERENCES toko_jam.knowledge_categories(category_id),
  CONSTRAINT knowledge_case_studies_created_by_fkey FOREIGN KEY (created_by) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE toko_jam.knowledge_articles (
  article_id uuid NOT NULL DEFAULT gen_random_uuid(),
  category_id uuid,
  judul character varying NOT NULL,
  ringkasan text NOT NULL,
  konten text NOT NULL,
  nomor_versi character varying NOT NULL DEFAULT 'v1.0'::character varying,
  catatan_revisi text,
  tags ARRAY,
  created_by uuid,
  is_published boolean DEFAULT true,
  view_count integer DEFAULT 0,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  status character varying DEFAULT 'draft'::character varying,
  published_at timestamp with time zone,
  published_by uuid,
  archived_at timestamp with time zone,
  archived_by uuid,
  updated_by uuid,
  CONSTRAINT knowledge_articles_pkey PRIMARY KEY (article_id),
  CONSTRAINT knowledge_articles_category_id_fkey FOREIGN KEY (category_id) REFERENCES toko_jam.knowledge_categories(category_id),
  CONSTRAINT knowledge_articles_created_by_fkey FOREIGN KEY (created_by) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE toko_jam.knowledge_attachments (
  attachment_id uuid NOT NULL DEFAULT gen_random_uuid(),
  source_table character varying NOT NULL CHECK (source_table::text = ANY (ARRAY['knowledge_policies'::character varying, 'knowledge_faqs'::character varying, 'knowledge_videos'::character varying, 'knowledge_case_studies'::character varying, 'knowledge_articles'::character varying]::text[])),
  source_id uuid NOT NULL,
  nama_file character varying NOT NULL,
  file_url character varying NOT NULL,
  tipe_file character varying NOT NULL,
  ukuran_bytes integer NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  storage_bucket character varying,
  storage_path text,
  file_name character varying,
  mime_type character varying,
  file_size bigint,
  uploaded_by uuid,
  status character varying DEFAULT 'active'::character varying,
  CONSTRAINT knowledge_attachments_pkey PRIMARY KEY (attachment_id)
);
CREATE TABLE toko_jam.knowledge_bookmarks (
  bookmark_id uuid NOT NULL DEFAULT gen_random_uuid(),
  source_table character varying NOT NULL CHECK (source_table::text = ANY (ARRAY['knowledge_policies'::character varying, 'knowledge_faqs'::character varying, 'knowledge_videos'::character varying, 'knowledge_case_studies'::character varying, 'knowledge_articles'::character varying]::text[])),
  source_id uuid NOT NULL,
  personnel_id uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT knowledge_bookmarks_pkey PRIMARY KEY (bookmark_id),
  CONSTRAINT knowledge_bookmarks_personnel_id_fkey FOREIGN KEY (personnel_id) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE toko_jam.knowledge_versions (
  version_id uuid NOT NULL DEFAULT gen_random_uuid(),
  source_table character varying NOT NULL CHECK (source_table::text = ANY (ARRAY['knowledge_policies'::character varying, 'knowledge_faqs'::character varying, 'knowledge_videos'::character varying, 'knowledge_case_studies'::character varying, 'knowledge_articles'::character varying]::text[])),
  source_id uuid NOT NULL,
  nomor_versi character varying NOT NULL,
  catatan_perubahan text,
  snapshot_data jsonb NOT NULL,
  diubah_oleh uuid,
  created_at timestamp with time zone DEFAULT now(),
  status character varying,
  change_type character varying,
  restore_source_version_id uuid,
  CONSTRAINT knowledge_versions_pkey PRIMARY KEY (version_id),
  CONSTRAINT knowledge_versions_diubah_oleh_fkey FOREIGN KEY (diubah_oleh) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE toko_jam.alembic_version (
  version_num character varying NOT NULL,
  CONSTRAINT alembic_version_pkey PRIMARY KEY (version_num)
);
CREATE TABLE toko_jam.user_profiles (
  auth_user_id uuid NOT NULL,
  entity_type character varying NOT NULL CHECK (entity_type::text = ANY (ARRAY['personnel'::character varying, 'customer'::character varying]::text[])),
  entity_id uuid NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT user_profiles_pkey PRIMARY KEY (auth_user_id)
);
CREATE TABLE toko_jam.carts (
  cart_id uuid NOT NULL DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL UNIQUE,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT carts_pkey PRIMARY KEY (cart_id),
  CONSTRAINT carts_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES toko_jam.customers(customer_id)
);
CREATE TABLE toko_jam.cart_items (
  cart_item_id uuid NOT NULL DEFAULT gen_random_uuid(),
  cart_id uuid NOT NULL,
  product_id uuid NOT NULL,
  qty integer NOT NULL CHECK (qty > 0),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT cart_items_pkey PRIMARY KEY (cart_item_id),
  CONSTRAINT cart_items_cart_id_fkey FOREIGN KEY (cart_id) REFERENCES toko_jam.carts(cart_id),
  CONSTRAINT cart_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES toko_jam.products(product_id)
);
CREATE TABLE toko_jam.fulfillments (
  fulfillment_id uuid NOT NULL DEFAULT gen_random_uuid(),
  transaction_id uuid NOT NULL UNIQUE,
  method character varying NOT NULL CHECK (method::text = ANY (ARRAY['delivery'::character varying, 'pickup'::character varying]::text[])),
  status character varying NOT NULL DEFAULT 'pending'::character varying CHECK (status::text = ANY (ARRAY['pending'::character varying, 'ready'::character varying, 'picked_up'::character varying, 'shipped'::character varying, 'delivered'::character varying]::text[])),
  recipient_name character varying,
  recipient_phone character varying,
  address text,
  distance_km numeric,
  rate_per_km numeric,
  shipping_fee numeric NOT NULL DEFAULT '0'::numeric,
  tracking_number character varying,
  notes text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  store_id uuid,
  shipping_method character varying,
  CONSTRAINT fulfillments_pkey PRIMARY KEY (fulfillment_id),
  CONSTRAINT fulfillments_transaction_id_fkey FOREIGN KEY (transaction_id) REFERENCES toko_jam.transactions(transaction_id),
  CONSTRAINT fulfillments_store_id_fkey FOREIGN KEY (store_id) REFERENCES toko_jam.stores(store_id)
);
CREATE TABLE toko_jam.customer_addresses (
  address_id uuid NOT NULL DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL,
  label character varying NOT NULL DEFAULT 'Alamat utama'::character varying,
  recipient_name character varying NOT NULL,
  recipient_phone character varying NOT NULL,
  address text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT customer_addresses_pkey PRIMARY KEY (address_id),
  CONSTRAINT customer_addresses_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES toko_jam.customers(customer_id)
);
CREATE TABLE toko_jam.stores (
  store_id uuid NOT NULL DEFAULT gen_random_uuid(),
  name character varying NOT NULL,
  address text NOT NULL,
  google_maps_url text NOT NULL,
  opening_hours character varying,
  is_active boolean NOT NULL DEFAULT true,
  CONSTRAINT stores_pkey PRIMARY KEY (store_id)
);
CREATE TABLE toko_jam.payments (
  payment_id uuid NOT NULL DEFAULT gen_random_uuid(),
  transaction_id uuid NOT NULL UNIQUE,
  payment_method character varying NOT NULL CHECK (payment_method::text = ANY (ARRAY['virtual_account'::character varying::text, 'e_wallet'::character varying::text, 'store_payment'::character varying::text, 'tunai'::character varying::text, 'QRIS'::character varying::text, 'debit'::character varying::text])),
  amount numeric NOT NULL,
  status character varying DEFAULT 'pending'::character varying CHECK (status::text = ANY (ARRAY['unpaid'::character varying, 'pending'::character varying, 'paid'::character varying, 'failed'::character varying, 'canceled'::character varying]::text[])),
  reference character varying,
  paid_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT payments_pkey PRIMARY KEY (payment_id),
  CONSTRAINT payments_transaction_id_fkey FOREIGN KEY (transaction_id) REFERENCES toko_jam.transactions(transaction_id)
);
CREATE TABLE toko_jam.mis_product_costs (
  cost_id uuid NOT NULL DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL,
  harga_beli numeric NOT NULL CHECK (harga_beli >= 0::numeric),
  berlaku_dari date NOT NULL DEFAULT CURRENT_DATE,
  berlaku_sampai date,
  supplier_nama character varying,
  catatan text,
  created_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  supplier_id uuid,
  CONSTRAINT mis_product_costs_pkey PRIMARY KEY (cost_id),
  CONSTRAINT mis_product_costs_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES toko_jam.suppliers(supplier_id),
  CONSTRAINT mis_product_costs_product_id_fkey FOREIGN KEY (product_id) REFERENCES toko_jam.products(product_id),
  CONSTRAINT mis_product_costs_created_by_fkey FOREIGN KEY (created_by) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE toko_jam.mis_stock_movements (
  movement_id uuid NOT NULL DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL,
  tipe_mutasi character varying NOT NULL CHECK (tipe_mutasi::text = ANY (ARRAY['purchase_in'::character varying, 'sale_out'::character varying, 'return_in'::character varying, 'return_out'::character varying, 'adjustment'::character varying, 'damaged'::character varying]::text[])),
  qty_change integer NOT NULL CHECK (qty_change <> 0),
  stok_sebelum integer NOT NULL,
  stok_sesudah integer NOT NULL,
  transaction_id uuid,
  alasan text,
  created_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  workflow_request_id uuid,
  purchase_id uuid,
  CONSTRAINT mis_stock_movements_pkey PRIMARY KEY (movement_id),
  CONSTRAINT mis_stock_movements_product_id_fkey FOREIGN KEY (product_id) REFERENCES toko_jam.products(product_id),
  CONSTRAINT mis_stock_movements_transaction_id_fkey FOREIGN KEY (transaction_id) REFERENCES toko_jam.transactions(transaction_id),
  CONSTRAINT mis_stock_movements_created_by_fkey FOREIGN KEY (created_by) REFERENCES toko_jam.personnel(personnel_id),
  CONSTRAINT mis_stock_movements_purchase_id_fkey FOREIGN KEY (purchase_id) REFERENCES toko_jam.supplier_purchases(purchase_id)
);
CREATE TABLE toko_jam.mis_kpi_definitions (
  kpi_id uuid NOT NULL DEFAULT gen_random_uuid(),
  kode_kpi character varying NOT NULL UNIQUE,
  nama_kpi character varying NOT NULL,
  deskripsi text,
  satuan character varying NOT NULL,
  rumus_deskripsi text,
  sumber_data character varying,
  arah_baik character varying NOT NULL DEFAULT 'higher'::character varying CHECK (arah_baik::text = ANY (ARRAY['higher'::character varying, 'lower'::character varying]::text[])),
  periode_default character varying NOT NULL DEFAULT 'monthly'::character varying CHECK (periode_default::text = ANY (ARRAY['daily'::character varying, 'weekly'::character varying, 'monthly'::character varying]::text[])),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT mis_kpi_definitions_pkey PRIMARY KEY (kpi_id)
);
CREATE TABLE toko_jam.mis_kpi_targets (
  target_id uuid NOT NULL DEFAULT gen_random_uuid(),
  kpi_id uuid NOT NULL,
  personnel_id uuid,
  periode_tipe character varying NOT NULL CHECK (periode_tipe::text = ANY (ARRAY['daily'::character varying, 'weekly'::character varying, 'monthly'::character varying]::text[])),
  periode_mulai date NOT NULL,
  periode_selesai date NOT NULL,
  nilai_target numeric NOT NULL,
  nilai_peringatan numeric,
  catatan text,
  created_by uuid NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT mis_kpi_targets_pkey PRIMARY KEY (target_id),
  CONSTRAINT mis_kpi_targets_kpi_id_fkey FOREIGN KEY (kpi_id) REFERENCES toko_jam.mis_kpi_definitions(kpi_id),
  CONSTRAINT mis_kpi_targets_personnel_id_fkey FOREIGN KEY (personnel_id) REFERENCES toko_jam.personnel(personnel_id),
  CONSTRAINT mis_kpi_targets_created_by_fkey FOREIGN KEY (created_by) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE toko_jam.mis_daily_sales_summary (
  summary_id uuid NOT NULL DEFAULT gen_random_uuid(),
  summary_date date NOT NULL,
  channel character varying NOT NULL,
  jumlah_transaksi integer NOT NULL DEFAULT 0,
  jumlah_transaksi_batal integer NOT NULL DEFAULT 0,
  jumlah_item_terjual integer NOT NULL DEFAULT 0,
  gross_sales numeric NOT NULL DEFAULT 0,
  pendapatan_ongkir numeric NOT NULL DEFAULT 0,
  total_pendapatan numeric NOT NULL DEFAULT 0,
  total_hpp numeric NOT NULL DEFAULT 0,
  gross_profit numeric NOT NULL DEFAULT 0,
  pelanggan_unik integer NOT NULL DEFAULT 0,
  pelanggan_baru integer NOT NULL DEFAULT 0,
  generated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT mis_daily_sales_summary_pkey PRIMARY KEY (summary_id)
);
CREATE TABLE toko_jam.mis_product_daily_summary (
  summary_id uuid NOT NULL DEFAULT gen_random_uuid(),
  summary_date date NOT NULL,
  product_id uuid NOT NULL,
  kategori_snapshot character varying,
  brand_snapshot character varying,
  qty_terjual integer NOT NULL DEFAULT 0,
  pendapatan numeric NOT NULL DEFAULT 0,
  total_hpp numeric NOT NULL DEFAULT 0,
  profit numeric NOT NULL DEFAULT 0,
  stok_akhir integer NOT NULL DEFAULT 0,
  generated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT mis_product_daily_summary_pkey PRIMARY KEY (summary_id),
  CONSTRAINT mis_product_daily_summary_product_id_fkey FOREIGN KEY (product_id) REFERENCES toko_jam.products(product_id)
);
CREATE TABLE toko_jam.internal_capabilities (
  capability_id uuid NOT NULL DEFAULT gen_random_uuid(),
  code character varying NOT NULL UNIQUE,
  name character varying NOT NULL,
  description text,
  module character varying NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT internal_capabilities_pkey PRIMARY KEY (capability_id)
);
CREATE TABLE toko_jam.role_capabilities (
  role character varying NOT NULL,
  capability_id uuid NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT role_capabilities_pkey PRIMARY KEY (role, capability_id),
  CONSTRAINT role_capabilities_capability_id_fkey FOREIGN KEY (capability_id) REFERENCES toko_jam.internal_capabilities(capability_id)
);
CREATE TABLE toko_jam.internal_notifications (
  notification_id uuid NOT NULL DEFAULT gen_random_uuid(),
  type character varying NOT NULL,
  title character varying NOT NULL,
  message text NOT NULL,
  severity character varying NOT NULL DEFAULT 'info'::character varying CHECK (severity::text = ANY (ARRAY['info'::character varying, 'success'::character varying, 'warning'::character varying, 'critical'::character varying]::text[])),
  reference_table character varying,
  reference_id uuid,
  target_user_id uuid,
  target_role character varying,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamp with time zone,
  dedupe_key character varying NOT NULL UNIQUE,
  expires_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT internal_notifications_pkey PRIMARY KEY (notification_id)
);
CREATE TABLE toko_jam.workflow_status_history (
  history_id uuid NOT NULL DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL,
  from_status character varying,
  to_status character varying NOT NULL,
  changed_by uuid,
  reason text,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT workflow_status_history_pkey PRIMARY KEY (history_id),
  CONSTRAINT workflow_status_history_request_id_fkey FOREIGN KEY (request_id) REFERENCES toko_jam.workflow_requests(request_id)
);
CREATE TABLE toko_jam.correspondence_status_history (
  history_id uuid NOT NULL DEFAULT gen_random_uuid(),
  correspondence_id uuid NOT NULL,
  from_status character varying,
  to_status character varying NOT NULL,
  changed_by uuid,
  reason text,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT correspondence_status_history_pkey PRIMARY KEY (history_id),
  CONSTRAINT correspondence_status_history_correspondence_id_fkey FOREIGN KEY (correspondence_id) REFERENCES toko_jam.correspondence(correspondence_id)
);
CREATE TABLE toko_jam.correspondence_disposition_history (
  history_id uuid NOT NULL DEFAULT gen_random_uuid(),
  disposition_id uuid NOT NULL,
  from_status character varying,
  to_status character varying NOT NULL,
  changed_by uuid,
  reason text,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT correspondence_disposition_history_pkey PRIMARY KEY (history_id),
  CONSTRAINT correspondence_disposition_history_disposition_id_fkey FOREIGN KEY (disposition_id) REFERENCES toko_jam.correspondence_dispositions(disposition_id)
);
CREATE TABLE toko_jam.suppliers (
  supplier_id uuid NOT NULL DEFAULT gen_random_uuid(),
  nama character varying NOT NULL UNIQUE,
  kontak character varying,
  alamat text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT suppliers_pkey PRIMARY KEY (supplier_id)
);
CREATE TABLE toko_jam.supplier_purchases (
  purchase_id uuid NOT NULL DEFAULT gen_random_uuid(),
  no_po character varying NOT NULL UNIQUE,
  supplier_id uuid NOT NULL,
  tanggal_pesan date NOT NULL,
  tanggal_estimasi_terima date,
  tanggal_terima date,
  status character varying NOT NULL DEFAULT 'dipesan'::character varying CHECK (status::text = ANY (ARRAY['dipesan'::character varying, 'diterima_sebagian'::character varying, 'diterima'::character varying, 'dibatalkan'::character varying]::text[])),
  workflow_request_id uuid,
  catatan text,
  created_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT supplier_purchases_pkey PRIMARY KEY (purchase_id),
  CONSTRAINT supplier_purchases_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES toko_jam.suppliers(supplier_id),
  CONSTRAINT supplier_purchases_workflow_request_id_fkey FOREIGN KEY (workflow_request_id) REFERENCES toko_jam.workflow_requests(request_id),
  CONSTRAINT supplier_purchases_created_by_fkey FOREIGN KEY (created_by) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE toko_jam.supplier_purchase_items (
  item_id uuid NOT NULL DEFAULT gen_random_uuid(),
  purchase_id uuid NOT NULL,
  product_id uuid NOT NULL,
  qty_pesan integer NOT NULL CHECK (qty_pesan > 0),
  qty_terima integer NOT NULL DEFAULT 0 CHECK (qty_terima >= 0),
  qty_rusak integer NOT NULL DEFAULT 0 CHECK (qty_rusak >= 0),
  qty_retur integer NOT NULL DEFAULT 0 CHECK (qty_retur >= 0),
  harga_beli_satuan numeric NOT NULL CHECK (harga_beli_satuan >= 0::numeric),
  CONSTRAINT supplier_purchase_items_pkey PRIMARY KEY (item_id),
  CONSTRAINT supplier_purchase_items_purchase_id_fkey FOREIGN KEY (purchase_id) REFERENCES toko_jam.supplier_purchases(purchase_id),
  CONSTRAINT supplier_purchase_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES toko_jam.products(product_id)
);
CREATE TABLE toko_jam.iss_dss_scenarios (
  scenario_id uuid NOT NULL DEFAULT gen_random_uuid(),
  kode character varying NOT NULL UNIQUE,
  nama character varying NOT NULL,
  deskripsi text,
  alternative_type character varying NOT NULL CHECK (alternative_type::text = ANY (ARRAY['product'::character varying, 'supplier'::character varying]::text[])),
  is_active boolean NOT NULL DEFAULT true,
  CONSTRAINT iss_dss_scenarios_pkey PRIMARY KEY (scenario_id)
);
CREATE TABLE toko_jam.iss_dss_criteria (
  criteria_id uuid NOT NULL DEFAULT gen_random_uuid(),
  scenario_id uuid NOT NULL,
  kode character varying NOT NULL,
  nama character varying NOT NULL,
  satuan character varying,
  is_benefit boolean NOT NULL,
  urutan integer NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  CONSTRAINT iss_dss_criteria_pkey PRIMARY KEY (criteria_id),
  CONSTRAINT iss_dss_criteria_scenario_id_fkey FOREIGN KEY (scenario_id) REFERENCES toko_jam.iss_dss_scenarios(scenario_id)
);
CREATE TABLE toko_jam.iss_dss_weight_sets (
  weight_set_id uuid NOT NULL DEFAULT gen_random_uuid(),
  scenario_id uuid NOT NULL,
  nama character varying NOT NULL,
  lambda_max double precision,
  ci double precision,
  cr double precision NOT NULL,
  status character varying NOT NULL DEFAULT 'draft'::character varying CHECK (status::text = ANY (ARRAY['draft'::character varying, 'active'::character varying, 'archived'::character varying]::text[])),
  created_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  activated_at timestamp with time zone,
  CONSTRAINT iss_dss_weight_sets_pkey PRIMARY KEY (weight_set_id),
  CONSTRAINT iss_dss_weight_sets_scenario_id_fkey FOREIGN KEY (scenario_id) REFERENCES toko_jam.iss_dss_scenarios(scenario_id),
  CONSTRAINT iss_dss_weight_sets_created_by_fkey FOREIGN KEY (created_by) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE toko_jam.iss_dss_pairwise (
  weight_set_id uuid NOT NULL,
  criteria_1 uuid NOT NULL,
  criteria_2 uuid NOT NULL,
  nilai double precision NOT NULL CHECK (nilai > 0::double precision),
  CONSTRAINT iss_dss_pairwise_pkey PRIMARY KEY (weight_set_id, criteria_1, criteria_2),
  CONSTRAINT iss_dss_pairwise_weight_set_id_fkey FOREIGN KEY (weight_set_id) REFERENCES toko_jam.iss_dss_weight_sets(weight_set_id),
  CONSTRAINT iss_dss_pairwise_criteria_1_fkey FOREIGN KEY (criteria_1) REFERENCES toko_jam.iss_dss_criteria(criteria_id),
  CONSTRAINT iss_dss_pairwise_criteria_2_fkey FOREIGN KEY (criteria_2) REFERENCES toko_jam.iss_dss_criteria(criteria_id)
);
CREATE TABLE toko_jam.iss_dss_weights (
  weight_set_id uuid NOT NULL,
  criteria_id uuid NOT NULL,
  bobot double precision NOT NULL,
  CONSTRAINT iss_dss_weights_pkey PRIMARY KEY (weight_set_id, criteria_id),
  CONSTRAINT iss_dss_weights_weight_set_id_fkey FOREIGN KEY (weight_set_id) REFERENCES toko_jam.iss_dss_weight_sets(weight_set_id),
  CONSTRAINT iss_dss_weights_criteria_id_fkey FOREIGN KEY (criteria_id) REFERENCES toko_jam.iss_dss_criteria(criteria_id)
);
CREATE TABLE toko_jam.iss_dss_runs (
  run_id uuid NOT NULL DEFAULT gen_random_uuid(),
  scenario_id uuid NOT NULL,
  weight_set_id uuid NOT NULL,
  scope jsonb NOT NULL DEFAULT '{}'::jsonb,
  params jsonb NOT NULL,
  warnings jsonb NOT NULL DEFAULT '[]'::jsonb,
  excluded jsonb NOT NULL DEFAULT '[]'::jsonb,
  workflow_request_id uuid,
  run_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT iss_dss_runs_pkey PRIMARY KEY (run_id),
  CONSTRAINT iss_dss_runs_scenario_id_fkey FOREIGN KEY (scenario_id) REFERENCES toko_jam.iss_dss_scenarios(scenario_id),
  CONSTRAINT iss_dss_runs_weight_set_id_fkey FOREIGN KEY (weight_set_id) REFERENCES toko_jam.iss_dss_weight_sets(weight_set_id),
  CONSTRAINT iss_dss_runs_workflow_request_id_fkey FOREIGN KEY (workflow_request_id) REFERENCES toko_jam.workflow_requests(request_id),
  CONSTRAINT iss_dss_runs_run_by_fkey FOREIGN KEY (run_by) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE toko_jam.iss_dss_results (
  result_id uuid NOT NULL DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL,
  product_id uuid,
  supplier_id uuid,
  group_key character varying,
  skor double precision NOT NULL,
  ranking integer NOT NULL,
  status character varying NOT NULL,
  input_values jsonb NOT NULL,
  contributions jsonb NOT NULL,
  recommendation jsonb NOT NULL DEFAULT '{}'::jsonb,
  decision character varying NOT NULL DEFAULT 'pending'::character varying CHECK (decision::text = ANY (ARRAY['pending'::character varying, 'accepted'::character varying, 'rejected'::character varying]::text[])),
  decision_by uuid,
  decision_note text,
  decided_at timestamp with time zone,
  CONSTRAINT iss_dss_results_pkey PRIMARY KEY (result_id),
  CONSTRAINT iss_dss_results_run_id_fkey FOREIGN KEY (run_id) REFERENCES toko_jam.iss_dss_runs(run_id),
  CONSTRAINT iss_dss_results_product_id_fkey FOREIGN KEY (product_id) REFERENCES toko_jam.products(product_id),
  CONSTRAINT iss_dss_results_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES toko_jam.suppliers(supplier_id),
  CONSTRAINT iss_dss_results_decision_by_fkey FOREIGN KEY (decision_by) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE toko_jam.iss_es_domains (
  domain_id uuid NOT NULL DEFAULT gen_random_uuid(),
  kode character varying NOT NULL UNIQUE,
  nama character varying NOT NULL,
  deskripsi text,
  target_role character varying NOT NULL CHECK (target_role::text = ANY (ARRAY['customer'::character varying, 'kasir'::character varying, 'gudang'::character varying, 'manager'::character varying]::text[])),
  entity_type character varying NOT NULL CHECK (entity_type::text = ANY (ARRAY['product'::character varying, 'transaction'::character varying, 'purchase'::character varying, 'kpi'::character varying, 'workflow'::character varying, 'general'::character varying]::text[])),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT iss_es_domains_pkey PRIMARY KEY (domain_id)
);
CREATE TABLE toko_jam.iss_es_facts (
  fact_id uuid NOT NULL DEFAULT gen_random_uuid(),
  domain_id uuid NOT NULL,
  kode character varying NOT NULL,
  nama character varying NOT NULL,
  pertanyaan text,
  tipe_nilai character varying NOT NULL CHECK (tipe_nilai::text = ANY (ARRAY['enum'::character varying, 'number'::character varying, 'boolean'::character varying, 'text'::character varying]::text[])),
  sumber_fakta character varying NOT NULL CHECK (sumber_fakta::text = ANY (ARRAY['user_input'::character varying, 'db_derived'::character varying, 'inferred'::character varying]::text[])),
  opsi_nilai jsonb NOT NULL DEFAULT '[]'::jsonb,
  urutan integer NOT NULL DEFAULT 0,
  is_required boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  CONSTRAINT iss_es_facts_pkey PRIMARY KEY (fact_id),
  CONSTRAINT iss_es_facts_domain_id_fkey FOREIGN KEY (domain_id) REFERENCES toko_jam.iss_es_domains(domain_id)
);
CREATE TABLE toko_jam.iss_es_rules (
  rule_id uuid NOT NULL DEFAULT gen_random_uuid(),
  domain_id uuid NOT NULL,
  kode character varying NOT NULL,
  nama character varying NOT NULL,
  kondisi jsonb NOT NULL DEFAULT '[]'::jsonb,
  jenis_konklusi character varying NOT NULL DEFAULT 'final_conclusion'::character varying CHECK (jenis_konklusi::text = ANY (ARRAY['intermediate_fact'::character varying, 'final_conclusion'::character varying]::text[])),
  kesimpulan_kode character varying NOT NULL,
  kesimpulan_nilai character varying,
  kesimpulan_judul character varying NOT NULL,
  penjelasan text NOT NULL,
  rekomendasi jsonb NOT NULL DEFAULT '{}'::jsonb,
  cf_pakar double precision NOT NULL DEFAULT 0.8 CHECK (cf_pakar >= '-1.0'::numeric::double precision AND cf_pakar <= 1.0::double precision),
  prioritas integer NOT NULL DEFAULT 10,
  knowledge_source_table character varying CHECK (knowledge_source_table IS NULL OR (knowledge_source_table::text = ANY (ARRAY['knowledge_policies'::character varying, 'knowledge_faqs'::character varying, 'knowledge_articles'::character varying, 'knowledge_case_studies'::character varying, 'knowledge_videos'::character varying]::text[]))),
  knowledge_source_id uuid,
  status character varying NOT NULL DEFAULT 'active'::character varying CHECK (status::text = ANY (ARRAY['draft'::character varying, 'active'::character varying, 'archived'::character varying]::text[])),
  created_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT iss_es_rules_pkey PRIMARY KEY (rule_id),
  CONSTRAINT iss_es_rules_domain_id_fkey FOREIGN KEY (domain_id) REFERENCES toko_jam.iss_es_domains(domain_id),
  CONSTRAINT iss_es_rules_created_by_fkey FOREIGN KEY (created_by) REFERENCES toko_jam.personnel(personnel_id)
);
CREATE TABLE toko_jam.iss_es_consultations (
  consultation_id uuid NOT NULL DEFAULT gen_random_uuid(),
  domain_id uuid NOT NULL,
  actor_type character varying NOT NULL CHECK (actor_type::text = ANY (ARRAY['personnel'::character varying, 'customer'::character varying, 'guest'::character varying]::text[])),
  personnel_id uuid,
  customer_id uuid,
  reference_table character varying,
  reference_id uuid,
  user_facts jsonb NOT NULL DEFAULT '{}'::jsonb,
  db_facts jsonb NOT NULL DEFAULT '{}'::jsonb,
  inferred_facts jsonb NOT NULL DEFAULT '{}'::jsonb,
  warnings jsonb NOT NULL DEFAULT '[]'::jsonb,
  workflow_request_id uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT iss_es_consultations_pkey PRIMARY KEY (consultation_id),
  CONSTRAINT iss_es_consultations_domain_id_fkey FOREIGN KEY (domain_id) REFERENCES toko_jam.iss_es_domains(domain_id),
  CONSTRAINT iss_es_consultations_personnel_id_fkey FOREIGN KEY (personnel_id) REFERENCES toko_jam.personnel(personnel_id),
  CONSTRAINT iss_es_consultations_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES toko_jam.customers(customer_id),
  CONSTRAINT iss_es_consultations_workflow_request_id_fkey FOREIGN KEY (workflow_request_id) REFERENCES toko_jam.workflow_requests(request_id)
);
CREATE TABLE toko_jam.iss_es_results (
  result_id uuid NOT NULL DEFAULT gen_random_uuid(),
  consultation_id uuid NOT NULL,
  ranking integer NOT NULL,
  kesimpulan_kode character varying NOT NULL,
  kesimpulan_judul character varying NOT NULL,
  cf_kombinasi double precision NOT NULL,
  tingkat_keyakinan character varying NOT NULL,
  ringkasan_diagnosis text NOT NULL,
  rekomendasi jsonb NOT NULL DEFAULT '{}'::jsonb,
  matched_rules jsonb NOT NULL DEFAULT '[]'::jsonb,
  matched_products jsonb NOT NULL DEFAULT '[]'::jsonb,
  knowledge_refs jsonb NOT NULL DEFAULT '[]'::jsonb,
  decision character varying NOT NULL DEFAULT 'pending'::character varying CHECK (decision::text = ANY (ARRAY['pending'::character varying, 'accepted'::character varying, 'rejected'::character varying]::text[])),
  decision_by uuid,
  decision_note text,
  decided_at timestamp with time zone,
  CONSTRAINT iss_es_results_pkey PRIMARY KEY (result_id),
  CONSTRAINT iss_es_results_consultation_id_fkey FOREIGN KEY (consultation_id) REFERENCES toko_jam.iss_es_consultations(consultation_id),
  CONSTRAINT iss_es_results_decision_by_fkey FOREIGN KEY (decision_by) REFERENCES toko_jam.personnel(personnel_id)
);