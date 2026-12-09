-- Rollback for 20261209120000_run16_meta_dispatch_hardening.sql.
-- Safe at any time; does not touch orders or conversion_events rows.
drop index if exists public.meta_dispatch_leases_expires;
drop index if exists public.conversion_events_meta_order_created;
drop index if exists public.conversion_events_one_pending_meta;
drop function if exists public.release_meta_dispatch_lease(uuid, text, text);
revoke select, insert, update, delete on table public.meta_dispatch_leases from service_role;
