-- Run 11: Christmas / New Year offer renewal and the NEWYEAR spelling.
--
-- APPLIED to production on 30 Nov 2026 (migration run11_season_renewal), after
-- the owner approved the release. Tested first in the local PGlite database
-- (02_work/local-db, tests/offer.test.mjs) against the production function
-- body, which was checked identical (md5) immediately before applying.
--
-- What changes
--   1. NEWYEAR becomes a fourth spelling of the same offer (like CHRISTMAS and
--      BLACKFRIDAY). calculate_order_offer prices from the visitor's window and
--      the product's tier, never from the typed code, so no stacking is possible:
--      one code per order, one discount.
--   2. shop_settings.offer_renewal_until: while now() is before it, a visitor
--      whose 14-day window has ENDED gets a fresh 14-day window on their next
--      visit (owner rule 14). NULL turns renewal off and restores the fixed,
--      one-time window exactly as before. Set to 1 Feb 2027 00:00 UK (GMT), so
--      the last day a new window can start is Saturday 31 January 2027.
--   3. issue_paid_offer_entitlement gains that one branch. Every other branch
--      (new visitor, open window, generation relaunch, offer switched off,
--      revoked windows) is unchanged, line for line.
--
-- Rollback: update public.shop_settings set offer_renewal_until = null;
--           (and, if wanted, update public.offer_codes set is_active = false where code = 'NEWYEAR';)

insert into public.offer_codes (code, label, is_active)
values ('NEWYEAR', 'Seasonal spelling of SOFAEXTRA: same offer, one discount', true)
on conflict (code) do nothing;

alter table public.shop_settings
  add column if not exists offer_renewal_until timestamptz;

comment on column public.shop_settings.offer_renewal_until is
  'Run 11: before this moment an ended (not revoked) offer window is renewed for another offer_window_hours on the visitor''s next visit. NULL = no renewal (fixed one-time window).';

update public.shop_settings set offer_renewal_until = timestamptz '2027-02-01 00:00:00+00';

CREATE OR REPLACE FUNCTION public.issue_paid_offer_entitlement(p_visitor_id uuid, p_source text, p_arrival_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_now timestamptz := now();
  v_row public.offer_entitlements%rowtype;
  v_s public.shop_settings%rowtype;
  v_gen text;
  v_hours integer;
begin
  if p_visitor_id is null then
    raise exception 'VISITOR_REQUIRED' using errcode = 'check_violation';
  end if;

  if p_source is null or p_source <> all (array[
    'google_ads'::text,
    'meta_ads'::text,
    'meta_catalog'::text,
    'site_visit'::text
  ]) then
    raise exception 'INVALID_OFFER_SOURCE' using errcode = 'check_violation';
  end if;

  select * into v_s from public.shop_settings limit 1;
  v_gen := v_s.offer_generation;
  v_hours := coalesce(v_s.offer_window_hours, 336);

  if not coalesce(v_s.offer_enabled, true) then
    select * into v_row from public.offer_entitlements where visitor_id = p_visitor_id;
    if found then
      return jsonb_build_object(
        'token', v_row.token, 'source', v_row.source, 'started_at', v_row.started_at,
        'expires_at', v_row.expires_at, 'revoked', v_row.revoked_at is not null
      );
    end if;
    return jsonb_build_object(
      'token', gen_random_uuid(), 'source', p_source, 'started_at', v_now,
      'expires_at', v_now, 'revoked', true
    );
  end if;

  insert into public.offer_entitlements (
    token, visitor_id, source, qualifying_arrival_id,
    started_at, expires_at, revoked_at, updated_at, generation
  )
  values (
    gen_random_uuid(), p_visitor_id, p_source, p_arrival_id,
    v_now, v_now + make_interval(hours => v_hours), null, v_now, v_gen
  )
  on conflict (visitor_id) do nothing
  returning * into v_row;

  if not found then
    select * into v_row from public.offer_entitlements where visitor_id = p_visitor_id for update;

    if v_row.revoked_at is null and v_gen is not null and v_row.generation is distinct from v_gen then
      insert into private.offer_entitlement_history (
        visitor_id, previous_token_hash, previous_source, previous_qualifying_arrival_id,
        previous_started_at, previous_expires_at, previous_generation, new_generation, reason
      ) values (
        v_row.visitor_id, md5(v_row.token::text), v_row.source, v_row.qualifying_arrival_id,
        v_row.started_at, v_row.expires_at, v_row.generation, v_gen,
        case when v_row.expires_at > v_now then 'relaunch_regrant_from_open_window' else 'relaunch_regrant_from_ended_window' end
      );
      update public.offer_entitlements
         set token = gen_random_uuid(),
             source = p_source,
             qualifying_arrival_id = p_arrival_id,
             started_at = v_now,
             expires_at = v_now + make_interval(hours => v_hours),
             generation = v_gen,
             updated_at = v_now
       where visitor_id = p_visitor_id
      returning * into v_row;
    elsif v_row.revoked_at is null and v_row.expires_at > v_now then
      update public.offer_entitlements
         set source = case
               when v_row.source = 'meta_ads' or p_source = 'meta_ads' then 'meta_ads'
               when v_row.source = 'google_ads' or p_source = 'google_ads' then 'google_ads'
               when v_row.source = 'meta_catalog' or p_source = 'meta_catalog' then 'meta_catalog'
               else 'site_visit' end,
             qualifying_arrival_id = case
               when v_row.source = 'meta_ads'
                 or (v_row.source = 'google_ads' and p_source in ('meta_catalog', 'site_visit'))
                 or (v_row.source = 'meta_catalog' and p_source = 'site_visit')
                 then v_row.qualifying_arrival_id
               when p_source = 'meta_ads'
                 or (p_source = 'google_ads' and v_row.source in ('meta_catalog', 'site_visit'))
                 or (p_source = 'meta_catalog' and v_row.source = 'site_visit')
                 then p_arrival_id
               else coalesce(v_row.qualifying_arrival_id, p_arrival_id) end,
             updated_at = v_now
       where visitor_id = p_visitor_id
      returning * into v_row;
    -- Run 11: the season renewal. An ended, never-revoked window opens again
    -- for another full window on the next visit, while renewal is switched on.
    elsif v_row.revoked_at is null
          and v_row.expires_at <= v_now
          and v_s.offer_renewal_until is not null
          and v_now < v_s.offer_renewal_until then
      insert into private.offer_entitlement_history (
        visitor_id, previous_token_hash, previous_source, previous_qualifying_arrival_id,
        previous_started_at, previous_expires_at, previous_generation, new_generation, reason
      ) values (
        v_row.visitor_id, md5(v_row.token::text), v_row.source, v_row.qualifying_arrival_id,
        v_row.started_at, v_row.expires_at, v_row.generation, v_row.generation,
        'season_renewal'
      );
      update public.offer_entitlements
         set token = gen_random_uuid(),
             source = p_source,
             qualifying_arrival_id = p_arrival_id,
             started_at = v_now,
             expires_at = v_now + make_interval(hours => v_hours),
             updated_at = v_now
       where visitor_id = p_visitor_id
      returning * into v_row;
    end if;
  end if;

  return jsonb_build_object(
    'token', v_row.token,
    'source', v_row.source,
    'started_at', v_row.started_at,
    'expires_at', v_row.expires_at,
    'revoked', v_row.revoked_at is not null
  );
end;
$function$;
