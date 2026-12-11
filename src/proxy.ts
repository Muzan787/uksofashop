// src/proxy.ts
//
// Runs before every page. Two jobs, and a request only ever needs one:
//   /admin           only admins get in, from anywhere in the world;
//   everything else  the shop, open in the UK and Ireland, plus the
//                    exceptions in src/utils/geo/siteAccess.ts.

import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { blockedPage } from '@/utils/geo/blockedPage'
import {
  DEVICE_COOKIE, DEVICE_COOKIE_OPTIONS, deviceCode, isCrawler, isDeviceToken, isOpenPath, newDeviceToken,
} from '@/utils/geo/siteAccess'
import { visitorWhereabouts } from '@/utils/geo/ukIe'

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  return pathname === '/admin' || pathname.startsWith('/admin/') ? guardAdmin(request) : guardShop(request)
}

// ── The shop ──────────────────────────────────────────────────────────────

interface Access {
  /** Admin -> Website access is switched on. */
  restricted: boolean
  /** This device is on the list. */
  allowed: boolean
}

/** How long an answer is reused. Also the longest the switch, or allowing a device, takes to bite. */
const REMEMBER_MS = 20_000
const remembered = new Map<string, { access: Access; at: number }>()

/**
 * Asks the database, at most every 20 seconds per device. Only ever called for
 * somebody abroad, so it costs customers nothing. If the database can't
 * answer, the last answer stands, and with none the shop stays open: a fault
 * here must never shut the shop.
 */
async function siteAccess(code: string): Promise<Access> {
  const last = remembered.get(code)
  if (last && Date.now() - last.at < REMEMBER_MS) return last.access

  let access = last?.access ?? { restricted: false, allowed: false }
  try {
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/site_access_check`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_code: code }),
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const answer = await res.json()
    access = { restricted: answer?.restricted === true, allowed: answer?.allowed === true }
  } catch (err) {
    console.error('[site access] check failed:', err instanceof Error ? err.message : err)
  }

  if (remembered.size >= 500) remembered.clear()
  remembered.set(code, { access, at: Date.now() })
  return access
}

/**
 * Lets a visitor through to the shop.
 *
 * Hostinger's CDN keeps its own copy of any page that says it may be shared,
 * which Next says of every page it builds ahead, the home page included. One
 * customer's copy was then handed to the next visitor, wherever they were,
 * without the request ever reaching this file (seen live 11 Dec 2026). So
 * every page says it is this visitor's alone. It is word for word what Next
 * sends on the pages it doesn't build ahead.
 */
function welcome(pathname: string): NextResponse {
  const response = NextResponse.next()
  if (!pathname.startsWith('/api/')) {
    response.headers.set('Cache-Control', 'private, no-cache, no-store, max-age=0, must-revalidate')
    response.headers.set('CDN-Cache-Control', 'no-store')
  }
  return response
}

async function guardShop(request: NextRequest) {
  const { pathname } = request.nextUrl
  // The same for everybody, so nothing to keep apart.
  if (isOpenPath(pathname)) return NextResponse.next()
  if (visitorWhereabouts(request.headers) !== 'outside' || isCrawler(request.headers.get('user-agent'))) {
    return welcome(pathname)
  }

  const cookie = request.cookies.get(DEVICE_COOKIE)?.value
  const token = isDeviceToken(cookie) ? cookie : null
  const access = await siteAccess(token ? deviceCode(token) : '')

  // A person opening a page, rather than a page fetching something behind the
  // scenes. Only these set the cookie, or several at once could each hand out
  // a different code.
  const openingPage = (request.headers.get('sec-fetch-dest') ?? 'document') === 'document'

  if (!access.restricted) return welcome(pathname)
  if (access.allowed && token) {
    const response = welcome(pathname)
    // Renewed on each page opened, so a device in use never expires.
    if (openingPage) response.cookies.set(DEVICE_COOKIE, token, DEVICE_COOKIE_OPTIONS)
    return response
  }

  const headers = { 'Cache-Control': 'private, no-store', 'CDN-Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }
  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Only available in the UK and Ireland' }, { status: 403, headers })
  }
  const mine = token ?? newDeviceToken()
  const response = new NextResponse(blockedPage(deviceCode(mine)), {
    status: 403,
    headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' },
  })
  if (!token && openingPage) response.cookies.set(DEVICE_COOKIE, mine, DEVICE_COOKIE_OPTIONS)
  return response
}

// ── The admin ─────────────────────────────────────────────────────────────

async function guardAdmin(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  if (request.nextUrl.pathname.startsWith('/admin')) {
    // Signed out: to the sign-in page, which brings them back here after.
    // The sign-in action only honours `next` when it is a path on this site.
    if (!user) {
      const login = new URL('/login', request.url)
      login.searchParams.set('next', `${request.nextUrl.pathname}${request.nextUrl.search}`)
      return NextResponse.redirect(login)
    }

    // The same definition of "admin" the RLS policies, the admin layout and
    // every admin action use: a linked, active row on the allowlist. This
    // used to read public.admins itself, which stopped being the whole rule
    // once rows could be switched off.
    const { data: admin } = await supabase.rpc('is_admin')

    // Signed in but not an admin - a customer account. They get the shop's
    // ordinary "page not found", so the panel's existence is not confirmed to
    // anyone who isn't on the list. A rewrite to a path no route matches
    // renders app/not-found.tsx with a 404, at the URL they asked for.
    if (admin !== true) {
      const hidden = NextResponse.rewrite(new URL('/__not-found', request.url))
      supabaseResponse.cookies.getAll().forEach(cookie => hidden.cookies.set(cookie))
      return hidden
    }
  }

  return supabaseResponse
}

export const config = {
  // Everything under /admin except the admin PWA manifest. A manifest is
  // fetched by the browser before any session is established, so redirecting
  // it to the login page means the install prompt never appears. It contains
  // nothing sensitive - a name, an icon and a start URL.
  // Two entries on purpose. The second pattern requires a path segment after
  // /admin, so on its own it would leave the bare /admin dashboard unmatched
  // and reachable without a session.
  //
  // The third is the shop: every address that isn't a file. Files (scripts,
  // pictures, robots.txt, the feeds) are left out because the admin and the
  // open pages need them, and so that customers' pictures skip all this.
  matcher: [
    '/admin',
    '/admin/((?!manifest.webmanifest).*)',
    '/((?!_next/|.*\\.(?:js|map|css|png|jpe?g|webp|avif|gif|svg|ico|txt|xml|json|webmanifest|woff2?)$).*)',
  ],
}
