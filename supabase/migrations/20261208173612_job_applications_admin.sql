-- Careers, 8 Dec: Admin -> Job applications.
--
-- Until now an admin could only read applications. This lets an admin keep a
-- private note on one and delete one for good (the screen asks first).
-- Nothing the applicant sent can be changed: the UPDATE grant covers the
-- note and no other column. Applications have no stages on the screen (his
-- call, 8 Dec), so status is not granted either and stays 'new'.
--
-- Anon is untouched: insert-only, no reads, no updates, no deletes. A
-- signed-in customer still gets nothing - every policy here asks
-- private.is_admin().

alter table public.job_applications
  add column if not exists admin_note text
    check (admin_note is null or char_length(admin_note) <= 2000);

grant update (admin_note) on public.job_applications to authenticated;
drop policy if exists "admin can update job applications" on public.job_applications;
create policy "admin can update job applications" on public.job_applications
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

grant delete on public.job_applications to authenticated;
drop policy if exists "admin can delete job applications" on public.job_applications;
create policy "admin can delete job applications" on public.job_applications
  for delete to authenticated
  using ((select private.is_admin()));
