alter table public.profiles
  alter column role set default 'operator';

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
    'operator',
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    true
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = coalesce(excluded.full_name, public.profiles.full_name);

  return new;
end;
$$;
