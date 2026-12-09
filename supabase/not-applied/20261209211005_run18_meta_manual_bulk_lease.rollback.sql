-- Rollback for 20261209211005_run18_meta_manual_bulk_lease.sql.
-- Removes only what that migration added. conversion_events rows (the Meta
-- receipts) are never touched; only two indexes on that table are dropped.
-- After rollback the bulk buttons send nothing (no lease = never send); the
-- single Send buttons keep working exactly as before Run 18.
drop index if exists public.meta_dispatch_leases_expires;
drop index if exists public.conversion_events_meta_order_created;
drop index if exists public.conversion_events_one_pending_meta;
drop function if exists public.release_meta_dispatch_lease(uuid, text, text);
drop function if exists public.claim_meta_dispatch_lease(uuid, text, text, integer);
drop table if exists public.meta_dispatch_leases;
