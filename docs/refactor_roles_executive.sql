-- ============================================================================
-- REFACTOR ROLES: ADD EXECUTIVE ROLE & CLEAN CANONICAL ROLES — DEWA JAM
-- ============================================================================

begin;

-- 1. Perbaiki trigger function fn_assign_personnel_id agar merujuk ke core_toko_jam.personnel
create or replace function core_toko_jam.fn_assign_personnel_id()
returns trigger
language plpgsql
as $function$
declare
  v_type text := TG_ARGV[0];
begin
  if new.personnel_id is null then
    insert into core_toko_jam.personnel (personnel_type)
    values (v_type)
    returning personnel_id into new.personnel_id;
  end if;
  return new;
end;
$function$;

-- 2. Perbarui CHECK constraint personnel_type agar mendukung 'executive'
alter table core_toko_jam.personnel
  drop constraint if exists personnel_personnel_type_check;

alter table core_toko_jam.personnel
  add constraint personnel_personnel_type_check
    check (personnel_type::text = any (array['admin', 'executive', 'manager', 'staff']::text[]));

-- 3. Buat tabel core_toko_jam.executives
create table if not exists core_toko_jam.executives (
  executive_id uuid primary key default gen_random_uuid(),
  personnel_id uuid not null unique references core_toko_jam.personnel(personnel_id),
  username character varying not null unique,
  password_hash text,
  nama character varying not null,
  created_at timestamp with time zone not null default now()
);

drop trigger if exists trg_executives_personnel on core_toko_jam.executives;
create trigger trg_executives_personnel
before insert on core_toko_jam.executives
for each row
execute function core_toko_jam.fn_assign_personnel_id('executive');

-- 4. Grant PostgREST untuk tabel baru
grant all on table core_toko_jam.executives to service_role;
grant select on table core_toko_jam.executives to authenticated;

-- 5. Perbarui CHECK constraint target_role pada iss_toko_jam.iss_es_domains agar mendukung role kanonis
alter table iss_toko_jam.iss_es_domains
  drop constraint if exists iss_es_domains_target_role_check;

alter table iss_toko_jam.iss_es_domains
  add constraint iss_es_domains_target_role_check
    check (target_role::text = any (array[
      'customer',
      'staf_operasional',
      'staf_gudang',
      'manager',
      'executive',
      'kasir',
      'gudang'
    ]::text[]));

-- Migrasi target_role lama di iss_es_domains ke role kanonis
update iss_toko_jam.iss_es_domains set target_role = 'staf_operasional' where target_role = 'kasir';
update iss_toko_jam.iss_es_domains set target_role = 'staf_gudang' where target_role = 'gudang';

-- Perketat kembali constraint ke 5 target_role kanonis
alter table iss_toko_jam.iss_es_domains
  drop constraint if exists iss_es_domains_target_role_check;

alter table iss_toko_jam.iss_es_domains
  add constraint iss_es_domains_target_role_check
    check (target_role::text = any (array[
      'customer',
      'staf_operasional',
      'staf_gudang',
      'manager',
      'executive'
    ]::text[]));

commit;

notify pgrst, 'reload schema';
