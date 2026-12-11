-- Website access: the shop opens in the UK and Ireland only (11 Dec 2026).
--
-- src/proxy.ts decides who is abroad. The database holds two things it needs:
-- whether the restriction is switched on, and which devices an admin has
-- allowed. Both are run from Admin -> Website access.
--
-- Starts OFF, so running this changes nothing for anybody until an admin
-- presses the switch.

create table if not exists public.site_access (
  id boolean primary key default true check (id),
  uk_ireland_only boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.site_access (id) values (true) on conflict (id) do nothing;

-- A device is one browser. `code` is eight characters worked out from a
-- random token in that browser's cookie. The token itself is never stored.
create table if not exists public.allowed_devices (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[0-9A-HJKMNP-TV-Z]{8}$'),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  created_at timestamptz not null default now()
);

alter table public.site_access enable row level security;
alter table public.allowed_devices enable row level security;

-- Supabase hands anon and authenticated everything on a new public table.
-- Take it back, then give admins exactly what the screen needs.
revoke all on public.site_access, public.allowed_devices from public, anon, authenticated;

grant select on public.site_access to authenticated;
grant update (uk_ireland_only, updated_at) on public.site_access to authenticated;
drop policy if exists "admin can read site access" on public.site_access;
create policy "admin can read site access" on public.site_access
  for select to authenticated using ((select private.is_admin()));
drop policy if exists "admin can change site access" on public.site_access;
create policy "admin can change site access" on public.site_access
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

grant select, delete on public.allowed_devices to authenticated;
grant insert (code, name), update (name) on public.allowed_devices to authenticated;
drop policy if exists "admin manages allowed devices" on public.allowed_devices;
create policy "admin manages allowed devices" on public.allowed_devices
  for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- What the proxy asks, with the public key, about one device. It answers
-- yes or no and never lists anything.
create or replace function public.site_access_check(p_code text default null)
returns jsonb
language sql stable security definer
set search_path to ''
as $$
  select jsonb_build_object(
    'restricted', coalesce((select uk_ireland_only from public.site_access where id), false),
    'allowed', exists (select 1 from public.allowed_devices where code = p_code)
  );
$$;
revoke all on function public.site_access_check(text) from public;
grant execute on function public.site_access_check(text) to anon, authenticated;
