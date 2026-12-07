-- ============================================================================
-- CLEANUP SCHEMA LAMA (toko_jam) — DEWA JAM
-- ============================================================================
-- JALANKAN HANYA SETELAH:
-- 1. docs/refactor_schemas.sql berhasil dieksekusi.
-- 2. Exposed schemas Supabase sudah memuat 7 schema *_toko_jam.
-- 3. Aplikasi backend & frontend sudah diverifikasi berjalan normal.
-- ============================================================================

begin;

-- 0. Pindahkan view & functions yang masih bergantung pada schema toko_jam
do $$
declare
  fn record;
  target_schema text;
begin
  if exists (
    select 1
    from information_schema.views
    where table_schema = 'toko_jam'
      and table_name = 'knowledge_search_view'
  ) then
    execute 'alter view toko_jam.knowledge_search_view set schema kms_toko_jam';
  end if;

  for fn in
    select
      p.oid,
      p.proname,
      pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'toko_jam'
  loop
    target_schema := case
      when fn.proname in ('refresh_mis_summary', 'ringkasan_admin') then 'mis_toko_jam'
      when fn.proname in ('generate_no_invoice', 'batalkan_transaksi', 'edit_transaksi_items', 'buat_transaksi') then 'tps_toko_jam'
      else 'core_toko_jam'
    end;

    execute format(
      'alter function toko_jam.%I(%s) set schema %I',
      fn.proname,
      fn.args,
      target_schema
    );
  end loop;
end $$;

-- Guard pengaman: gagalkan cleanup jika masih ada tabel aktif selain legacy (notifications, alembic_version)
do $$
declare
  remaining_tables text;
begin
  select string_agg(table_name, ', ')
  into remaining_tables
  from information_schema.tables
  where table_schema = 'toko_jam'
    and table_type = 'BASE TABLE'
    and table_name not in ('notifications', 'alembic_version');

  if remaining_tables is not null then
    raise exception 'Cleanup dibatalkan! Masih ada tabel aktif di schema toko_jam: %', remaining_tables;
  end if;
end $$;

-- Hapus 2 tabel legacy/metadata yang sudah tidak digunakan
drop table if exists toko_jam.notifications cascade;
drop table if exists toko_jam.alembic_version cascade;

-- Hapus schema toko_jam lama (akan gagal otomatis jika masih ada objek tak terduga)
drop schema if exists toko_jam;

commit;

notify pgrst, 'reload schema';
