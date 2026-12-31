-- Staff verification of an order (Run 28, 31 Dec 2026).
--
-- A customer can confirm an order alone, on the link in their WhatsApp or
-- email. This records that a member of staff then spoke to them. It is its own
-- table, never a column on orders, so recording it cannot touch the order, its
-- history of status changes, its totals, or what is sent to OrderFlow.
--
-- Additive only: nothing existing is changed and no past order is marked.
-- To undo: drop function public.verify_order(uuid); drop function
-- private.verify_order(uuid); drop table public.order_verifications;

create table if not exists public.order_verifications (
  order_id uuid primary key references public.orders (id) on delete cascade,
  verified_at timestamptz not null default now(),
  verified_by uuid references auth.users (id) on delete set null
);
comment on table public.order_verifications is
  'Staff spoke to the customer and the order is right. Written only by verify_order().';
create index if not exists order_verifications_verified_by_idx on public.order_verifications (verified_by);

alter table public.order_verifications enable row level security;
-- Supabase hands anon and authenticated everything on a new public table.
revoke all on public.order_verifications from public, anon, authenticated;
grant select on public.order_verifications to authenticated;
-- The server reads it too (Home, Workstation). Read only: rows are written by the function alone.
grant select on public.order_verifications to service_role;
drop policy if exists "admins read order verifications" on public.order_verifications;
create policy "admins read order verifications" on public.order_verifications
  for select to authenticated using ((select private.is_admin()));

create or replace function private.verify_order(p_order_id uuid)
returns jsonb
language plpgsql security definer
set search_path to ''
as $$
declare
  v_status text;
  v_at timestamptz;
begin
  perform private.require_admin();
  select status into v_status from public.orders where id = p_order_id;
  if not found then raise exception 'NOT_FOUND'; end if;
  if v_status is distinct from 'confirmed' and v_status is distinct from 'delivered' then
    raise exception 'NOT_CONFIRMED';
  end if;

  -- The first record stands: pressing twice, or two people at once, changes nothing.
  insert into public.order_verifications (order_id, verified_by)
  values (p_order_id, (select auth.uid()))
  on conflict (order_id) do nothing
  returning verified_at into v_at;

  if v_at is null then
    return jsonb_build_object('already', true);
  end if;
  insert into public.order_events (order_id, kind, staff_id, note)
  values (p_order_id, 'note', (select auth.uid()), 'Verified: staff spoke to the customer and the order is right.');
  return jsonb_build_object('already', false, 'verified_at', v_at);
end;
$$;
revoke all on function private.verify_order(uuid) from public, anon, authenticated;
grant execute on function private.verify_order(uuid) to authenticated;

create or replace function public.verify_order(p_order_id uuid)
returns jsonb
language sql security invoker
set search_path to ''
as $$ select private.verify_order(p_order_id); $$;
revoke all on function public.verify_order(uuid) from public, anon, authenticated;
grant execute on function public.verify_order(uuid) to authenticated;
