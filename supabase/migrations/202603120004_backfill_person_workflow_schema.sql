alter table public.people
  add column if not exists created_by uuid;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'people_created_by_profiles_fkey'
  ) then
    alter table public.people
      add constraint people_created_by_profiles_fkey
      foreign key (created_by) references public.profiles(id) on delete set null;
  end if;
end;
$$;

create index if not exists people_created_by_idx
  on public.people(created_by);

alter table public.person_images
  add column if not exists checksum text,
  add column if not exists width integer,
  add column if not exists height integer,
  add column if not exists mime_type text,
  add column if not exists face_detected boolean not null default false,
  add column if not exists quality_score numeric,
  add column if not exists created_by uuid,
  add column if not exists is_primary boolean not null default false,
  add column if not exists source_type text not null default 'upload';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'person_images_created_by_profiles_fkey'
  ) then
    alter table public.person_images
      add constraint person_images_created_by_profiles_fkey
      foreign key (created_by) references public.profiles(id) on delete set null;
  end if;
end;
$$;

update public.person_images
set source_type = 'upload'
where source_type is null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'person_images_source_type_check'
  ) then
    alter table public.person_images
      add constraint person_images_source_type_check
      check (source_type in ('capture', 'upload'));
  end if;
end;
$$;

create index if not exists person_images_checksum_idx
  on public.person_images(checksum);

alter table public.face_embeddings
  add column if not exists model_name text,
  add column if not exists model_version text,
  add column if not exists quality_score numeric;

update public.face_embeddings
set model_name = 'insightface'
where model_name is null;

alter table public.face_embeddings
  alter column model_name set not null;
