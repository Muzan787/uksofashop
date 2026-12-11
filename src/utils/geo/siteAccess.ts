// src/utils/geo/siteAccess.ts
//
// The shop opens in the UK and Ireland only (11 Dec 2026). These are the
// exceptions: pages that open anywhere, services that must always get in, and
// the devices an admin has allowed. src/proxy.ts applies them; the switch and
// the list of devices are in Admin -> Website access.

import { createHash, randomUUID } from 'node:crypto'

// ── Pages that open anywhere ──────────────────────────────────────────────

/**
 * Each of these and everything beneath it. /login is how an admin abroad gets
 * in. /careers stays open because the applicants are in Pakistan (his call,
 * 11 Dec 2026). The rest are called by machines: Meta and Google fetching the
 * catalogue, the database starting a job, the uptime monitor.
 */
const OPEN_PATHS = [
  '/admin', '/login', '/careers', '/feeds',
  '/api/cron', '/api/jobs', '/api/health', '/api/version',
]

export function isOpenPath(pathname: string): boolean {
  return OPEN_PATHS.some(p => pathname === p || pathname.startsWith(`${p}/`))
}

// ── Services that must always get in ──────────────────────────────────────

/**
 * Search engines, ad reviewers and link previews, nearly all of which call
 * from America. Shut out, the shop would drop out of Google, its ads would be
 * disapproved, and links shared on Facebook and WhatsApp would lose their
 * picture. Goes by the name they give, which anybody could copy; that is fine
 * for a shop window.
 */
const CRAWLERS = new RegExp([
  'googlebot', 'adsbot-google', 'storebot-google', 'mediapartners-google', 'google-inspectiontool',
  'googleother', 'apis-google', 'google-site-verification', 'feedfetcher-google', 'chrome-lighthouse',
  'bingbot', 'adidxbot', 'bingpreview', 'duckduckbot', 'applebot',
  'facebookexternalhit', 'facebookcatalog', 'facebot', 'meta-external',
  'whatsapp/', 'twitterbot', 'linkedinbot', 'pinterestbot', 'telegrambot', 'slackbot', 'tiktokspider',
  'gptbot', 'oai-searchbot', 'chatgpt-user', 'claudebot', 'claude-user', 'claude-searchbot', 'perplexity',
  'trustpilot', 'uptimerobot',
].join('|'), 'i')

export function isCrawler(userAgent: string | null): boolean {
  return CRAWLERS.test(userAgent ?? '')
}

// ── Allowed devices ───────────────────────────────────────────────────────
//
// A device is one browser. It carries a long random token in a cookie, and
// its code is eight characters worked out from that token. The blocked page
// shows the code, an admin types it in, and the database keeps the code only,
// so the list of allowed devices is no use to anybody who sees it.

export const DEVICE_COOKIE = 'uks_device'

export const DEVICE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
  // 400 days is the longest a browser will keep one. Renewed as it is used.
  maxAge: 400 * 24 * 60 * 60,
} as const

export const newDeviceToken = (): string => randomUUID()

export function isDeviceToken(value: string | null | undefined): value is string {
  return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value ?? '')
}

/** No I, L, O or U: they are misread as 1, 0 and V. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

/** The eight-character code for a token. */
export function deviceCode(token: string): string {
  const bytes = createHash('sha256').update(token).digest()
  let bits = ''
  for (let i = 0; i < 5; i++) bits += bytes[i].toString(2).padStart(8, '0')
  return (bits.match(/.{5}/g) ?? []).map(five => ALPHABET[parseInt(five, 2)]).join('')
}

/** 'ABCD-EFGH', for reading out. */
export const showDeviceCode = (code: string): string => `${code.slice(0, 4)}-${code.slice(4)}`

/** A code as somebody typed it, tidied up, or null if it isn't one. */
export function readDeviceCode(typed: unknown): string | null {
  const code = String(typed ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/[IL]/g, '1').replace(/O/g, '0')
  return /^[0-9A-HJKMNP-TV-Z]{8}$/.test(code) ? code : null
}

export const DEVICE_NAME_MAX = 60

/** 'Chrome on Windows', to save typing a name. */
export function guessDeviceName(userAgent: string | null): string {
  const ua = userAgent ?? ''
  const pick = (pairs: [RegExp, string][], other: string) => pairs.find(([re]) => re.test(ua))?.[1] ?? other
  const browser = pick([
    [/Edg/, 'Edge'], [/OPR|Opera/, 'Opera'], [/SamsungBrowser/, 'Samsung Internet'],
    [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari'],
  ], 'Browser')
  const machine = pick([
    [/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/Mac/, 'Mac'],
  ], '')
  return machine ? `${browser} on ${machine}` : browser
}
