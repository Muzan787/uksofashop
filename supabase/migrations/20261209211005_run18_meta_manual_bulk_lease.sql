-- Run 18: per-event lease and durable-receipt index for the owner's manual
-- "Send all eligible Purchases / Delivered" buttons (Admin -> Meta).
--
-- Narrow on purpose. It takes ONLY the lease and receipt parts of the
-- not-applied Run 14 / Run 16 migrations:
--   * NO shop_settings.meta_auto_send column and NO set_meta_auto_send function,
--     so automatic sending cannot be switched on (the job reads the missing
--     column as "off");
--   * NO cron schedule.
-- It changes no existing row. Rollback:
-- supabase/not-applied/20261209211005_run18_meta_manual_bulk_lease.rollback.sql

-- One row per order+event while a send is working on it. An unreleased lease
-- (crash, timeout) expires on its own, so nothing is ever stuck.
create table if not exists public.meta_dispatch_leases (
  order_id uuid not null references public.orders(id) on delete cascade,
  kind text not null check (kind in ('purchase', 'delivered')),
  holder text not null,
  expires_at timestamptz not null,
  primary key (order_id, kind)
);

alter table public.meta_dispatch_leases enable row level security;
revoke all on public.meta_dispatch_leases from anon, authenticated;
grant select, insert, update, delete on table public.meta_dispatch_leases to service_role;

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

-- Frees only the caller's own lease.
create or replace function public.release_meta_dispatch_lease(
  p_order_id uuid, p_kind text, p_holder text
) returns boolean
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v_rows integer;
begin
  delete from public.meta_dispatch_leases
   where order_id = p_order_id and kind = p_kind and holder = p_holder;
  get diagnostics v_rows = row_count;
  return v_rows = 1;
end;
$function$;
revoke all on function public.release_meta_dispatch_lease(uuid, text, text) from public, anon, authenticated;
grant execute on function public.release_meta_dispatch_lease(uuid, text, text) to service_role;

-- Durable receipts: one 'pending' Meta attempt per order+event at a time, so
-- two senders cannot both open an attempt for the same event_id.
create unique index if not exists conversion_events_one_pending_meta
  on public.conversion_events (order_id, event_id)
  where platform = 'meta' and status = 'pending';

create index if not exists conversion_events_meta_order_created
  on public.conversion_events (order_id, created_at)
  where platform = 'meta';
create index if not exists meta_dispatch_leases_expires on public.meta_dispatch_leases (expires_at);
