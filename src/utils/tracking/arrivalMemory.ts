// src/utils/tracking/arrivalMemory.ts
//
// Run 11: the ad click that brought this visit, kept IN MEMORY only.
//
// Without cookie consent nothing may be stored on the visitor's device (PECR),
// so the existing capture (utils/attribution/capture.ts) rightly waits. But the
// click id is in the landing URL the visitor brought with them, and if they
// later tick the order-scoped consent box at checkout, that same click can be
// attached to that one order. This module holds it in a JavaScript variable:
// no cookie, no localStorage, gone when the tab closes or reloads. It is read
// only when the customer ticks the box, and sent only with that order.

export interface ArrivalClick {
  fbclid: string | null
  gclid: string | null
  gbraid: string | null
  wbraid: string | null
  /** Path only, never the query (it can carry personal data). */
  landingPath: string
  /** Unix ms when the visit landed with the click id. */
  capturedAt: number
}

let remembered: ArrivalClick | null = null

const clean = (v: string | null) => (v && /^[A-Za-z0-9_.\-]{8,512}$/.test(v) ? v : null)

/** Call on every route change; keeps the FIRST click of the visit unless a newer ad click arrives. */
export function noteArrival(href: string = typeof window !== 'undefined' ? window.location.href : '') {
  if (!href) return
  let url: URL
  try { url = new URL(href) } catch { return }
  const click: ArrivalClick = {
    fbclid: clean(url.searchParams.get('fbclid')),
    gclid: clean(url.searchParams.get('gclid')),
    gbraid: clean(url.searchParams.get('gbraid')),
    wbraid: clean(url.searchParams.get('wbraid')),
    landingPath: url.pathname.slice(0, 300),
    capturedAt: Date.now(),
  }
  if (click.fbclid || click.gclid || click.gbraid || click.wbraid) remembered = click
}

export function rememberedArrival(): ArrivalClick | null {
  return remembered
}

/** Tests only. */
export function forgetArrival() {
  remembered = null
}
