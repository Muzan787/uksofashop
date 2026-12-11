// Website access: the shop opens in the UK and Ireland only, admin opens
// everywhere, and allowed devices see all of it (11 Dec 2026).
//
//   1. UK and Irish addresses are recognised, others are not, and an address
//      that can't be read is never turned away;
//   2. the real src/proxy.ts lets in and turns away the right requests;
//   3. a database fault never shuts the shop;
//   4. the migration: off to begin with, admins only, and the public check
//      answers yes or no about one device and lists nothing.
const { test, before } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const Module = require('node:module')
const ts = require('typescript')
const { PGlite } = require('@electric-sql/pglite')
const { NextRequest } = require('next/server')

const root = path.join(__dirname, '..')
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8')

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://db.test'
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'public-key'

/** A source file as a fresh module; '@/x' imports are shared through `loaded`. */
function loadTs(rel, loaded = new Map()) {
  if (loaded.has(rel)) return loaded.get(rel).exports
  const filename = path.join(root, rel)
  const { outputText } = ts.transpileModule(read(rel), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  })
  const m = new Module(filename)
  m.filename = filename
  m.paths = Module._nodeModulePaths(path.dirname(filename))
  loaded.set(rel, m)
  const req = spec => (spec.startsWith('@/') ? loadTs(`src/${spec.slice(2)}.ts`, loaded) : m.require(spec))
  new Function('exports', 'require', 'module', '__filename', '__dirname', outputText)(m.exports, req, m, filename, path.dirname(filename))
  return m.exports
}

const geo = loadTs('src/utils/geo/ukIe.ts')
const access = loadTs('src/utils/geo/siteAccess.ts')

// ── 1. Where an address is ────────────────────────────────────────────────

const UK = '212.58.244.20' // the BBC
const PAKISTAN = '39.32.0.1'

test('UK and Irish addresses are inside, others are outside', () => {
  for (const ip of [UK, '81.2.69.142', '87.32.0.1', '2a00:23c4::1', '::ffff:212.58.244.20', '212.58.244.20:443', '[2a00:23c4::1]:443']) {
    assert.equal(geo.whereIs(ip), 'inside', ip)
  }
  for (const ip of [PAKISTAN, '8.8.8.8', '2407:d000::1', '2001:4860:4860::8888']) {
    assert.equal(geo.whereIs(ip), 'outside', ip)
  }
})

test('UK iPhones using iCloud Private Relay are inside', () => {
  assert.equal(geo.whereIs('172.224.226.1'), 'inside')
})

test('an address that means nothing is unknown, not outside', () => {
  for (const ip of ['127.0.0.1', '10.0.0.4', '192.168.1.9', '172.20.0.1', '100.64.0.1', '::1', 'fe80::1', 'fd00::1', '', 'unknown', '999.1.1.1', 'a:b', null, undefined]) {
    assert.equal(geo.whereIs(ip), 'unknown', String(ip))
  }
})

test('either address header saying inside is enough', () => {
  const at = h => geo.visitorWhereabouts(new Headers(h))
  assert.equal(at({ 'x-forwarded-for': `${UK}, ${PAKISTAN}` }), 'inside')
  assert.equal(at({ 'x-forwarded-for': PAKISTAN, 'x-real-ip': UK }), 'inside')
  assert.equal(at({ 'x-forwarded-for': PAKISTAN, 'x-real-ip': PAKISTAN }), 'outside')
  assert.equal(at({}), 'unknown')
})

test('device codes: steady, easy to read out, forgiving to type', () => {
  const token = access.newDeviceToken()
  const code = access.deviceCode(token)
  assert.match(code, /^[0-9A-HJKMNP-TV-Z]{8}$/)
  assert.equal(access.deviceCode(token), code)
  assert.notEqual(access.deviceCode(access.newDeviceToken()), code)
  assert.equal(access.readDeviceCode(` ${access.showDeviceCode(code).toLowerCase()} `), code)
  assert.equal(access.readDeviceCode('oil0-1234'), '01101234')
  for (const bad of ['', 'ABC', 'ABCD-EFGHJ', null]) assert.equal(access.readDeviceCode(bad), null)
  assert.equal(access.isDeviceToken('not-a-token'), false)
})

// ── 2. The proxy ──────────────────────────────────────────────────────────

/** A fresh copy of the proxy, so nothing is remembered between tests. */
function shop({ restricted = true, allowed = [], broken = false } = {}) {
  let asked = 0
  global.fetch = async (url, init) => {
    asked++
    assert.equal(String(url), 'https://db.test/rest/v1/rpc/site_access_check')
    if (broken) throw new Error('down')
    const { p_code } = JSON.parse(init.body)
    return new Response(JSON.stringify({ restricted, allowed: allowed.includes(p_code) }))
  }
  const { proxy } = loadTs('src/proxy.ts')
  return {
    open: (pathname, { ip = PAKISTAN, ua = 'Mozilla/5.0', cookie, dest = 'document', method = 'GET' } = {}) =>
      proxy(new NextRequest(`https://www.uksofashop.co.uk${pathname}`, {
        method,
        headers: { 'x-forwarded-for': ip, 'user-agent': ua, 'sec-fetch-dest': dest, ...(cookie ? { cookie: `uks_device=${cookie}` } : {}) },
      })),
    asked: () => asked,
  }
}
const letIn = res => res.headers.get('x-middleware-next') === '1'

test('customers in the UK and Ireland get in without the database being asked', async () => {
  const s = shop()
  for (const p of ['/', '/shop/all', '/checkout', '/api/journey']) assert.ok(letIn(await s.open(p, { ip: UK })), p)
  assert.ok(letIn(await s.open('/', { ip: '87.32.0.1' })))
  assert.ok(letIn(await s.open('/', { ip: '127.0.0.1' })), 'an unreadable address is not turned away')
  assert.equal(s.asked(), 0)
})

test('everyone else is turned away from the shop, with the WhatsApp button', async () => {
  const s = shop()
  for (const p of ['/', '/shop/all', '/checkout', '/track-order', '/careersx', '/administrator']) {
    const res = await s.open(p)
    assert.equal(res.status, 403, p)
    assert.match(res.headers.get('cache-control'), /no-store/)
  }
  const html = await (await s.open('/')).text()
  assert.ok(html.includes(`text=${encodeURIComponent('Hi! I am trying to access your website, can you help me?')}`))
  assert.doesNotMatch(html, /<script/)
  assert.equal((await s.open('/', { method: 'POST' })).status, 403)
})

test('the code on the page belongs to the cookie it sets, and is kept next time', async () => {
  const s = shop()
  const first = await s.open('/')
  const token = first.cookies.get('uks_device').value
  assert.ok((await first.text()).includes(access.showDeviceCode(access.deviceCode(token))))
  const again = await s.open('/', { cookie: token })
  assert.equal(again.cookies.get('uks_device'), undefined)
  assert.ok((await again.text()).includes(access.showDeviceCode(access.deviceCode(token))))
  assert.equal((await s.open('/', { dest: 'empty' })).cookies.get('uks_device'), undefined)
})

test('the exceptions open anywhere: sign-in, Careers, feeds, jobs', async () => {
  const s = shop()
  for (const p of ['/login', '/careers', '/feeds/x', '/api/jobs/health-check', '/api/cron/weekly-digest', '/api/health', '/api/version']) {
    assert.ok(letIn(await s.open(p)), p)
  }
  assert.equal((await s.open('/api/chat')).status, 403)
})

test('search engines, ad checks and link previews get in', async () => {
  const s = shop()
  for (const ua of ['Mozilla/5.0 (compatible; Googlebot/2.1)', 'AdsBot-Google', 'Storebot-Google/1.0', 'facebookexternalhit/1.1', 'WhatsApp/2.23', 'bingbot/2.0']) {
    assert.ok(letIn(await s.open('/', { ua })), ua)
  }
  // A person in Facebook's own browser is not a crawler.
  assert.equal((await s.open('/', { ua: 'Mozilla/5.0 [FBAN/FBIOS;FBAV/400]' })).status, 403)
})

test('an allowed device sees everything; a removed or unknown one does not', async () => {
  const token = access.newDeviceToken()
  const s = shop({ allowed: [access.deviceCode(token)] })
  const res = await s.open('/shop/all', { cookie: token })
  assert.ok(letIn(res))
  assert.equal(res.cookies.get('uks_device').value, token, 'renewed')
  assert.ok(letIn(await s.open('/api/chat', { cookie: token, dest: 'empty' })))
  assert.equal((await s.open('/', { cookie: access.newDeviceToken() })).status, 403)
  assert.equal((await shop().open('/', { cookie: token })).status, 403)
})

test('no shop page may be kept and handed to somebody else, whoever it was opened for', async () => {
  const token = access.newDeviceToken()
  const s = shop({ allowed: [access.deviceCode(token)] })
  for (const res of [
    await s.open('/', { ip: UK }), await s.open('/'), await s.open('/', { cookie: token }),
    await s.open('/', { ua: 'Googlebot/2.1' }), await shop({ restricted: false }).open('/'),
  ]) {
    assert.match(res.headers.get('cache-control'), /private.*no-store/)
    assert.equal(res.headers.get('cdn-cache-control'), 'no-store')
  }
})

test('switched off, the shop opens everywhere', async () => {
  assert.ok(letIn(await shop({ restricted: false }).open('/')))
})

test('a database fault never shuts the shop', async () => {
  const quiet = console.error
  console.error = () => {}
  try { assert.ok(letIn(await shop({ broken: true }).open('/'))) } finally { console.error = quiet }
})

test('the answer is reused, not asked for on every page', async () => {
  const s = shop()
  for (let i = 0; i < 5; i++) await s.open('/')
  assert.equal(s.asked(), 1)
})

test('the admin still asks for a sign-in, wherever you are', async () => {
  const s = shop()
  for (const ip of [UK, PAKISTAN]) {
    const res = await s.open('/admin/orders', { ip })
    assert.equal(res.status, 307)
    assert.match(res.headers.get('location'), /\/login\?next=%2Fadmin%2Forders/)
  }
})

test('the matcher covers pages and the whole admin, and leaves files alone', () => {
  const { config } = loadTs('src/proxy.ts')
  const covered = p => config.matcher.some(m => new RegExp(`^${m}$`).test(p))
  for (const p of ['/', '/shop/all', '/admin', '/admin/orders', '/admin/x.png', '/api/chat', '/careers', '/offer-entry/abc.def']) assert.ok(covered(p), p)
  for (const p of ['/_next/static/a.js', '/sw.js', '/robots.txt', '/sitemap.xml', '/feeds/google-merchant.xml', '/icon.svg', '/admin/manifest.webmanifest', '/season/hero.webp']) assert.equal(covered(p), false, p)
})

// ── 4. The database ───────────────────────────────────────────────────────

let db
before(async () => {
  db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema private;
    grant usage on schema private to anon, authenticated;
    create function private.is_admin() returns boolean language sql stable
      as $$ select coalesce(current_setting('test.is_admin', true), '') = 'on' $$;
    grant execute on function private.is_admin() to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
  `)
  const file = fs.readdirSync(path.join(root, 'supabase/migrations')).find(f => f.endsWith('_site_access.sql'))
  await db.exec(read(`supabase/migrations/${file}`))
  await db.exec(read(`supabase/migrations/${file}`)) // safe to run twice
})

async function as(role, sql, admin = false) {
  await db.exec('begin')
  try {
    await db.exec(`set local role ${role}; set local test.is_admin = '${admin ? 'on' : 'off'}'`)
    return (await db.query(sql)).rows
  } finally {
    await db.exec('rollback')
  }
}

test('the switch starts off', async () => {
  assert.deepEqual(await as('anon', `select public.site_access_check('7KQ4M2XB') r`), [{ r: { restricted: false, allowed: false } }])
})

test('the check answers for one device', async () => {
  await db.exec(`insert into public.allowed_devices (code, name) values ('7KQ4M2XB', 'Phone')`)
  await db.exec(`update public.site_access set uk_ireland_only = true`)
  assert.deepEqual(await as('anon', `select public.site_access_check('7KQ4M2XB') r`), [{ r: { restricted: true, allowed: true } }])
  assert.deepEqual(await as('anon', `select public.site_access_check('') r`), [{ r: { restricted: true, allowed: false } }])
  assert.deepEqual(await as('anon', `select public.site_access_check() r`), [{ r: { restricted: true, allowed: false } }])
})

test('the public and customers can neither read nor change any of it', async () => {
  for (const sql of [
    'select * from public.allowed_devices', 'select * from public.site_access',
    `insert into public.allowed_devices (code, name) values ('ABCDEFGH', 'x')`, 'update public.site_access set uk_ireland_only = false',
  ]) await assert.rejects(as('anon', sql), /permission denied/, sql)
  assert.deepEqual(await as('authenticated', 'select * from public.allowed_devices'), [])
  assert.deepEqual(await as('authenticated', `update public.site_access set uk_ireland_only = false returning id`), [])
  await assert.rejects(as('authenticated', `insert into public.allowed_devices (code, name) values ('ABCDEFGH', 'x')`), /row-level security/)
})

test('an admin can add, rename and remove devices and work the switch', async () => {
  const run = sql => as('authenticated', sql, true)
  assert.equal((await run(`insert into public.allowed_devices (code, name) values ('ABCDEFGH', 'Laptop') returning name`)).length, 1)
  assert.equal((await run(`update public.allowed_devices set name = 'Mine' where code = '7KQ4M2XB' returning name`)).length, 1)
  assert.equal((await run(`delete from public.allowed_devices where code = '7KQ4M2XB' returning id`)).length, 1)
  assert.equal((await run(`update public.site_access set uk_ireland_only = false, updated_at = now() where id = true returning id`)).length, 1)
  await assert.rejects(run(`insert into public.allowed_devices (code, name) values ('abc', 'x')`), /check constraint/)
})
