-- Careers: applications for the WhatsApp Customer Support Agent role (/careers).
--
-- The form posts to a server action, which validates and then inserts with the
-- PUBLIC anon key - so the anon role is what writes here, and this policy is
-- what lets it. The anon key ships in every page, so anybody can also post to
-- this table directly and skip the form's honeypot and rate limit. That is why
-- every rule the form enforces is repeated below as a CHECK: the database is
-- the one check nobody can skip.
--
-- Anon may INSERT the applicant's own fields and nothing else: no SELECT, no
-- UPDATE, no DELETE, and no say over id, created_at or status (column grants
-- below). Admins can read through private.is_admin(); the Supabase dashboard
-- reads with the service role and sees everything regardless.

create table if not exists public.job_applications (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  status text not null default 'new'
    check (status in ('new', 'shortlisted', 'interviewed', 'hired', 'rejected')),

  full_name text not null
    check (char_length(btrim(full_name)) between 2 and 100),
  -- Stored normalised: '+' then country code and number, digits only.
  whatsapp_number text not null
    check (whatsapp_number ~ '^\+[1-9][0-9]{7,14}$'),
  city text not null
    check (char_length(btrim(city)) between 2 and 80),
  education text
    check (education is null or char_length(education) <= 200),
  english_level text not null
    check (english_level in ('basic', 'good', 'fluent')),
  experience text not null
    check (char_length(btrim(experience)) between 10 and 1000),
  shifts text[] not null
    check (
      cardinality(shifts) between 1 and 4
      and shifts <@ array['uk_morning', 'uk_evening', 'uk_night', 'weekends']::text[]
    ),
  device text not null
    check (device in ('laptop', 'phone', 'both')),
  internet_type text not null
    check (internet_type in ('fibre', 'broadband', 'mobile_data', 'other')),
  has_backup_power boolean not null,
  writing_test_reply text not null
    check (char_length(btrim(writing_test_reply)) between 20 and 1500),
  expected_salary_pkr integer not null
    check (expected_salary_pkr between 1000 and 5000000),
  -- From the day before the application (time zones) to a year after it.
  earliest_start_date date not null
    check (
      earliest_start_date >= (created_at at time zone 'Europe/London')::date - 1
      and earliest_start_date <= (created_at at time zone 'Europe/London')::date + 366
    )
);

comment on table public.job_applications is
  'Applications from /careers. Inserted by the anon role (column-limited, status forced to new); read by admins; nobody else can read.';

create index if not exists job_applications_status_created_idx
  on public.job_applications (status, created_at desc);

alter table public.job_applications enable row level security;

-- Supabase's default privileges hand anon and authenticated everything on a
-- new public table. Take it all back, then give back exactly what is needed.
revoke all on public.job_applications from public, anon, authenticated;

grant insert (
  full_name, whatsapp_number, city, education, english_level, experience,
  shifts, device, internet_type, has_backup_power, writing_test_reply,
  expected_salary_pkr, earliest_start_date
) on public.job_applications to anon;

drop policy if exists "anyone can apply" on public.job_applications;
create policy "anyone can apply" on public.job_applications
  for insert to anon
  with check (status = 'new');

grant select on public.job_applications to authenticated;
drop policy if exists "admin can read job applications" on public.job_applications;
create policy "admin can read job applications" on public.job_applications
  for select to authenticated
  using ((select private.is_admin()));
