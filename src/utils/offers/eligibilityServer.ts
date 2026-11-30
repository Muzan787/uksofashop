// src/utils/offers/eligibilityServer.ts
//
// Run 11: which products the visitor's offer applies to, for the cards.
//
// A product card only knows its id and price. To say "£649, listed £699,
// Christmas offer −£50" it needs the same facts calculate_order_offer prices
// by: the Made-To-Order collection (a flat £50 a unit) or the legacy tier
// (ELECTRIC / ROMA / STANDARD with the £400 floor), and the manual exclusions.
// Read once on the server with the service-role client (the tiers table has
// no public policy - it is a label, not a price) and cached for five minutes.
// The database still prices every order itself; this only decides what a card
// may say, using the same rules as utils/offers/amount.ts.

import 'server-only'
import { unstable_cache } from 'next/cache'
import { createUntypedAdminClient } from '@/utils/supabase/admin'
import { MADE_TO_ORDER_SLUG } from './amount'

export type CardOfferTier = 'MADE_TO_ORDER' | 'ELECTRIC' | 'ROMA' | 'STANDARD'
export type OfferEligibility = Record<string, CardOfferTier>

const read = unstable_cache(
  async (): Promise<OfferEligibility> => {
    const db = createUntypedAdminClient()
    const [{ data: mto }, { data: products }, { data: tiers }, { data: excluded }] = await Promise.all([
      db.from('main_collections').select('id').eq('slug', MADE_TO_ORDER_SLUG).maybeSingle(),
      db.from('products').select('id, main_collection_id').eq('is_active', true),
      db.from('offer_product_tiers').select('product_id, tier'),
      db.from('offer_excluded_products').select('product_id'),
    ])
    const out: OfferEligibility = {}
    const skip = new Set(((excluded ?? []) as { product_id: string }[]).map(e => e.product_id))
    const tierOf = new Map(((tiers ?? []) as { product_id: string; tier: string }[]).map(t => [t.product_id, t.tier]))
    for (const p of (products ?? []) as { id: string; main_collection_id: string | null }[]) {
      // Same order as calculate_order_offer: a Made-To-Order product takes the
      // flat £50 whatever its tier row or exclusion says; exclusions only
      // remove a product from the legacy tier ranking.
      if (mto?.id && p.main_collection_id === mto.id) { out[p.id] = 'MADE_TO_ORDER'; continue }
      if (skip.has(p.id)) continue
      const t = tierOf.get(p.id)
      if (t === 'ELECTRIC' || t === 'ROMA' || t === 'STANDARD') out[p.id] = t
    }
    return out
  },
  ['uksofashop-offer-eligibility-v1'],
  { revalidate: 300, tags: ['offer-eligibility'] },
)

/** Never throws: no map means no card shows an offer (the safe answer). */
export async function getOfferEligibility(): Promise<OfferEligibility> {
  try {
    return await read()
  } catch (err) {
    console.error('offer eligibility read failed (cards show list prices only):', err)
    return {}
  }
}
