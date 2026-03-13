-- Replace the email below after the first admin account exists in auth.users.
-- This upserts the matching public.profiles row and promotes it to admin.

insert into public.profiles (
  id,
  email,
  role,
  full_name,
  is_active
)
select
  u.id,
  coalesce(u.email, ''),
  'admin',
  nullif(u.raw_user_meta_data ->> 'full_name', ''),
  true
from auth.users u
where u.email = 'admin@example.com'
on conflict (id) do update
set email = excluded.email,
    role = 'admin',
    full_name = coalesce(excluded.full_name, public.profiles.full_name),
    is_active = true;
