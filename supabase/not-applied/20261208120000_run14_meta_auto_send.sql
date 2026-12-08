-- Run 14 (NOT APPLIED). Automatic Meta sending: the owner switch and the lease.
-- Apply only after the owner approves the release. Applying it changes nothing
-- by itself: meta_auto_send defaults to false and no schedule is created here
-- (see 20261208120100_run14_meta_auto_send_schedule.sql).
-- Rollback: 20261208120000_run14_meta_auto_send.rollback.sql

alter table public.shop_settings
  add column if not exists meta_auto_send boolean not null default false,
  add column if not exists meta_auto_send_changed_at timestamptz,
  add column if not exists meta_auto_send_changed_by uuid;

comment on column public.shop_settings.meta_auto_send is
  'Run 14: when true, the meta-conversions job sends Ready-to-send Meta events through the same sender as the Admin Send button. Default false.';

-- One row per order+event while a run is working on it. A lease that is not
-- released (crash, timeout) simply expires, so nothing is ever stuck.
create table if not exists public.meta_dispatch_leases (
  order_id uuid not null references public.orders(id) on delete cascade,
  kind text not null check (kind in ('purchase', 'delivered')),
  holder text not null,
  expires_at timestamptz not null,
  primary key (order_id, kind)
);

alter table public.meta_dispatch_leases enable row level security;
revoke all on public.meta_dispatch_leases from anon, authenticated;

create or replace function public.claim_meta_dispatch_lease(
  p_order_id uuid, p_kind text, p_holder text, p_seconds integer
) returns boolean
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_rows integer;
begin
  if p_kind not in ('purchase', 'delivered') or p_seconds < 30 or p_seconds > 900 then
    raise exception 'BAD_LEASE';
  end if;
  insert into public.meta_dispatch_leases as l (order_id, kind, holder, expires_at)
  values (p_order_id, p_kind, p_holder, now() + make_interval(secs => p_seconds))
  on conflict (order_id, kind) do update
     set holder = excluded.holder, expires_at = excluded.expires_at
   where l.expires_at < now();
  get diagnostics v_rows = row_count;
  return v_rows = 1;
end;
$function$;

revoke all on function public.claim_meta_dispatch_lease(uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.claim_meta_dispatch_lease(uuid, text, text, integer) to service_role;

-- The Admin switch. Admins only; records who changed it and when.
create or replace function private.set_meta_auto_send(p_on boolean)
 returns boolean
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  perform private.require_admin();
  if p_on is null then raise exception 'VALUE_INVALID'; end if;
  update public.shop_settings
     set meta_auto_send = p_on, meta_auto_send_changed_at = now(), meta_auto_send_changed_by = auth.uid(),
         updated_at = now(), updated_by = auth.uid()
   where id;
  return p_on;
end;
$function$;
revoke all on function private.set_meta_auto_send(boolean) from public, anon, authenticated;
grant execute on function private.set_meta_auto_send(boolean) to authenticated;

create or replace function public.set_meta_auto_send(p_on boolean)
 returns boolean language sql security invoker set search_path to ''
as $function$ select private.set_meta_auto_send(p_on); $function$;
revoke all on function public.set_meta_auto_send(boolean) from public, anon, authenticated;
grant execute on function public.set_meta_auto_send(boolean) to authenticated;
