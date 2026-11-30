// src/utils/offers/lineSplit.ts
//
// Run 11: share the database's basket discount out across the basket lines,
// so every line can show its list price, what is paid and the saving.
//
// calculate_order_offer stays the authority. It returns two figures:
//   made_to_order_discount - £50 per Made-To-Order unit, never more than the line;
//   other_discount         - one legacy tier amount (STANDARD/ROMA/ELECTRIC) for
//                            the rest of the basket, taken from the highest tier
//                            present on a non-MTO line at or above the £400 floor.
// This file repeats those rules only to say WHERE each pound came from. If the
// split does not add up to the database's total to the penny, it returns null
// and the basket shows the saving once, on the total. It never invents a saving.

export interface SplitLine {
  quantity: number
  /** List unit price as the database prices it (base + variant adjustment + extras). */
  unit: number
  madeToOrder: boolean
  /** The legacy tier row for a non-MTO product, if any. */
  tier: 'ELECTRIC' | 'ROMA' | 'STANDARD' | 'EXCLUDED' | null
  excluded: boolean
}

export interface SplitInput {
  lines: SplitLine[]
  madeToOrderDiscount: number
  otherDiscount: number
  totalDiscount: number
  minPrice: number
  mtoAmount?: number
}

const PRIORITY = { ELECTRIC: 4, ROMA: 3, STANDARD: 2, EXCLUDED: 1 } as const

const cents = (n: number) => Math.round(n * 100)

export function splitOfferAcrossLines(input: SplitInput): number[] | null {
  const { lines, madeToOrderDiscount, otherDiscount, totalDiscount, minPrice } = input
  const mto = input.mtoAmount ?? 50
  if (!lines.length || totalDiscount <= 0) return null

  const out = lines.map(l => (l.madeToOrder ? Math.min(l.unit * l.quantity, mto * l.quantity) : 0))

  if (otherDiscount > 0) {
    // The line that carries the tier the database picked: the first eligible
    // non-MTO line with the highest priority. If no line qualifies the split
    // cannot be explained, so give up rather than guess.
    let best = -1
    let bestPriority = 0
    lines.forEach((l, i) => {
      if (l.madeToOrder || l.excluded || !l.tier || l.unit < minPrice) return
      const p = PRIORITY[l.tier]
      if (p > bestPriority) { best = i; bestPriority = p }
    })
    if (best < 0) return null
    out[best] += Math.min(otherDiscount, lines[best].unit * lines[best].quantity)
  }

  const sum = out.reduce((a, b) => a + b, 0)
  if (cents(sum) !== cents(totalDiscount)) return null
  if (cents(out.filter((_, i) => lines[i].madeToOrder).reduce((a, b) => a + b, 0)) !== cents(madeToOrderDiscount)) return null
  return out
}
