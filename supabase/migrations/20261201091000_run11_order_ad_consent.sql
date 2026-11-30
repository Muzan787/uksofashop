-- Run 11 (LOCAL ONLY until the owner approves a release): order-scoped
-- advertising consent.
--
-- NOT APPLIED to production.
--
-- The checkout gains an optional, UNTICKED box: "Let us tell Meta about this
-- order". Ticking it is consent for one thing only: sending THIS order's
-- Purchase / OrderDelivered events to Meta's Conversions API, with hashed
-- contact details and, if the visit came from an ad, that ad's click id (held
-- in memory in the browser, never stored on the device). It sets no cookie,
-- loads no pixel and changes nothing else on the site. Leaving it unticked
-- changes nothing: the existing cookie-banner rule still decides.
--
-- One row per order, written by the service role in placeOrder only when the
-- box was ticked. No public access (RLS on, no policies).

create table if not exists public.order_ad_consent (
  order_id uuid primary key references public.orders(id) on delete cascade,
  granted boolean not null,
  -- The exact sentence the customer saw, by version (src/constants/orderAdConsent.ts).
  wording_version text not null,
  -- The ad click of the visit, only when ticked: fbclid / gclid / gbraid /
  -- wbraid, the landing path (no query) and when it landed.
  click jsonb,
  captured_at timestamptz not null default now()
);

alter table public.order_ad_consent enable row level security;

comment on table public.order_ad_consent is
  'Run 11: per-order consent from the optional checkout tick to send this order''s conversion events to Meta. Service role only.';

-- Rollback: drop table public.order_ad_consent;
