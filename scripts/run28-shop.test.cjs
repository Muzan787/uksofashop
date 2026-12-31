// Run 28 (31 Dec 2026): the way from the basket to a saved order.
const test = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const { PGlite } = require('@electric-sql/pglite')

const root = path.join(__dirname, '..')
const src = f => fs.readFileSync(path.join(root, f), 'utf8')
function load(file, globals = {}) {
  const js = ts.transpileModule(src(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const module = { exports: {} }
  vm.runInNewContext(js, { module, exports: module.exports, URLSearchParams, ...globals })
  return module.exports
}

test('the address says which checkout step is open, and anything else is the basket', () => {
  const { stepFromSearch, DELIVERY_STEP_HREF } = load('src/utils/checkoutStep.ts')
  assert.equal(stepFromSearch(new URL(DELIVERY_STEP_HREF, 'https://x.test').search), 'details')
  for (const s of ['', '?step=', '?step=success', '?utm_source=x']) assert.equal(stepFromSearch(s), 'cart', s)
})

test('"Buy this now" opens the delivery step; the cart icon still opens the basket', () => {
  for (const f of ['src/components/Product/ProductPageClient.tsx', 'src/components/Configured/ConfiguredPageClient.tsx']) {
    assert.match(src(f), /onBuyNow=\{\(\) => \{ setJustAdded\(null\); router\.push\(DELIVERY_STEP_HREF\)/, f)
  }
})

function storage() {
  const m = new Map()
  return { getItem: k => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: k => void m.delete(k), m }
}
const fresh = sessionStorage => load('src/utils/submissionKey.ts', { crypto, window: { sessionStorage } })

test('the same order keeps its key, through a refresh; any change makes a new one', () => {
  const s = storage()
  const order = [[{ variant_id: 'v', quantity: 1 }], { customerName: 'Ann Example' }, 699]
  const a = fresh(s)
  const key = a.submissionKey(order)
  assert.match(key, /^[0-9a-f-]{36}$/)
  assert.equal(a.submissionKey(order), key)
  assert.equal(fresh(s).submissionKey(order), key, 'after a refresh')
  assert.notEqual(a.submissionKey([order[0], { customerName: 'Ann Other' }, 699]), key)
  a.submissionKey(order)
  a.clearSubmissionKey()
  assert.equal(s.m.size, 0)
})

test('nothing the customer typed is stored with the key', () => {
  const s = storage()
  fresh(s).submissionKey({ name: 'Ann Example', postcode: 'BB6 7LS' })
  assert.doesNotMatch([...s.m.values()].join(), /Ann|BB6/)
})

test('a browser that blocks storage still gets one key for one order', () => {
  const blocked = { getItem() { throw new Error('no') }, setItem() { throw new Error('no') }, removeItem() { throw new Error('no') } }
  const a = fresh(blocked)
  assert.equal(a.submissionKey(['x']), a.submissionKey(['x']))
  a.clearSubmissionKey()
})

test('PG: one key makes one order, a refusal is not remembered, and only the server may call it', async () => {
  const db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated; create role service_role; create schema private;
    create table public.orders (id uuid primary key default gen_random_uuid(), total numeric);
    create function public.place_order(p_customer_name text, p_customer_email text, p_customer_phone text, p_shipping_address text, p_special_instructions text, p_items jsonb, p_expected_total numeric, p_delivery_floor integer default 0, p_delivery_has_lift boolean default false, p_wants_assembly boolean default false, p_wants_sofa_removal boolean default false, p_promotion_code text default null, p_offer_entitlement_token uuid default null, p_sofa_removal_seats integer default null, p_preferred_delivery_date date default null)
    returns jsonb language plpgsql as $$ declare v uuid; begin
      if p_expected_total <> 700 then raise exception 'PRICE_MISMATCH'; end if;
      insert into public.orders (total) values (p_expected_total) returning id into v;
      return jsonb_build_object('id', v, 'total_amount', p_expected_total, 'floor', p_delivery_floor, 'seats', p_sofa_removal_seats, 'day', p_preferred_delivery_date, 'code', p_promotion_code);
    end $$;`)
  await db.exec(src('supabase/migrations/20261231160000_run28_order_submissions.sql'))
  const key = crypto.randomUUID()
  const send = (k, total) => db.query(`select public.place_order_once(p_key => $1, p_customer_name => 'A', p_customer_email => 'a@example.com', p_customer_phone => '07700900123', p_shipping_address => 'x', p_special_instructions => '', p_items => '[]', p_expected_total => $2, p_delivery_floor => 2, p_sofa_removal_seats => 3, p_preferred_delivery_date => '2027-01-20', p_promotion_code => 'X') r`, [k, total]).then(x => x.rows[0].r)
  await assert.rejects(send(key, 1), /PRICE_MISMATCH/)
  const first = await send(key, 700)
  assert.equal(first.replayed, false)
  assert.deepEqual([first.floor, first.seats, first.day, first.code], [2, 3, '2027-01-20', 'X'], 'every choice reaches place_order')
  const again = await send(key, 700)
  assert.equal(again.replayed, true)
  assert.equal(again.id, first.id)
  assert.notEqual((await send(crypto.randomUUID(), 700)).id, first.id)
  assert.equal((await db.query('select count(*)::int n from public.orders')).rows[0].n, 2)
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`set role ${role}`)
    await assert.rejects(send(key, 700), /permission denied/, role)
    await db.exec('reset role')
  }
})

test('a repeated send does not email, attribute or mark the order again', () => {
  const action = src('src/app/actions/checkout.ts')
  const stop = action.indexOf('if (order.replayed === true)')
  assert.ok(stop > 0)
  for (const later of ["from('order_ad_consent'", 'sendOrderConfirmation(\n', "from('attribution_actions').insert"]) {
    const at = action.replace(/\r\n/g, '\n').indexOf(later)
    assert.ok(at > stop, later)
  }
})

test('the first product view reaches the server once cookies are accepted, and never after a no', () => {
  const run = (answer, waitMs = 1000) => {
    const posts = [], page = []
    let consent = null, now = 1_000_000
    const window = new EventTarget()
    Object.assign(window, { location: { pathname: '/shop/x/y', search: '', hostname: 'www.uksofashop.co.uk' }, setTimeout: () => 0, fbq: (...a) => page.push(a) })
    const store = { getItem: () => null, setItem() {} }
    const stubs = {
      '@/utils/consentMode': { META_PIXEL_ID: '1', META_PIXEL_READY_EVENT: 'meta_pixel_ready' },
      '@/utils/consent': { getConsent: () => consent, CONSENT_CHANGED_EVENT: 'changed', CONSENT_GRANTED_EVENT: 'granted' },
      '@/utils/journey': { mirrorJourneyAction() {} },
      '@/utils/phone': { normaliseUkMobile: x => x },
      '@/utils/trackingEnv': { isAdTrackingEnabled: () => true, isBrowserTrackingEnabled: () => true },
      './googleMeasurement': { GOOGLE_DATALAYER_ENABLED: false, emitGoogleEvent() {}, googleNavigationId: () => 'n' },
    }
    const { trackViewContent } = load('src/utils/tracking.ts', {
      window, localStorage: store, sessionStorage: store, crypto: crypto.webcrypto, Event, process: { env: {} }, Date: { now: () => now },
      fetch: async (url, init) => { if (url === '/api/meta/event') posts.push(JSON.parse(init.body)); return {} },
      require: name => stubs[name] ?? assert.fail(name),
    })
    trackViewContent({ variantId: 'v', productId: 'p', title: 'Sofa', price: 629, quantity: 1 })
    assert.equal(posts.length, 0, 'nothing before an answer')
    now += waitMs
    consent = answer
    if (answer === 'granted') window.dispatchEvent(new Event('granted'))
    window.dispatchEvent(new Event('changed'))
    return { posts, id: page.find(a => a[1] === 'ViewContent')?.[3]?.eventID }
  }
  const yes = run('granted')
  assert.equal(yes.posts.length, 1, 'one server copy, though both events fire')
  assert.equal(yes.posts[0].eventId, yes.id, 'the same ID as the page’s own copy, so Meta counts one')
  assert.equal(yes.posts[0].value, 629)
  assert.equal(run('denied').posts.length, 0)
  assert.equal(run('granted', 31_000).posts.length, 0, 'an old view is not reported as new')
})
