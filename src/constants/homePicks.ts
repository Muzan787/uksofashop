// src/constants/homePicks.ts
//
// The homepage's first product section: the shop's BEST SELLERS (owner, 30 Nov
// 2026: "check the back end and put the most selling ones there").
//
// Ranked by real orders in the 90 days to 30 Nov 2026, test and cancelled
// orders excluded (read-only query on the orders table):
//   1 Roma Recliner 3+2 Manual             33 orders
//   2 Verona Family Set Scattered Back     27
//   3 Bishop U-Shape Scattered Back        10
//   4 Verona 5 Seater Corner 2c2 High Back  7
//   5 Roma Recliner 3 Seater Manual         6
//   6 Oakland 5 Seater Corner 2c2 Scatter   5
// Re-run that query and update this list (and BEST_SELLER_PERIOD) when the
// ranking changes; the section says "ranked by real orders" so it must stay
// true. page.tsx reads these slugs live (price, image, link); a missing or
// inactive pick is skipped and the slot filled from the featured order.
export const HOME_PICKS = [
  'roma-recliner-manual-3-and-2',
  'verona-scattered-back-family-set',
  'bishop-u-shaped-scattered-back-sofa',
  'verona-high-back-5-seater-corner-2c2',
  'roma-recliner-manual-3-seater',
  'oakland-scattered-back-5-seater-corner-2c2',
] as const

/** Shown under the heading so the ranking is never stale without saying so. */
export const BEST_SELLER_PERIOD = 'September to November 2026'

/** Picks first, in order, then fallbacks not already shown, up to `limit`. */
export function orderHomePicks<T extends { slug: string }>(picks: T[], fallback: T[], limit = 6): T[] {
  const bySlug = new Map(picks.map(p => [p.slug, p]))
  const out: T[] = []
  for (const slug of HOME_PICKS) {
    const p = bySlug.get(slug)
    if (p) out.push(p)
  }
  for (const p of fallback) {
    if (out.length >= limit) break
    if (!out.some(o => o.slug === p.slug)) out.push(p)
  }
  return out.slice(0, limit)
}
