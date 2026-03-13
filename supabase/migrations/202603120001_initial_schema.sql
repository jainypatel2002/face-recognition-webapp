create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists vector with schema extensions;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  role text not null check (role in ('admin', 'operator')),
  full_name text,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.people (
  id uuid primary key default extensions.gen_random_uuid(),
  full_name text not null,
  nickname text,
  reference_code text,
  notes text,
  status text not null default 'active' check (status in ('active', 'inactive', 'archived')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists people_reference_code_unique
  on public.people(reference_code)
  where reference_code is not null;

create table if not exists public.person_images (
  id uuid primary key default extensions.gen_random_uuid(),
  person_id uuid not null references public.people(id) on delete cascade,
  storage_bucket text not null,
  storage_path text not null,
  checksum text,
  width integer,
  height integer,
  mime_type text,
  face_detected boolean not null default false,
  quality_score numeric,
  created_by uuid references public.profiles(id) on delete set null,
  is_primary boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  unique (storage_bucket, storage_path)
);

create table if not exists public.face_embeddings (
  id uuid primary key default extensions.gen_random_uuid(),
  person_id uuid not null references public.people(id) on delete cascade,
  person_image_id uuid references public.person_images(id) on delete cascade,
  embedding_vector extensions.vector(512) not null,
  model_name text not null,
  model_version text,
  quality_score numeric,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.scan_logs (
  id uuid primary key default extensions.gen_random_uuid(),
  scanned_by uuid references public.profiles(id) on delete set null,
  matched_person_id uuid references public.people(id) on delete set null,
  result_type text not null check (result_type in ('match_found', 'no_match', 'capture_invalid', 'liveness_failed')),
  confidence_score numeric,
  liveness_score numeric,
  rejection_reason text,
  capture_storage_bucket text,
  capture_storage_path text,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.enrollment_logs (
  id uuid primary key default extensions.gen_random_uuid(),
  person_id uuid references public.people(id) on delete cascade,
  action_type text not null,
  performed_by uuid references public.profiles(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.app_settings (
  id integer primary key default 1 check (id = 1),
  threshold_match numeric not null default 0.75,
  threshold_liveness numeric not null default 0.65,
  duplicate_threshold numeric not null default 0.82,
  max_image_size_mb integer not null default 6,
  min_face_size integer not null default 160,
  require_live_capture boolean not null default true,
  quality_checks_enabled boolean not null default true,
  store_scan_captures boolean not null default true,
  updated_at timestamptz not null default timezone('utc', now())
);

insert into public.app_settings (
  id,
  threshold_match,
  threshold_liveness,
  duplicate_threshold,
  max_image_size_mb,
  min_face_size,
  require_live_capture,
  quality_checks_enabled,
  store_scan_captures
)
values (1, 0.75, 0.65, 0.82, 6, 160, true, true, true)
on conflict (id) do nothing;

create index if not exists profiles_role_idx on public.profiles(role);
create index if not exists people_created_at_idx on public.people(created_at desc);
create index if not exists person_images_person_id_idx on public.person_images(person_id);
create index if not exists person_images_created_at_idx on public.person_images(created_at desc);
create index if not exists face_embeddings_person_id_idx on public.face_embeddings(person_id);
create index if not exists face_embeddings_created_at_idx on public.face_embeddings(created_at desc);
create index if not exists scan_logs_result_type_idx on public.scan_logs(result_type);
create index if not exists scan_logs_created_at_idx on public.scan_logs(created_at desc);
create index if not exists scan_logs_matched_person_id_idx on public.scan_logs(matched_person_id);
create index if not exists enrollment_logs_person_id_idx on public.enrollment_logs(person_id);
create index if not exists enrollment_logs_created_at_idx on public.enrollment_logs(created_at desc);

create index if not exists face_embeddings_embedding_ivfflat_idx
  on public.face_embeddings
  using ivfflat (embedding_vector extensions.vector_cosine_ops)
  with (lists = 100);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists people_set_updated_at on public.people;
create trigger people_set_updated_at
before update on public.people
for each row execute function public.set_updated_at();

drop trigger if exists app_settings_set_updated_at on public.app_settings;
create trigger app_settings_set_updated_at
before update on public.app_settings
for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (
    id,
    email,
    role,
    full_name,
    is_active
  )
  values (
    new.id,
    coalesce(new.email, ''),
    case
      when coalesce(new.raw_user_meta_data ->> 'role', 'operator') in ('admin', 'operator')
        then new.raw_user_meta_data ->> 'role'
      else 'operator'
    end,
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    true
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = coalesce(excluded.full_name, public.profiles.full_name);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.is_admin(check_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public, extensions
as $$
  select exists (
    select 1
    from public.profiles
    where id = check_user_id
      and role = 'admin'
      and is_active = true
  );
$$;

create or replace function public.is_active_user(check_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public, extensions
as $$
  select exists (
    select 1
    from public.profiles
    where id = check_user_id
      and is_active = true
  );
$$;

alter table public.profiles enable row level security;
alter table public.people enable row level security;
alter table public.person_images enable row level security;
alter table public.face_embeddings enable row level security;
alter table public.scan_logs enable row level security;
alter table public.enrollment_logs enable row level security;
alter table public.app_settings enable row level security;

drop policy if exists "profiles_self_select" on public.profiles;
create policy "profiles_self_select"
on public.profiles
for select
to authenticated
using (auth.uid() = id or public.is_admin());

drop policy if exists "profiles_admin_update" on public.profiles;
create policy "profiles_admin_update"
on public.profiles
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "people_authenticated_read" on public.people;
create policy "people_authenticated_read"
on public.people
for select
to authenticated
using (
  public.is_active_user()
  and (
    public.is_admin()
    or status in ('active', 'inactive')
  )
);

drop policy if exists "people_admin_write" on public.people;
create policy "people_admin_write"
on public.people
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "person_images_admin_access" on public.person_images;
create policy "person_images_admin_access"
on public.person_images
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "face_embeddings_admin_access" on public.face_embeddings;
create policy "face_embeddings_admin_access"
on public.face_embeddings
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "scan_logs_select" on public.scan_logs;
create policy "scan_logs_select"
on public.scan_logs
for select
to authenticated
using (
  public.is_admin()
  or scanned_by = auth.uid()
);

drop policy if exists "scan_logs_insert" on public.scan_logs;
create policy "scan_logs_insert"
on public.scan_logs
for insert
to authenticated
with check (
  public.is_admin()
  or scanned_by = auth.uid()
);

drop policy if exists "enrollment_logs_select" on public.enrollment_logs;
create policy "enrollment_logs_select"
on public.enrollment_logs
for select
to authenticated
using (
  public.is_admin()
  or performed_by = auth.uid()
);

drop policy if exists "enrollment_logs_admin_write" on public.enrollment_logs;
create policy "enrollment_logs_admin_write"
on public.enrollment_logs
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "app_settings_authenticated_read" on public.app_settings;
create policy "app_settings_authenticated_read"
on public.app_settings
for select
to authenticated
using (public.is_active_user());

drop policy if exists "app_settings_admin_update" on public.app_settings;
create policy "app_settings_admin_update"
on public.app_settings
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

insert into storage.buckets (id, name, public)
values
  ('person-enrollments', 'person-enrollments', false),
  ('scan-captures', 'scan-captures', false)
on conflict (id) do nothing;

drop policy if exists "storage_admin_read_enrollments" on storage.objects;
create policy "storage_admin_read_enrollments"
on storage.objects
for select
to authenticated
using (bucket_id = 'person-enrollments' and public.is_admin());

drop policy if exists "storage_admin_manage_enrollments" on storage.objects;
create policy "storage_admin_manage_enrollments"
on storage.objects
for all
to authenticated
using (bucket_id = 'person-enrollments' and public.is_admin())
with check (bucket_id = 'person-enrollments' and public.is_admin());

drop policy if exists "storage_admin_read_scans" on storage.objects;
create policy "storage_admin_read_scans"
on storage.objects
for select
to authenticated
using (bucket_id = 'scan-captures' and public.is_admin());

drop policy if exists "storage_admin_manage_scans" on storage.objects;
create policy "storage_admin_manage_scans"
on storage.objects
for all
to authenticated
using (bucket_id = 'scan-captures' and public.is_admin())
with check (bucket_id = 'scan-captures' and public.is_admin());

create or replace function public.match_face_embeddings(
  query_embedding extensions.vector(512),
  limit_count integer default 24
)
returns table (
  person_id uuid,
  person_image_id uuid,
  similarity double precision,
  full_name text,
  nickname text,
  storage_bucket text,
  storage_path text
)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select
    fe.person_id,
    fe.person_image_id,
    1 - (fe.embedding_vector OPERATOR(extensions.<=>) query_embedding) as similarity,
    p.full_name,
    p.nickname,
    pi.storage_bucket,
    pi.storage_path
  from public.face_embeddings fe
  join public.people p on p.id = fe.person_id
  left join public.person_images pi on pi.id = fe.person_image_id
  where p.status = 'active'
  order by fe.embedding_vector OPERATOR(extensions.<=>) query_embedding
  limit greatest(limit_count, 1);
$$;

create or replace function public.find_duplicate_face_embeddings(
  query_embedding extensions.vector(512),
  limit_count integer default 8,
  exclude_person uuid default null
)
returns table (
  person_id uuid,
  person_image_id uuid,
  similarity double precision,
  full_name text,
  nickname text,
  storage_bucket text,
  storage_path text
)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select
    fe.person_id,
    fe.person_image_id,
    1 - (fe.embedding_vector OPERATOR(extensions.<=>) query_embedding) as similarity,
    p.full_name,
    p.nickname,
    pi.storage_bucket,
    pi.storage_path
  from public.face_embeddings fe
  join public.people p on p.id = fe.person_id
  left join public.person_images pi on pi.id = fe.person_image_id
  where p.status in ('active', 'inactive')
    and (exclude_person is null or fe.person_id <> exclude_person)
  order by fe.embedding_vector OPERATOR(extensions.<=>) query_embedding
  limit greatest(limit_count, 1);
$$;
