-- Run 16 (NOT APPLIED). Forward migration on top of 20261208120000_run14_meta_auto_send.sql.
-- Apply only after the owner approves the technical release, and only after
-- the Run 14 migration. Changes nothing by itself: meta_auto_send stays false
-- and no schedule is created.
-- Rollback: 20261209120000_run16_meta_dispatch_hardening.rollback.sql

-- 1. Explicit grants. RLS is on and anon/authenticated have nothing; the job
--    runs as service_role, which needs CRUD on the lease table to claim,
--    inspect and release (the release is a DELETE from the app).
grant select, insert, update, delete on table public.meta_dispatch_leases to service_role;

-- 2. Lease release that only frees the caller's own lease.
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

-- 3. Durable receipts. A 'pending' attempt row is written BEFORE Meta is
--    called and finalised after. One pending row per order+event at a time,
--    so two senders cannot both open an attempt for the same event_id.
create unique index if not exists conversion_events_one_pending_meta
  on public.conversion_events (order_id, event_id)
  where platform = 'meta' and status = 'pending';

-- Lookups the job makes every run.
create index if not exists conversion_events_meta_order_created
  on public.conversion_events (order_id, created_at)
  where platform = 'meta';
create index if not exists meta_dispatch_leases_expires on public.meta_dispatch_leases (expires_at);
