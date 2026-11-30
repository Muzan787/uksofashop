// Run 11 (30 Nov 2026, LOCAL review build): per-line offer split, the local
// review guard, the buy-page cookie sheet, the pinned checkout bar and the
// renewal migration's shape. The renewal itself is exercised against the real
// production function bodies in 02_work/local-db/tests (PGlite).
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const root = path.join(__dirname, '..')
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8')

function load(file, stubs = {}, env = {}) {
  const js = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const m = { exports: {} }
  const req = id => {
    if (id in stubs) return stubs[id]
    throw new Error(`unstubbed import ${id} in ${file}`)
  }
  vm.runInNewContext(js, {
    module: m, exports: m.exports, require: req, process: { env }, console,
    URL, Response, JSON, Math, Number, Object, Array, String, Boolean, Map, Set, globalThis: {},
  }, { filename: file })
  return m.exports
}

// ── The per-line split ───────────────────────────────────────────────────────
const { splitOfferAcrossLines } = load('src/utils/offers/lineSplit.ts')
const line = (o) => ({ quantity: 1, unit: 699, madeToOrder: true, tier: 'STANDARD', excluded: false, ...o })

test('made-to-order lines carry £50 a unit; the split must add up to the database total', () => {
  assert.deepEqual(splitOfferAcrossLines({ lines: [line({ quantity: 2 })], madeToOrderDiscount: 100, otherDiscount: 0, totalDiscount: 100, minPrice: 400 }), [100])
  assert.deepEqual(splitOfferAcrossLines({
    lines: [line(), line({ madeToOrder: false, tier: 'ELECTRIC', unit: 1299 })],
    madeToOrderDiscount: 50, otherDiscount: 50, totalDiscount: 100, minPrice: 400,
  }), [50, 50])
  // a figure that cannot be explained is never shown per line
  assert.equal(splitOfferAcrossLines({ lines: [line()], madeToOrderDiscount: 50, otherDiscount: 0, totalDiscount: 70, minPrice: 400 }), null)
})

test('the legacy tier goes on the highest-priority eligible line, never below the £400 floor', () => {
  const lines = [
    line({ madeToOrder: false, tier: 'STANDARD', unit: 500 }),
    line({ madeToOrder: false, tier: 'ROMA', unit: 399 }),
    line({ madeToOrder: false, tier: 'ELECTRIC', unit: 900 }),
  ]
  assert.deepEqual(splitOfferAcrossLines({ lines, madeToOrderDiscount: 0, otherDiscount: 50, totalDiscount: 50, minPrice: 400 }), [0, 0, 50])
  assert.equal(splitOfferAcrossLines({ lines: [line({ madeToOrder: false, tier: 'ROMA', unit: 399 })], madeToOrderDiscount: 0, otherDiscount: 30, totalDiscount: 30, minPrice: 400 }), null)
  assert.equal(splitOfferAcrossLines({ lines: [line()], madeToOrderDiscount: 0, otherDiscount: 0, totalDiscount: 0, minPrice: 400 }), null)
})

// ── The local review guard ───────────────────────────────────────────────────
const SUPA = 'https://example-project.supabase.co'
const guardOn = load('src/utils/localReview.ts', {}, { LOCAL_REVIEW_MODE: '1', NEXT_PUBLIC_SUPABASE_URL: SUPA })
const guardOff = load('src/utils/localReview.ts', {}, { NEXT_PUBLIC_SUPABASE_URL: SUPA })

test('local review refuses every Supabase write and every tracking hit, and allows reads', () => {
  const v = guardOn.localReviewVerdict
  assert.equal(v(`${SUPA}/rest/v1/products?select=*`, 'GET').blocked, false)
  assert.equal(v(`${SUPA}/rest/v1/rpc/is_admin`, 'POST').blocked, false)
  for (const [url, m] of [
    [`${SUPA}/rest/v1/orders`, 'POST'], [`${SUPA}/rest/v1/orders?id=eq.1`, 'PATCH'], [`${SUPA}/rest/v1/orders`, 'DELETE'],
    [`${SUPA}/rest/v1/rpc/place_order`, 'POST'], [`${SUPA}/rest/v1/rpc/newsletter_subscribe`, 'POST'],
    [`${SUPA}/auth/v1/token`, 'POST'], [`${SUPA}/storage/v1/object/x`, 'PUT'],
    ['https://graph.facebook.com/v21.0/123/events', 'POST'], ['https://www.google-analytics.com/g/collect', 'POST'],
    ['https://analytics.tiktok.com/api/v2/pixel', 'POST'],
  ]) assert.equal(v(url, m).blocked, true, `${m} ${url}`)
  assert.equal(v('http://127.0.0.1:3311/rpc/calculate_order_offer', 'POST').blocked, false, 'the local quote database')
})

test('outside local review the guard does nothing (production unchanged)', () => {
  assert.equal(guardOff.LOCAL_REVIEW, false)
  assert.equal(guardOff.localReviewVerdict(`${SUPA}/rest/v1/rpc/place_order`, 'POST').blocked, false)
  const admin = read('src/utils/supabase/admin.ts')
  assert.match(admin, /process\.env\.LOCAL_REVIEW_MODE === '1' && !process\.env\.SUPABASE_SERVICE_ROLE_KEY/)
  assert.match(read('src/instrumentation.ts'), /if \(process\.env\.LOCAL_REVIEW_MODE !== '1'\) return/)
})

// ── Cookie sheet on buy pages, pinned bar ────────────────────────────────────
test('the cookie question never covers a buy bar: a sheet on product and checkout pages, the modal elsewhere', () => {
  const src = read('src/components/UI/CookieConsent.tsx').replace(/\r\n/g, '\n')
  const m = src.match(/export function isBuyPage[\s\S]*?\n}\n/)
  assert.ok(m, 'isBuyPage exported')
  const isBuyPage = vm.runInNewContext(`(${ts.transpileModule(m[0].replace('export ', ''), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText.trim().replace(/;$/, '')})`)
  for (const p of ['/checkout', '/shop/u-shaped-sofa/bishop-u-shaped-scattered-back-sofa']) assert.equal(isBuyPage(p), true, p)
  for (const p of ['/', '/shop/corner-sofa', '/collection/verona-sofa', '/christmas', null]) assert.equal(isBuyPage(p), false, String(p))
  assert.match(src, /--consent-h/)
  assert.match(read('src/app/globals.css'), /\.checkout-bar \{\s*bottom: calc\(var\(--consent-h, 0px\) \+ env\(safe-area-inset-bottom\)\)/)
})

test('the pinned checkout bar is total | WhatsApp | main action, and Place order submits the form', () => {
  const bar = read('src/components/Checkout/CheckoutBar.tsx')
  assert.ok(bar.indexOf('{whatsapp}') > bar.indexOf('aria-controls="checkout-bar-summary"'), 'WhatsApp after the total')
  assert.ok(bar.indexOf('{action}') > bar.indexOf('{whatsapp}'), 'main action last')
  const client = read('src/components/Checkout/CheckoutClient.tsx')
  assert.match(client, /<button type="submit" form=\{CHECKOUT_FORM_ID\}/)
  assert.match(client, /<form id=\{CHECKOUT_FORM_ID\}/)
  assert.match(client, /el\.focus\(\{ preventScroll: true \}\)/)
  assert.doesNotMatch(client, /disabled=\{[^}]*deliveryCheck\?\.status !== 'mainland'/, 'never greyed out before the postcode check')
  assert.match(read('src/components/Checkout/OrderOnWhatsApp.tsx'), /variant === 'disc'/)
})

// ── Renewal migration (file only; never applied remotely by this run) ────────
test('the season renewal migration adds NEWYEAR and one renewal branch, switchable off', () => {
  const sql = read('supabase/migrations/20261201090000_run11_season_renewal.sql')
  assert.match(sql, /insert into public\.offer_codes \(code, label, is_active\)\s*values \('NEWYEAR'/)
  assert.match(sql, /add column if not exists offer_renewal_until timestamptz/)
  assert.match(sql, /'season_renewal'/)
  assert.match(sql, /and v_s\.offer_renewal_until is not null\s*and v_now < v_s\.offer_renewal_until/)
  assert.match(sql, /Rollback: update public\.shop_settings set offer_renewal_until = null/)
})

// ── Order-scoped consent and in-memory arrival ───────────────────────────────
test('the ad click is held in memory only, from the landing URL, and only real click ids count', () => {
  const code = read('src/utils/tracking/arrivalMemory.ts').replace(/^\s*\/\/.*$/gm, '')
  assert.doesNotMatch(code, /localStorage|sessionStorage|document\.cookie/)
  const m = load('src/utils/tracking/arrivalMemory.ts')
  m.forgetArrival()
  m.noteArrival('https://www.uksofashop.co.uk/shop/x?utm_source=fb')
  assert.equal(m.rememberedArrival(), null, 'no click id, nothing kept')
  m.noteArrival('https://www.uksofashop.co.uk/collection/verona-sofa?fbclid=IwAR0abcdefgh123&email=a@b.c')
  const a = m.rememberedArrival()
  assert.equal(a.fbclid, 'IwAR0abcdefgh123')
  assert.equal(a.landingPath, '/collection/verona-sofa', 'path only, never the query')
  m.noteArrival('https://x.test/p?fbclid=<script>')
  assert.equal(m.rememberedArrival().fbclid, 'IwAR0abcdefgh123', 'malformed ids ignored')
})

test('the checkout tick is optional, unticked, versioned, and makes a scoped grant eligible', () => {
  const client = read('src/components/Checkout/CheckoutClient.tsx')
  assert.match(client, /const \[adConsent, setAdConsent\] = useState\(false\)/)
  assert.match(client, /if \(adConsent\) \{\s*fd\.append\('adConsent', 'yes'\)/)
  const action = read('src/app/actions/checkout.ts')
  assert.match(action, /if \(formData\.get\('adConsent'\) === 'yes'\)/)
  assert.match(action, /wording_version: ORDER_AD_CONSENT_VERSION/)
  const sql = read('supabase/migrations/20261201091000_run11_order_ad_consent.sql')
  assert.match(sql, /create table if not exists public\.order_ad_consent/)
  assert.match(sql, /enable row level security/)
  assert.doesNotMatch(sql, /create policy/i, 'service role only')
  const consent = read('src/utils/metaOrderConsent.ts')
  assert.match(consent, /reason: 'order_scoped_grant'/)
  assert.match(consent, /a cookie-banner refusal made AFTER the\s*\/\/ order still wins/)
  assert.match(read('src/utils/orderConversions.ts'), /fbc: order\.meta_fbc \?\? advertising\.fbc \?\? null/)
  assert.match(read('src/utils/metaQueue.ts'), /consent === 'order_scoped_grant'/)
})

test('the orders list shows Meta Purchase, Meta Delivered and GA4 per order, from the queue rules', () => {
  const page = read('src/app/admin/orders/page.tsx')
  assert.match(page, /const signals = await loadOrderSignals\(/)
  assert.match(read('src/app/admin/orders/OrdersList.tsx'), /<SignalChips signals=\{signals\[order\.id\]\} \/>/)
  const sig = read('src/utils/orderSignals.ts')
  assert.match(sig, /classifyMetaEvent\(order, 'purchase'/)
  assert.match(sig, /classifyMetaEvent\(order, 'delivered'/)
  assert.match(sig, /orderAdvertisingConsent\(order\)/)
})
