-- Run 14 (NOT APPLIED). Apply after 20261208120000 and after the release that
-- contains /api/jobs/meta-conversions is live. Every 30 minutes, at :11 and
-- :41 (clear of the health check at :07). The job itself returns "skipped"
-- and sends nothing while shop_settings.meta_auto_send is false.
select cron.schedule('job-meta-conversions', '11,41 * * * *',
  $$select private.start_site_job('meta-conversions');$$);
