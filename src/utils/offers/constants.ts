export const OFFER_ENTITLEMENT_COOKIE = 'uksofashop_offer'
/**
 * How long a visitor's offer runs, from their first visit (every visitor
 * since 2026-10-12; only ad visitors before that).
 * Fixed: a later click does not extend it, and once it ends it does not come
 * back. The database sets it (issue_paid_offer_entitlement) from
 * shop_settings.offer_window_hours, which Admin -> Settings changes; this is
 * the default, and the copy reads the live figure through getShopSettings().
 */
export const OFFER_WINDOW_HOURS = 336
/**
 * The visitor's own code. It works only while their window is open - the
 * database refuses it otherwise - so it is never "passed on".
 */
export const OFFER_PUBLIC_CODE = 'SOFAEXTRA'
/**
 * Seasonal spellings of the SAME offer (migration 20261115100000). The
 * database prices the discount from the visitor's window and the sofa's tier,
 * never from the typed code, so an alias is only a label: it adds no second
 * discount and no second window. The shop still displays SOFAEXTRA.
 */
export const OFFER_ALIAS_CODES = ['BLACKFRIDAY', 'CHRISTMAS', 'NEWYEAR'] as const // NEWYEAR: Run 11 migration 20261201090000
/** True for the displayed code and its seasonal spellings, whatever the case or spaces. */
export function isOfferCode(value: string | null | undefined): boolean {
  const code = (value ?? '').trim().toUpperCase()
  return code === OFFER_PUBLIC_CODE || (OFFER_ALIAS_CODES as readonly string[]).includes(code)
}

export type PaidOfferSource = 'google_ads' | 'meta_ads' | 'meta_catalog'
/**
 * Where a visitor's offer window came from. Every visitor has had one since
 * 2026-10-12: 'site_visit' is anyone not from an ad. A paid source outranks
 * it if the same visitor later arrives from an ad, without moving the deadline.
 */
export type OfferSource = PaidOfferSource | 'site_visit'

/**
 * What each tier is worth, in pounds, FOR DISPLAY ONLY.
 *
 * The database function calculate_order_offer is the authority and prices
 * every order itself; these numbers exist so the product page can say
 * "£30 off this sofa" rather than "extra savings on selected sofas". If the
 * two ever disagree the strip shows the wrong figure and the checkout charges
 * the right one.
 *
 * Since admin upgrade M1 (2026-10-15) both read shop_settings, which Admin ->
 * Settings changes, and the shop takes the live figures from
 * getShopSettings()/useShopSettings(). These are the defaults (the same as
 * DEFAULT_SHOP_SETTINGS.tierAmounts) and the list of tiers.
 */
export const OFFER_TIER_AMOUNTS: Record<'ELECTRIC' | 'ROMA' | 'STANDARD' | 'EXCLUDED', number> = {
  ELECTRIC: 50,
  ROMA: 30,
  STANDARD: 20,
  EXCLUDED: 0,
}

/**
 * Dispatched on window to open the offer sheet (components/Offer/OfferPrompt).
 * The sheet no longer opens itself on arrival - see the note there - so this
 * is how the product page's strip, or anything else, asks for it.
 */
export const OFFER_OPEN_EVENT = 'uksofashop:offer-open'
