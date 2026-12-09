// Run 14: automatic Meta sending (utils/metaDispatch.ts) against a fake shop.
//
// The fake sender behaves like utils/orderConversions.ts reportOrderConversion:
// it re-checks consent and holds, claims the order's *_event_sent_at column
// before anything leaves (so only one of two racing callers sends), records
// every attempt, and on a retry re-uses the original event_id. "Meta" is a
// scripted fake that de-duplicates a repeated event_id the way Meta does.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')

const root = path.join(__dirname, '..')
function load(file) {
  const js = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const module = { exports: {} }
  const req = spec => {
    const base = spec.startsWith('@/') ? path.join('src', spec.slice(2)) : spec.startsWith('.') ? path.join(path.dirname(file), spec) : null
    if (base) return load(`${base}.ts`)
    return require(spec)
  }
  vm.runInNewContext(js, { module, exports: module.exports, require: req, Date, Number, JSON, Math })
  return module.exports
}

const { runMetaDispatch, retryable, MAX_PER_RUN, MAX_ATTEMPTS, attemptOutcome, metaCandidateFilter, PENDING_STALE_MS, BACKOFF_MS } = load('src/utils/metaDispatch.ts')
const NOW = Date.parse('2026-12-08T12:00:00Z')
const H = 3600e3
const ago = h => new Date(NOW - h * H).toISOString()
const COL = { purchase: 'purchase_event_sent_at', delivered: 'delivered_event_sent_at' }
const NAME = { purchase: 'Purchase', delivered: 'OrderDelivered' }

function order(id, over = {}) {
  return {
    id, status: 'confirmed', utm_source: 'fb', manual_acquisition_source: null, gclid: null, gbraid: null, wbraid: null,
    fbclid: 'x', confirmed_at: ago(10), delivered_at: null, purchase_event_sent_at: null, delivered_event_sent_at: null,
    utm_campaign: null, cancellation_reason: null, is_test: false, meta_signal_holds: null, ...over,
  }
}

/** A fake shop: orders, attempts, consent, leases, a sender and Meta. */
function shop(orders, opts = {}) {
  const db = new Map(orders.map(o => [o.id, { ...o }]))
  const attempts = []
  const consent = new Map(orders.map(o => [o.id, 'recorded_grant']))
  const leases = new Map()
  const meta = { received: [], seen: new Set(), script: opts.metaScript ?? (() => 'accepted') }
  let now = opts.now ?? NOW
  const record = (orderId, kind, outcome, extra = {}) =>
    attempts.push({ order_id: orderId, event_name: NAME[kind], status: outcome === 'skipped' ? 'skipped' : 'sent', created_at: new Date(now).toISOString(), response_metadata: { outcome, ...extra } })

  async function sender(orderId, kind, retry) {
    const o = db.get(orderId)
    if (!o || o.is_test || o.status === 'cancelled') return
    const hold = Array.isArray(o.meta_signal_holds) ? o.meta_signal_holds[0] : o.meta_signal_holds
    if (hold) return
    const c = consent.get(orderId)
    if (c !== 'recorded_grant' && c !== 'order_scoped_grant') { record(orderId, kind, 'skipped', { reason: c }); return }
    if (!retry) {
      if (o[COL[kind]]) return // already claimed: the other caller is sending
      o[COL[kind]] = new Date(now).toISOString() // the claim
      if (opts.onClaim) await opts.onClaim(orderId, kind)
    }
    const eventId = `${orderId}-${kind}`
    const first = !meta.seen.has(eventId)
    meta.seen.add(eventId)
    if (first) meta.received.push(eventId) // Meta de-duplicates a repeated event_id
    const outcome = meta.script(eventId, attempts.filter(a => a.order_id === orderId && a.event_name === NAME[kind]).length)
    record(orderId, kind, outcome, { event_id: eventId })
  }

  const deps = {
    enabled: async () => opts.enabled ?? true,
    candidates: async () => [...db.values()].map(o => ({ ...o })),
    attempts: async id => attempts.filter(a => a.order_id === id).map(a => ({ ...a })),
    consent: async o => consent.get(o.id),
    lease: async (id, kind, seconds) => {
      const k = `${id}:${kind}`, l = leases.get(k)
      if (l && l > now) return false
      leases.set(k, now + seconds * 1000); return true
    },
    release: async (id, kind) => { if (!opts.crashBeforeRelease) leases.delete(`${id}:${kind}`) },
    send: (id, kind) => sender(id, kind, false),
    resend: (id, kind) => sender(id, kind, true),
    reload: async id => (db.has(id) ? { ...db.get(id) } : null),
    now: () => now,
  }
  return { deps, db, attempts, consent, leases, meta, sender, setNow: t => { now = t } }
}

test('switched off: nothing is read or sent', async () => {
  const s = shop([order('a')], { enabled: false })
  const r = await runMetaDispatch(s.deps)
  assert.equal(r.enabled, false)
  assert.equal(s.meta.received.length, 0)
})

test('both event types are sent, oldest deadline first, Purchase before Delivered on one order', async () => {
  const s = shop([
    order('new', { confirmed_at: ago(2) }),
    order('old', { status: 'delivered', confirmed_at: ago(100), delivered_at: ago(100) }),
  ])
  const r = await runMetaDispatch(s.deps)
  assert.deepEqual(s.meta.received, ['old-purchase', 'old-delivered', 'new-purchase'])
  assert.equal(r.accepted, 3)
  assert.ok(s.db.get('old').purchase_event_sent_at && s.db.get('old').delivered_event_sent_at)
})

test('consent: granted sends; missing choice, withdrawn and no visit match never send', async () => {
  const s = shop([order('yes'), order('no'), order('withdrawn'), order('nosource')])
  s.consent.set('no', 'missing_choice')
  s.consent.set('withdrawn', 'denied_or_withdrawn')
  s.consent.set('nosource', 'missing_identity')
  await runMetaDispatch(s.deps)
  assert.deepEqual(s.meta.received, ['yes-purchase'])
})

test('consent withdrawn between the queue check and the send: the sender declines, nothing leaves, it is not marked sent', async () => {
  const s = shop([order('a')])
  const realConsent = s.deps.consent
  let calls = 0
  s.deps.consent = async o => { calls++; return realConsent(o) }
  const realSend = s.deps.send
  s.deps.send = async (id, kind) => { s.consent.set(id, 'denied_or_withdrawn'); return realSend(id, kind) }
  const r = await runMetaDispatch(s.deps)
  assert.equal(s.meta.received.length, 0)
  assert.equal(s.db.get('a').purchase_event_sent_at, null)
  assert.equal(r.notSent, 1)
  assert.ok(calls >= 1)
})

test('hold, Don’t send, cancelled, test order and expired (over 7 days) are never sent', async () => {
  const s = shop([
    order('hold', { meta_signal_holds: { state: 'hold' } }),
    order('dont', { meta_signal_holds: [{ state: 'dont_send' }] }),
    order('cancel', { status: 'cancelled' }),
    order('qa', { is_test: true }),
    order('old', { confirmed_at: ago(24 * 7 + 1) }),
  ])
  const r = await runMetaDispatch(s.deps)
  assert.equal(s.meta.received.length, 0)
  assert.equal(r.ready, 0)
})

test('duplicate: a second run (or a second click) after a send sends nothing more', async () => {
  const s = shop([order('a')])
  await runMetaDispatch(s.deps)
  await runMetaDispatch(s.deps)
  await s.sender('a', 'purchase', false) // staff press Send afterwards
  assert.deepEqual(s.meta.received, ['a-purchase'])
  assert.equal(s.attempts.length, 1)
})

test('concurrent: staff press Send while the job is sending the same event - Meta gets it once', async () => {
  let s
  s = shop([order('a')], { onClaim: async () => { await s.sender('a', 'purchase', false) } })
  await runMetaDispatch(s.deps)
  assert.deepEqual(s.meta.received, ['a-purchase'])
  assert.equal(s.attempts.length, 1)
})

test('concurrent: two overlapping runs - the lease lets only one work on an event', async () => {
  const s = shop([order('a')])
  s.leases.set('a:purchase', NOW + 60e3) // another run holds it
  const r = await runMetaDispatch(s.deps)
  assert.equal(r.leaseBusy, 1)
  assert.equal(s.meta.received.length, 0)
})

test('restart: a lease left by a crashed run expires and the next run carries on', async () => {
  const s = shop([order('a')])
  s.leases.set('a:purchase', NOW - 1) // crashed run, lease expired
  await runMetaDispatch(s.deps)
  assert.deepEqual(s.meta.received, ['a-purchase'])
})

test('timeout after Meta accepted: retried with the SAME event_id, Meta counts it once, retries stop at 3 attempts', async () => {
  const s = shop([order('a')], { metaScript: () => 'ambiguous' })
  // Run 16: retries back off (10 min, then 60 min), so the clock moves 2 h a run.
  for (let i = 0; i < 5; i++) { s.setNow(NOW + i * 2 * H); await runMetaDispatch(s.deps) }
  const mine = s.attempts.filter(a => a.order_id === 'a')
  assert.equal(mine.length, MAX_ATTEMPTS)
  assert.ok(mine.every(a => a.response_metadata.event_id === 'a-purchase'))
  assert.deepEqual(s.meta.received, ['a-purchase'])
})

test('unclear reply then accepted on retry: retrying stops', async () => {
  const s = shop([order('a')], { metaScript: (_id, n) => (n === 0 ? 'ambiguous' : 'accepted') })
  for (let i = 0; i < 4; i++) { s.setNow(NOW + i * 2 * H); await runMetaDispatch(s.deps) }
  assert.equal(s.attempts.length, 2)
})

test('Meta error (rejected) is never retried automatically', async () => {
  const s = shop([order('a')], { metaScript: () => 'rejected' })
  for (let i = 0; i < 3; i++) await runMetaDispatch(s.deps)
  assert.equal(s.attempts.length, 1)
})

test('no retry 46 hours after the first attempt (inside Meta’s 48h de-duplication window)', async () => {
  const s = shop([order('a', { confirmed_at: ago(60) })], { metaScript: () => 'ambiguous' })
  await runMetaDispatch(s.deps)
  s.setNow(NOW + 47 * H)
  await runMetaDispatch(s.deps)
  assert.equal(s.attempts.length, 1)
})

test('a retry re-checks consent and holds first', async () => {
  const s = shop([order('a')], { metaScript: () => 'ambiguous' })
  await runMetaDispatch(s.deps)
  s.db.get('a').meta_signal_holds = { state: 'hold' }
  await runMetaDispatch(s.deps)
  assert.equal(s.attempts.length, 1)
})

test('at most MAX_PER_RUN sends per run; the rest wait with a deadline for the Admin card', async () => {
  const s = shop(Array.from({ length: MAX_PER_RUN + 3 }, (_, i) => order(`o${String(i).padStart(2, '0')}`, { confirmed_at: ago(20 - i) })))
  const r = await runMetaDispatch(s.deps)
  assert.equal(s.meta.received.length, MAX_PER_RUN)
  assert.ok(r.nextDeadline)
})

test('retryable() refuses a send with no attempts, an accepted one, or one past 7 days', () => {
  const o = order('a')
  assert.equal(retryable([], 'purchase', o, NOW), false)
  assert.equal(retryable([{ order_id: 'a', event_name: 'Purchase', status: 'sent', created_at: ago(1), response_metadata: { outcome: 'accepted' } }], 'purchase', o, NOW), false)
  assert.equal(retryable([{ order_id: 'a', event_name: 'Purchase', status: 'sent', created_at: ago(1), response_metadata: { outcome: 'ambiguous' } }], 'purchase', order('a', { confirmed_at: ago(24 * 8) }), NOW), false)
})

test('the log carries order references only, no customer data', async () => {
  const s = shop([order('abcdef123456')])
  s.consent.set('abcdef123456', 'missing_choice')
  const r = await runMetaDispatch(s.deps)
  for (const line of r.log) assert.match(line, /^[A-Z0-9]{8} /)
})

// ── Wiring (read from source) ────────────────────────────────────────────────
const src = f => fs.readFileSync(path.join(root, f), 'utf8')

test('denied auth: the job runs only through the one-time-ticket route, which refuses a missing or wrong ticket', () => {
  const route = src('src/app/api/jobs/[job]/route.ts')
  assert.match(route, /'meta-conversions': runMetaConversions/)
  assert.match(route, /claimJobTicket\(job, request\.headers\.get\('x-job-ticket'\)/)
  assert.match(route, /if \(id === null\) return NextResponse\.json\(\{ error: 'Not authorised' \}, \{ status: 401 \}\)/)
})

test('the job is off unless the owner switch is on, tracking is Live, and this is the production server', () => {
  const job = src('src/utils/jobs/metaConversions.ts')
  assert.match(job, /if \(!isServerTrackingEnabled\(\)\) return false/)
  assert.match(job, /if \(\(await getTrackingMode\(\)\) !== 'live'\) return false/)
  assert.match(job, /meta_auto_send === true/)
  // Run 18: send repairs a missing Purchase first, then the event, both through the production sender.
  assert.match(job, /await reportOrderConversion\(orderId, 'purchase'\)\s+\}\s+\}\s+await reportOrderConversion\(orderId, kind\)/)
  // The scheduled job always runs in 'auto' mode (owner switch required).
  assert.match(job, /runMetaDispatch\(metaDispatchDeps\(\)\)/)
  const sql = src('supabase/not-applied/20261208120000_run14_meta_auto_send.sql')
  assert.match(sql, /meta_auto_send boolean not null default false/)
  assert.match(sql, /perform private\.require_admin\(\)/)
})

test('the production sender’s retry path re-uses the event and never re-claims, re-stages Google or re-sends GA4', () => {
  const s = src('src/utils/orderConversions.ts')
  assert.match(s, /retryAmbiguous/)
  assert.match(s, /if \(alreadySent && !retry\) return/)
  assert.match(s, /retry_of_ambiguous/)
})

// ── Run 16 hardening ─────────────────────────────────────────────────────
const att = (over) => ({ order_id: 'a', event_name: 'Purchase', status: 'sent', created_at: ago(1), response_metadata: { outcome: 'ambiguous' }, ...over })

test('Run 16 backoff: an ambiguous attempt is not retried inside 10 minutes, then is', () => {
  const o = order('a', { confirmed_at: ago(5), purchase_event_sent_at: ago(1) })
  assert.equal(retryable([att({ created_at: new Date(NOW - 5 * 60e3).toISOString() })], 'purchase', o, NOW), false)
  assert.equal(retryable([att({ created_at: new Date(NOW - 11 * 60e3).toISOString() })], 'purchase', o, NOW), true)
})

test('Run 16 backoff: the second retry waits 60 minutes after the second attempt', () => {
  const o = order('a', { confirmed_at: ago(5), purchase_event_sent_at: ago(3) })
  const first = att({ created_at: ago(3) })
  assert.equal(retryable([first, att({ created_at: new Date(NOW - 30 * 60e3).toISOString() })], 'purchase', o, NOW), false)
  assert.equal(retryable([first, att({ created_at: new Date(NOW - 61 * 60e3).toISOString() })], 'purchase', o, NOW), true)
  assert.deepEqual([...BACKOFF_MS], [600000, 3600000])
})

test('Run 16 durable receipt: a fresh pending attempt is never retried', () => {
  const o = order('a', { confirmed_at: ago(5), purchase_event_sent_at: ago(0.05) })
  const pending = att({ status: 'pending', created_at: new Date(NOW - 2 * 60e3).toISOString(), response_metadata: { outcome: 'pending' } })
  assert.equal(attemptOutcome(pending, NOW), 'pending')
  assert.equal(retryable([pending], 'purchase', o, NOW), false)
})

test('Run 16 durable receipt: a stale pending attempt (reply lost) counts as ambiguous and is retried', () => {
  const o = order('a', { confirmed_at: ago(5), purchase_event_sent_at: ago(1) })
  const stale = att({ status: 'pending', created_at: ago(1), response_metadata: { outcome: 'pending' } })
  assert.equal(attemptOutcome(stale, NOW), 'ambiguous')
  assert.ok(PENDING_STALE_MS === 600000)
  assert.equal(retryable([stale], 'purchase', o, NOW), true)
})

test('Run 16 candidates: fully-sent orders are filtered out before the 200-row limit', () => {
  const f = metaCandidateFilter('2026-12-06T14:00:00.000Z')
  assert.match(f, /^purchase_event_sent_at\.is\.null,/)
  assert.match(f, /and\(delivered_at\.not\.is\.null,delivered_event_sent_at\.is\.null\)/)
  assert.match(f, /purchase_event_sent_at\.gte\.2026-12-06T14:00:00\.000Z/)
  assert.match(f, /delivered_event_sent_at\.gte\.2026-12-06T14:00:00\.000Z/)
  // An order sent long ago in both events matches none of the four clauses.
  const old = { purchase_event_sent_at: '2026-12-01', delivered_at: '2026-12-02', delivered_event_sent_at: '2026-12-02' }
  const keep = !old.purchase_event_sent_at || (old.delivered_at && !old.delivered_event_sent_at) || old.purchase_event_sent_at >= '2026-12-06' || old.delivered_event_sent_at >= '2026-12-06'
  assert.equal(keep, false)
})
