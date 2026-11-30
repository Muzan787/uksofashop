// src/utils/seasonal.ts
//
// The 2026 Black Friday and Christmas run-up, and what the shop may truthfully
// say about it on any given UK day. Pure, so the header, the landing pages and
// the tests read the same dates.
//
// What this file will not do:
//   - It never says a sale is live. The only price reductions the shop has are
//     the visitor's own offer (SOFAEXTRA, from Admin -> Settings), which the
//     product page and checkout already show with a real countdown. A
//     separate Black Friday discount has not been announced, so the pages say
//     the DATE and point to the real offer; they never invent a saving, a
//     was-price, a stock count or a deadline of their own.
//   - It never promises Christmas delivery. Made-to-order sofas depend on the
//     style, the fabric and the postcode, so the Christmas copy asks the
//     customer to check their own date and states no cut-off.

export const BLACK_FRIDAY = '2026-11-27'
export const CYBER_MONDAY = '2026-11-30'
export const CHRISTMAS_DAY = '2026-12-25'
/** Early-season wording starts here (owner request, Saturday 14 November). */
export const SEASON_START = '2026-11-14'
/**
 * Run 11 (owner decision, 30 Nov): Black Friday wording is retired. The season
 * reads Christmas from now to Christmas Day, then New Year until the event
 * ends on 31 January 2027 (the last day a renewed 14-day window can run to).
 * The /black-friday page stays reachable for old links; nothing points to it.
 */
export const NEW_YEAR_START = '2026-12-26'
export const SEASON_END = '2027-01-31'
/** The last UK day Black Friday wording was shown (kept for the archive page and tests). */
export const BLACK_FRIDAY_RETIRED = '2026-11-30'

export type SeasonPhase = 'run_up' | 'black_friday' | 'christmas' | 'new_year' | 'off'
export type SeasonCode = 'BLACKFRIDAY' | 'CHRISTMAS' | 'NEWYEAR'

/** The UK calendar date, 'YYYY-MM-DD', whatever zone the server or browser is in. */
export function ukDateKey(now: Date): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

/**
 * The code the shop SHOWS in each phase (Run 7, owner decision). All three
 * spellings are one offer in the database; SOFAEXTRA stays accepted but is not
 * advertised in season.
 */
export function seasonCode(phase: SeasonPhase): SeasonCode | null {
  if (phase === 'run_up' || phase === 'black_friday') return 'BLACKFRIDAY'
  if (phase === 'christmas') return 'CHRISTMAS'
  if (phase === 'new_year') return 'NEWYEAR'
  return null
}

/**
 * Run 11: Christmas from the season start to Christmas Day (the Black Friday
 * phases are no longer entered), New Year from 26 Dec to 31 Jan 2027, then off.
 */
export function seasonPhase(now: Date): SeasonPhase {
  const day = ukDateKey(now)
  if (day < SEASON_START) return 'off'
  if (day <= CHRISTMAS_DAY) return 'christmas'
  if (day <= SEASON_END) return 'new_year'
  return 'off'
}

/** The words for the season's offer ("Christmas offer"), or null out of season. */
export function seasonOfferName(phase: SeasonPhase): string | null {
  if (phase === 'christmas') return 'Christmas offer'
  if (phase === 'new_year') return 'New Year offer'
  return null
}

/** Whole UK calendar days from `now` to `dateKey` (negative once passed). */
export function daysUntil(dateKey: string, now: Date): number {
  const a = Date.parse(`${ukDateKey(now)}T00:00:00Z`)
  const b = Date.parse(`${dateKey}T00:00:00Z`)
  return Math.round((b - a) / 86400000)
}

export interface SeasonBar {
  /** The sentence. Never a price, a percentage or a deadline of its own. */
  lead: string
  /** The link's words: an action the visitor can take now. */
  cta: string
  href: string
}

/**
 * The announcement bar's seasonal message, or null (14 Nov 2026 revision).
 *
 * The first version said only "Black Friday is 27 Nov": a date with no reason
 * to act. This one gives the reason, chosen by what is TRUE for this visitor:
 *   - `offerActive` - they hold a live SOFAEXTRA window. The countdown beside
 *     this text is the real deadline; the message sends them to see their
 *     price, which every eligible product page shows with the saving taken off.
 *   - otherwise - no offer is claimed at all; the message is about choosing
 *     the sofa in time, which is what the season really asks of a buyer of a
 *     made-to-order sofa.
 * The bar has one line at 375px, so `lead` stays short and the full detail
 * lives on the pages it links to.
 */
/**
 * Where the seasonal bar sends shoppers: the Made-To-Order Sofas main collection
 * (utils/mainCollections, /collection/made-to-order-sofas). Verified 14 Nov 2026:
 * 59 active products, every one origin 'uk' and custom_made, and all 15 range
 * sets on the page contain only such products. Imported ranges live in a
 * separate collection and never appear on this path.
 */
export const MADE_TO_ORDER_HREF = '/collection/made-to-order-sofas'

export function seasonBar(phase: SeasonPhase, offerActive: boolean): SeasonBar | null {
  switch (phase) {
    case 'run_up':
      return offerActive
        ? { lead: 'Your sofa offer is ready', cta: 'See made-to-order sofas', href: MADE_TO_ORDER_HREF }
        : { lead: 'Get set for Black Friday', cta: 'Explore made-to-order sofas', href: MADE_TO_ORDER_HREF }
    case 'black_friday':
      return offerActive
        ? { lead: 'Black Friday weekend: your offer is on', cta: 'See made-to-order sofas', href: MADE_TO_ORDER_HREF }
        : { lead: 'Black Friday weekend', cta: 'Shop made-to-order sofas', href: MADE_TO_ORDER_HREF }
    case 'christmas':
      return { lead: 'Planning for Christmas?', cta: 'Check delivery for your sofa', href: '/christmas' }
    case 'new_year':
      return offerActive
        ? { lead: 'Your New Year offer is on', cta: 'See made-to-order sofas', href: MADE_TO_ORDER_HREF }
        : { lead: 'A new sofa for the new year', cta: 'Explore made-to-order sofas', href: '/new-year' }
    default:
      return null
  }
}

export interface SeasonMessage {
  key: 'black_friday' | 'christmas' | 'new_year' | 'made_to_order' | 'promise'
  /** Full sentence, 640px and up. */
  lead: string
  /** One line at 320-393px. */
  short: string
  /** The code to show, only when the visitor holds a live window. */
  code: SeasonCode | null
  href: string
  /** Show the visitor's live countdown beside it. */
  countdown?: boolean
}

/**
 * The rotating announcement bar (Run 7, owner decision). Three true messages,
 * chosen by what holds for THIS visitor:
 *   - with a live 14-day window: the £50 off every Made-To-Order product
 *     (calculate_order_offer takes it off the listed price of each line), the
 *     seasonal code to use, and the real countdown;
 *   - without one: no code and no money claim at all, just where to shop.
 * SOFAEXTRA still works but is never advertised here.
 */
export function seasonMessages(phase: SeasonPhase, offerActive: boolean): SeasonMessage[] {
  if (phase === 'off') return []
  const bf: SeasonMessage = offerActive
    ? { key: 'black_friday', lead: 'BLACKFRIDAY · £50 OFF every made-to-order sofa', short: 'BLACKFRIDAY · £50 OFF', code: null, href: '/black-friday' }
    : { key: 'black_friday', lead: 'Black Friday is Friday 27 November', short: 'Black Friday · 27 Nov', code: null, href: '/black-friday' }
  const xmas: SeasonMessage = offerActive
    ? { key: 'christmas', lead: 'CHRISTMAS · £50 OFF every made-to-order sofa', short: 'CHRISTMAS · £50 OFF', code: null, href: '/christmas' }
    : { key: 'christmas', lead: 'Planning for Christmas? Check delivery for your sofa', short: 'Christmas: check delivery', code: null, href: '/christmas' }
  const mto: SeasonMessage = offerActive
    ? { key: 'made_to_order', lead: '£50 OFF MADE-TO-ORDER · £50 off the listed price', short: '£50 OFF MADE-TO-ORDER', code: null, href: MADE_TO_ORDER_HREF, countdown: true }
    : { key: 'made_to_order', lead: 'Made-to-order sofas, built to your size', short: 'Shop made-to-order sofas', code: null, href: MADE_TO_ORDER_HREF }
  const promise: SeasonMessage = { key: 'promise', lead: 'Free delivery to most of the UK · pay on delivery', short: 'Free UK delivery · pay on delivery', code: null, href: '/delivery-returns' }
  const ny: SeasonMessage = offerActive
    ? { key: 'new_year', lead: 'NEWYEAR · £50 OFF every made-to-order sofa', short: 'NEWYEAR · £50 OFF', code: null, href: '/new-year' }
    : { key: 'new_year', lead: 'A new sofa for the new year, built to your size', short: 'New Year: made to order', code: null, href: '/new-year' }
  if (phase === 'christmas') return [xmas, mto, promise]
  if (phase === 'new_year') return [ny, mto, promise]
  return [bf, xmas, mto]
}

/**
 * The moving trust marquee's seasonal lines (Run 8). A code and the £50 only
 * for a visitor whose 14-day window is live (the £50 applies to Made-To-Order
 * products only, so the line says so); otherwise no money claim at all.
 * SOFAEXTRA is never shown.
 */
export function marqueeSeasonLines(phase: SeasonPhase, offerActive: boolean): string[] {
  const code = seasonCode(phase)
  if (!code) return []
  if (offerActive) return [`£50 off made-to-order sofas with ${code}`, 'One offer per order · UK-made to your size']
  return [phase === 'christmas' ? 'Christmas: check delivery for your sofa' : phase === 'new_year' ? 'New Year: sofas made to your size' : 'Black Friday · Friday 27 November', 'Made-to-order sofas, built to your size']
}

/** Where the seasonal landing for this phase is (the homepage band links here). */
export function seasonHref(phase: SeasonPhase): string | null {
  switch (phase) {
    case 'run_up':
    case 'black_friday': return '/black-friday'
    case 'christmas': return '/christmas'
    case 'new_year': return '/new-year'
    default: return null
  }
}

export interface SeasonStrip {
  eyebrow: string
  headline: string
  body: string
  cta: string
  href: string
}

/** The homepage strip's words for each phase. Nothing here quotes a price. */
export function seasonStrip(phase: SeasonPhase): SeasonStrip | null {
  switch (phase) {
    case 'run_up':
      return {
        eyebrow: 'Black Friday is Friday 27 November',
        headline: 'See what is genuinely on before the weekend.',
        body: 'Our offers are the ones shown on each sofa, with a real countdown that never restarts. We will not post a was-price we have not charged.',
        cta: 'How the offers work', href: '/black-friday',
      }
    case 'black_friday':
      return {
        eyebrow: 'Black Friday weekend · Cyber Monday 30 November',
        headline: 'The offer on each sofa is the one you can use.',
        body: 'The saving, the price you pay and the deadline are shown on the sofa itself. Pay on delivery, free delivery to most of the UK.',
        cta: 'See how it works', href: '/black-friday',
      }
    case 'christmas':
      return {
        eyebrow: 'Christmas',
        headline: 'Want it before Christmas? Check your date first.',
        body: 'Made-to-order sofas are built after you order, so timing depends on the style, the fabric and your postcode. Tell us what you want and we will say honestly whether it can arrive in time.',
        cta: 'Christmas delivery', href: '/christmas',
      }
    case 'new_year':
      return {
        eyebrow: 'New Year',
        headline: 'Start the year on a sofa made for your room.',
        body: 'Every made-to-order sofa is built after you order, in your size and fabric. Pay on delivery, free delivery to most of the UK.',
        cta: 'See the New Year offer', href: '/new-year',
      }
    default:
      return null
  }
}

/** A delivery day is Tuesday to Sunday; Monday has none (constants/promises). */
export function isDeliveryDay(dateKey: string): boolean {
  return new Date(`${dateKey}T12:00:00Z`).getUTCDay() !== 1
}
