'use server'

import { cookies } from 'next/headers'
import { z } from 'zod'
import { createAdminClient } from '@/utils/supabase/admin'
import type { CartItem } from '@/app/actions/checkout'
import type { OfferQuote, OfferQuoteResult, OfferTier, OfferSource } from '@/types/offers'
import { OFFER_ENTITLEMENT_COOKIE, isOfferCode } from '@/utils/offers/constants'
import { windowLabel } from '@/utils/offers/deadline'
import { getShopSettings } from '@/utils/shopSettingsServer'
import { splitOfferAcrossLines, type SplitLine } from '@/utils/offers/lineSplit'

const itemsSchema = z.array(z.object({
  variant_id: z.string().uuid(),
  quantity: z.number().int().min(1).max(99),
  fabric_id: z.string().uuid().nullish(),
  addon_ids: z.array(z.string().uuid()).max(20).nullish(),
})).min(1, 'Your cart is empty.')

const tokenSchema = z.string().uuid()

function asTier(value: unknown): OfferTier | null {
  return value === 'ELECTRIC' || value === 'ROMA' || value === 'STANDARD' || value === 'EXCLUDED' || value === 'MADE_TO_ORDER'
    ? value
    : null
}

function asSource(value: unknown): OfferSource | null {
  return value === 'manual_code' || value === 'paid_entitlement' ? value : null
}

/**
 * Ask the database for the current authoritative basket offer. The caller may
 * supply the customer-facing code - valid only inside the visitor's own
 * 14-day window - but never a paid entitlement token, tier or amount. The opaque Phase C bearer is read only from the HttpOnly
 * first-party cookie on this server action and is revalidated by PostgreSQL.
 */
export async function quoteOffer(
  cartItems: CartItem[],
  promotionCode: string | null = null,
): Promise<OfferQuoteResult> {
  const validatedItems = itemsSchema.safeParse(cartItems)
  if (!validatedItems.success) {
    return { error: validatedItems.error.issues[0]?.message ?? 'Your cart is not valid.' }
  }

  const jar = await cookies()
  const parsedToken = tokenSchema.safeParse(jar.get(OFFER_ENTITLEMENT_COOKIE)?.value)
  const admin = createAdminClient()
  const { data, error } = await admin.rpc('calculate_order_offer', {
    p_items: validatedItems.data.map(item => ({
      variant_id: item.variant_id,
      quantity: item.quantity,
      fabric_id: item.fabric_id ?? null,
      addon_ids: item.addon_ids ?? [],
    })),
    p_promotion_code: promotionCode,
    p_offer_entitlement_token: parsedToken.success ? parsedToken.data : null,
  })

  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    console.error('Offer quote failed:', error)
    const message = error?.message ?? ''
    if (message.includes('UNAVAILABLE_ADDON')) {
      return { error: 'One of the extras on an item in your basket has changed. Please add that item again.' }
    }
    if (message.includes('UNAVAILABLE_ITEMS')) {
      return { error: 'One of the items in your basket is no longer available.' }
    }
    if (message.includes('EMPTY_CART')) {
      return { error: 'Your cart is empty.' }
    }
    return { error: 'We could not check that offer. Please try again.' }
  }

  const raw = data as Record<string, unknown>
  const codeValid = raw.code_valid === true
  const entitlementValid = raw.entitlement_valid === true
  const normalizedCode = codeValid && typeof raw.normalized_code === 'string' ? raw.normalized_code : null
  const discountAmount = Number(raw.discount_amount ?? 0)
  const discountTier = asTier(raw.discount_tier)
  const offerSource = asSource(raw.offer_source)
  const itemsSubtotal = Number(raw.items_subtotal ?? 0)
  const valid = codeValid || entitlementValid

  let message = ''
  if (promotionCode?.trim() && !codeValid) {
    // The code is real but belongs to a window: it works only while the
    // visitor's own window is open. Say that, rather than "not recognised",
    // to someone who saw it on the site and is entitled to know why.
    message = isOfferCode(promotionCode)
      ? `Your code works for ${windowLabel((await getShopSettings()).offerWindowHours)} from your first visit, in the browser you visited on. It has ended, or isn't active here.`
      : 'Offer code not recognised.'
  } else if (!valid) {
    message = ''
  } else if (discountAmount > 0) {
    message = offerSource === 'paid_entitlement'
      ? `Online offer applied · £${discountAmount.toFixed(0)} off`
      : `${normalizedCode ?? 'Offer'} applied · £${discountAmount.toFixed(0)} off`
  } else {
    message = offerSource === 'paid_entitlement'
      ? 'Your online offer is active. No extra cash discount applies to this basket.'
      : `${normalizedCode ?? 'Offer'} is recognised. No extra cash discount applies to this basket.`
  }

  // Run 11: where each pound of the discount came from, per basket line.
  let lineDiscounts: number[] | null = null
  if (entitlementValid && discountAmount > 0) {
    try {
      lineDiscounts = await splitForBasket(admin, validatedItems.data, {
        madeToOrderDiscount: Number(raw.made_to_order_discount ?? 0),
        otherDiscount: Number(raw.other_discount ?? 0),
        totalDiscount: discountAmount,
      })
    } catch (err) {
      console.error('Offer line split failed (basket shows the total saving only):', err)
    }
  }

  const quote: OfferQuote = {
    lineDiscounts,
    valid,
    codeValid,
    normalizedCode,
    discountAmount: Number.isFinite(discountAmount) ? Math.max(0, discountAmount) : 0,
    discountTier,
    offerSource,
    itemsSubtotal: Number.isFinite(itemsSubtotal) ? Math.max(0, itemsSubtotal) : 0,
    message,
  }

  return { success: true, quote }
}

type AdminClient = ReturnType<typeof createAdminClient>

/**
 * Reads what the split needs (prices, collection, tier, exclusion) with the
 * same client that priced the order, then shares the database's figures out.
 * Addon prices are left out of the unit: they only raise a line, and the MTO
 * share is £50 a unit on any sofa that costs more than £50.
 */
async function splitForBasket(
  admin: AdminClient,
  items: { variant_id: string; quantity: number }[],
  figures: { madeToOrderDiscount: number; otherDiscount: number; totalDiscount: number },
): Promise<number[] | null> {
  const ids = [...new Set(items.map(i => i.variant_id))]
  const { data: variants, error } = await admin
    .from('product_variants')
    .select('id, product_id, price_adjustment, products ( base_price, main_collection_id )')
    .in('id', ids)
  if (error || !variants) return null
  const productIds = [...new Set(variants.map(v => v.product_id))]
  const [{ data: mto }, { data: tiers }, { data: excluded }, settings] = await Promise.all([
    admin.from('main_collections').select('id').eq('slug', 'made-to-order-sofas').maybeSingle(),
    admin.from('offer_product_tiers').select('product_id, tier').in('product_id', productIds),
    admin.from('offer_excluded_products').select('product_id').in('product_id', productIds),
    getShopSettings(),
  ])
  const byId = new Map(variants.map(v => [v.id, v]))
  const tierOf = new Map((tiers ?? []).map(t => [t.product_id, t.tier]))
  const excludedSet = new Set((excluded ?? []).map(e => e.product_id))
  const lines: SplitLine[] = []
  for (const item of items) {
    const v = byId.get(item.variant_id)
    const product = v && (Array.isArray(v.products) ? v.products[0] : v.products)
    if (!v || !product) return null
    const tier = tierOf.get(v.product_id)
    lines.push({
      quantity: item.quantity,
      unit: Number(product.base_price) + Number(v.price_adjustment ?? 0),
      madeToOrder: Boolean(mto?.id) && product.main_collection_id === mto?.id,
      tier: tier === 'ELECTRIC' || tier === 'ROMA' || tier === 'STANDARD' || tier === 'EXCLUDED' ? tier : null,
      excluded: excludedSet.has(v.product_id),
    })
  }
  return splitOfferAcrossLines({ lines, ...figures, minPrice: settings.offerMinPrice ?? 400 })
}
