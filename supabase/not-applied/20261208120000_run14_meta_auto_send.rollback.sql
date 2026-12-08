-- Rollback for Run 14 automatic Meta sending. Safe at any time.
-- 1. Stop the schedule (if it was applied).
select cron.unschedule('job-meta-conversions')
 where exists (select 1 from cron.job where jobname = 'job-meta-conversions');
-- 2. Remove the switch and lease functions and the lease table.
drop function if exists public.set_meta_auto_send(boolean);
drop function if exists private.set_meta_auto_send(boolean);
drop function if exists public.claim_meta_dispatch_lease(uuid, text, text, integer);
drop table if exists public.meta_dispatch_leases;
-- 3. Remove the switch columns. (Turning the switch off in Admin is enough to
--    stop sending; dropping the columns is only for a full code rollback.)
alter table public.shop_settings
  drop column if exists meta_auto_send_changed_by,
  drop column if exists meta_auto_send_changed_at,
  drop column if exists meta_auto_send;
-- conversion_events rows written by automatic sends are NOT deleted: they are
-- the record of what Meta received.
