-- Careers, 7 Dec: the application form drops five questions and adds one.
--
-- Dropped: shifts, device, internet type, backup power, expected salary.
-- Their columns stay (nothing is lost, and they can come back), but stop
-- being required, so a form that no longer sends them can still insert.
-- Their CHECKs stay too: a NULL passes a CHECK, a bad value still does not.
--
-- Added: gender. The two openings are one male and one female agent.
-- Nullable on purpose, for the few minutes between this running and the new
-- form going live - the form still live until then sends no gender, and a
-- NOT NULL here would turn every application in that window into an error.
-- The new form and its server action require it.

alter table public.job_applications
  add column if not exists gender text
    check (gender in ('male', 'female'));

alter table public.job_applications
  alter column shifts drop not null,
  alter column device drop not null,
  alter column internet_type drop not null,
  alter column has_backup_power drop not null,
  alter column expected_salary_pkr drop not null;

grant insert (gender) on public.job_applications to anon;
