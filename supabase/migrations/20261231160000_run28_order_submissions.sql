-- Run 28 (31 Dec 2026): one press of "Place order" can only ever make one order.
--
-- The browser sends a random key with the order. If the same key comes again
-- (the reply was lost, the page was refreshed, two taps got through), the order
-- already placed is returned and nothing new is saved.
--
-- Additive: place_order is not changed, and the site keeps working without
-- this function. Undo:
--   drop function public.place_order_once(uuid, text, text, text, text, text, jsonb, numeric, integer, boolean, boolean, boolean, text, uuid, integer, date);
--   drop table private.order_submissions;

create table if not exists private.order_submissions (
  submission_key uuid primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  result jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists order_submissions_order_id_idx on private.order_submissions (order_id);
alter table private.order_submissions enable row level security;
revoke all on table private.order_submissions from public, anon, authenticated;
comment on table private.order_submissions is
  'Run 28: the key each website order was sent with, so a repeated send returns the same order.';

create or replace function public.place_order_once(
  p_key uuid,
  p_customer_name text,
  p_customer_email text,
  p_customer_phone text,
  p_shipping_address text,
  p_special_instructions text,
  p_items jsonb,
  p_expected_total numeric,
  p_delivery_floor integer default 0,
  p_delivery_has_lift boolean default false,
  p_wants_assembly boolean default false,
  p_wants_sofa_removal boolean default false,
  p_promotion_code text default null,
  p_offer_entitlement_token uuid default null,
  p_sofa_removal_seats integer default null,
  p_preferred_delivery_date date default null
)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_result jsonb;
begin
  if p_key is null then
    raise exception 'MISSING_SUBMISSION_KEY' using errcode = 'check_violation';
  end if;
  -- Two sends of one key wait for each other; other orders are not held up.
  perform pg_advisory_xact_lock(hashtextextended('order-submission:' || p_key::text, 0));
  select s.result into v_result from private.order_submissions s where s.submission_key = p_key;
  if found then
    return v_result || jsonb_build_object('replayed', true);
  end if;
  -- A refusal raises here, so nothing is remembered and the shopper can try again.
  v_result := public.place_order(
    p_customer_name => p_customer_name,
    p_customer_email => p_customer_email,
    p_customer_phone => p_customer_phone,
    p_shipping_address => p_shipping_address,
    p_special_instructions => p_special_instructions,
    p_items => p_items,
    p_expected_total => p_expected_total,
    p_delivery_floor => p_delivery_floor,
    p_delivery_has_lift => p_delivery_has_lift,
    p_wants_assembly => p_wants_assembly,
    p_wants_sofa_removal => p_wants_sofa_removal,
    p_promotion_code => p_promotion_code,
    p_offer_entitlement_token => p_offer_entitlement_token,
    p_sofa_removal_seats => p_sofa_removal_seats,
    p_preferred_delivery_date => p_preferred_delivery_date
  );
  insert into private.order_submissions (submission_key, order_id, result)
  values (p_key, (v_result->>'id')::uuid, v_result);
  return v_result || jsonb_build_object('replayed', false);
end;
$function$;
revoke all on function public.place_order_once(uuid, text, text, text, text, text, jsonb, numeric, integer, boolean, boolean, boolean, text, uuid, integer, date) from public, anon, authenticated;
grant execute on function public.place_order_once(uuid, text, text, text, text, text, jsonb, numeric, integer, boolean, boolean, boolean, text, uuid, integer, date) to service_role;
