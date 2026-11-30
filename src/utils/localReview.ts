// src/utils/localReview.ts
//
// Run 11 LOCAL REVIEW MODE. Switched on only by LOCAL_REVIEW_MODE=1 (server)
// and NEXT_PUBLIC_LOCAL_REVIEW_MODE=1 (browser) in a developer's .env.local.
// Neither is set on Vercel or Hostinger, so production never takes this path.
//
// What it guarantees while it is on:
// - Nothing is written to the production database. The review build holds
//   only the public key, and every non-read request to Supabase is refused
//   here before it leaves the machine (the one exception is is_admin, a pure
//   read).
// - No conversion or analytics hit leaves the machine (Meta, Google, TikTok,
//   Microsoft, Pinterest, Reddit, Snap endpoints are refused).
// - Offer and quote calls go to the local PGlite database on 127.0.0.1:3311,
//   which runs the production function bodies over a read-only snapshot.

export const LOCAL_REVIEW =
  process.env.LOCAL_REVIEW_MODE === '1' || process.env.NEXT_PUBLIC_LOCAL_REVIEW_MODE === '1'

export const LOCAL_DB_URL = process.env.LOCAL_REVIEW_DB_URL || 'http://127.0.0.1:3311'

/** Read-only RPCs that may still reach production from the review build. */
const READ_ONLY_RPC = new Set(['is_admin'])

const TRACKING_HOSTS = [
  'graph.facebook.com', 'www.facebook.com', 'connect.facebook.net',
  'www.google-analytics.com', 'region1.google-analytics.com', 'analytics.google.com',
  'www.googletagmanager.com', 'googleads.g.doubleclick.net', 'www.googleadservices.com',
  'analytics.tiktok.com', 'bat.bing.com', 'ct.pinterest.com', 'alb.reddit.com', 'tr.snapchat.com',
]

export type BlockReason = { blocked: true; why: string } | { blocked: false }

/** Decide whether a request may leave the machine in local review mode. */
export function localReviewVerdict(input: string, method = 'GET'): BlockReason {
  if (!LOCAL_REVIEW) return { blocked: false }
  let url: URL
  try {
    url = new URL(input)
  } catch {
    return { blocked: false } // relative URL: our own server
  }
  if (TRACKING_HOSTS.some(h => url.hostname === h || url.hostname.endsWith('.' + h))) {
    return { blocked: true, why: `tracking endpoint ${url.hostname}` }
  }
  const supa = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (supa && url.origin === new URL(supa).origin) {
    const m = method.toUpperCase()
    if (m === 'GET' || m === 'HEAD' || m === 'OPTIONS') return { blocked: false }
    const rpc = url.pathname.match(/^\/rest\/v1\/rpc\/([a-z0-9_]+)$/i)
    if (rpc && READ_ONLY_RPC.has(rpc[1])) return { blocked: false }
    return { blocked: true, why: `${m} ${url.pathname}` }
  }
  return { blocked: false }
}

function blockedResponse(why: string): Response {
  return new Response(
    JSON.stringify({ message: `LOCAL_REVIEW: blocked (${why}). The review build never writes to production.`, code: 'LOCAL_REVIEW' }),
    { status: 403, headers: { 'content-type': 'application/json', 'x-ukss-local-review': 'blocked' } },
  )
}

/** Wrap a fetch so that local review mode refuses writes and tracking hits. */
export function guardFetch(inner: typeof fetch): typeof fetch {
  if (!LOCAL_REVIEW) return inner
  const guarded = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const method = init?.method ?? (typeof input === 'object' && 'method' in input ? input.method : 'GET')
    const verdict = localReviewVerdict(url, method)
    if (verdict.blocked) {
      console.warn(`[local-review] blocked ${verdict.why}`)
      return blockedResponse(verdict.why)
    }
    return inner(input as RequestInfo, init)
  }) as typeof fetch
  ;(guarded as unknown as { __ukssLocalReview: true }).__ukssLocalReview = true
  return guarded
}

/** Install the guard on globalThis.fetch once (server start, browser boot). */
export function installLocalReviewGuard() {
  if (!LOCAL_REVIEW) return
  const g = globalThis as unknown as { fetch: typeof fetch & { __ukssLocalReview?: true } }
  if (g.fetch.__ukssLocalReview) return
  g.fetch = guardFetch(g.fetch.bind(globalThis))
  console.info('[local-review] guard installed: no production writes, no tracking hits')
}
