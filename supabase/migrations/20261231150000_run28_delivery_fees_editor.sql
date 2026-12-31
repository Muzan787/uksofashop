-- Staff can change the distance delivery fees from Settings (Run 28, 31 Dec 2026).
--
-- Until now a change to delivery_distance_fees was made by hand in Supabase.
-- save_delivery_fees() replaces one area (the districts sharing a region and a
-- charge) in one go, checks it, and keeps what it was before and after.
--
-- Additive only: no fee is changed here, the table and its rules are as they
-- were, and place_order and the checkout read it exactly as before.
-- To undo: drop function public.save_delivery_fees(jsonb); drop function
-- private.save_delivery_fees(jsonb); drop table public.delivery_fee_changes;

create table if not exists public.delivery_fee_changes (
  id bigint generated always as identity primary key,
  changed_at timestamptz not null default now(),
  changed_by uuid references auth.users (id) on delete set null,
  before jsonb,
  after jsonb
);
comment on table public.delivery_fee_changes is
  'One line per change to the distance delivery fees. Written only by save_delivery_fees().';
create index if not exists delivery_fee_changes_changed_by_idx on public.delivery_fee_changes (changed_by);

alter table public.delivery_fee_changes enable row level security;
-- Supabase hands anon and authenticated everything on a new public table.
revoke all on public.delivery_fee_changes from public, anon, authenticated;
grant select on public.delivery_fee_changes to authenticated;
-- The server reads it too (Home, Workstation). Read only: rows are written by the function alone.
grant select on public.delivery_fee_changes to service_role;
drop policy if exists "admins read delivery fee changes" on public.delivery_fee_changes;
create policy "admins read delivery fee changes" on public.delivery_fee_changes
  for select to authenticated using ((select private.is_admin()));

-- p: { from: { region, fee } or null for a new area, region, fee, outcodes: [] }.
-- An area saved with no districts left is removed: they become free delivery.
create or replace function private.save_delivery_fees(p jsonb)
returns jsonb
language plpgsql security definer
set search_path to ''
as $$
declare
  v_region text := btrim(coalesce(p ->> 'region', ''));
  v_from_region text := p #>> '{from,region}';
  v_from_fee numeric;
  v_fee numeric;
  v_codes text[];
  v_bad text;
  v_before jsonb;
  v_after jsonb;
begin
  perform private.require_admin();
  if jsonb_typeof(p -> 'outcodes') is distinct from 'array' or jsonb_array_length(p -> 'outcodes') > 500 then
    raise exception 'BAD_CODES';
  end if;
  select coalesce(array_agg(distinct upper(btrim(c))), '{}') into v_codes
    from jsonb_array_elements_text(p -> 'outcodes') c where btrim(c) <> '';
  select string_agg(c, ' ') into v_bad from unnest(v_codes) c where c !~ '^[A-Z]{1,2}[0-9][A-Z0-9]?$';
  if v_bad is not null then raise exception 'BAD_CODE' using detail = v_bad; end if;

  -- One change at a time, so two people can't each save half of an area.
  lock table public.delivery_distance_fees in share row exclusive mode;

  if v_from_region is not null then
    v_from_fee := (p #>> '{from,fee}')::numeric;
    select jsonb_build_object('region', v_from_region, 'fee', v_from_fee, 'outcodes', jsonb_agg(outcode order by outcode))
      into v_before from public.delivery_distance_fees
     where region = v_from_region and fee = v_from_fee having count(*) > 0;
    if v_before is null then raise exception 'AREA_CHANGED'; end if;
  end if;

  if cardinality(v_codes) = 0 then
    if v_before is null then raise exception 'NO_CODES'; end if;
  else
    if char_length(v_region) not between 2 and 60 then raise exception 'BAD_REGION'; end if;
    if jsonb_typeof(p -> 'fee') is distinct from 'number' then raise exception 'BAD_FEE'; end if;
    v_fee := (p ->> 'fee')::numeric;
    if v_fee <= 0 or v_fee > 100 or v_fee <> round(v_fee, 2) then raise exception 'BAD_FEE'; end if;
    if (v_from_region is distinct from v_region or v_from_fee is distinct from v_fee)
       and exists (select 1 from public.delivery_distance_fees where region = v_region and fee = v_fee) then
      raise exception 'AREA_EXISTS';
    end if;
    select string_agg(outcode, ' ' order by outcode) into v_bad from public.delivery_distance_fees
     where outcode = any (v_codes) and (v_from_region is null or region <> v_from_region or fee <> v_from_fee);
    if v_bad is not null then raise exception 'CODE_ELSEWHERE' using detail = v_bad; end if;
    v_after := jsonb_build_object('region', v_region, 'fee', v_fee, 'outcodes', to_jsonb(v_codes));
  end if;

  if v_before is not null and v_after is not null
     and v_from_region = v_region and v_from_fee = v_fee
     and (v_before -> 'outcodes') @> (v_after -> 'outcodes') and (v_after -> 'outcodes') @> (v_before -> 'outcodes') then
    return jsonb_build_object('changed', false);
  end if;

  if v_before is not null then
    delete from public.delivery_distance_fees
     where region = v_from_region and fee = v_from_fee and not (outcode = any (v_codes));
  end if;
  if v_after is not null then
    -- A district that stays keeps its mileage.
    insert into public.delivery_distance_fees as f (outcode, fee, region)
    select c, v_fee, v_region from unnest(v_codes) c
    on conflict (outcode) do update set fee = excluded.fee, region = excluded.region, updated_at = now()
     where f.fee is distinct from excluded.fee or f.region is distinct from excluded.region;
  end if;
  insert into public.delivery_fee_changes (changed_by, before, after) values ((select auth.uid()), v_before, v_after);
  return jsonb_build_object('changed', true);
end;
$$;
revoke all on function private.save_delivery_fees(jsonb) from public, anon, authenticated;
grant execute on function private.save_delivery_fees(jsonb) to authenticated;

create or replace function public.save_delivery_fees(p jsonb)
returns jsonb
language sql security invoker
set search_path to ''
as $$ select private.save_delivery_fees(p); $$;
revoke all on function public.save_delivery_fees(jsonb) from public, anon, authenticated;
grant execute on function public.save_delivery_fees(jsonb) to authenticated;
