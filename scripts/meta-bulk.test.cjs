// Run 18: the owner's manual "Send all eligible Purchases / Delivered" buttons.
// Dispatcher behaviour against the same fake shop as meta-dispatch.test.cjs,
// the lease migration against real Postgres (PGlite), and source guards.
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

const { runMetaDispatch, MAX_PER_RUN_HARD } = load('src/utils/metaDispatch.ts')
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

const { PGlite } = require('@electric-sql/pglite')
const src = f => fs.readFileSync(path.join(root, f), 'utf8')
const MANUAL = { only: 'purchase', maxPerRun: 10, budgetMs: 40000 }

// ── The batch ────────────────────────────────────────────────────────────────

test('Purchases button: sends only Purchase events, oldest deadline first', async () => {
  const s = shop([
    order('new', { confirmed_at: ago(2) }),
    order('old', { status: 'delivered', confirmed_at: ago(100), delivered_at: ago(50) }),
  ])
  const r = await runMetaDispatch(s.deps, MANUAL)
  assert.deepEqual(s.meta.received, ['old-purchase', 'new-purchase'])
  assert.equal(r.accepted, 2)
  assert.equal(s.db.get('old').delivered_event_sent_at, null)
})

test('Delivered button: sends only OrderDelivered for genuinely delivered orders', async () => {
  const s = shop([
    order('confirmedOnly', { confirmed_at: ago(5) }),
    order('delivered', { status: 'delivered', confirmed_at: ago(60), delivered_at: ago(20), purchase_event_sent_at: ago(59) }),
    order('markedButNoTime', { status: 'delivered', delivered_at: null }),
  ])
  const r = await runMetaDispatch(s.deps, { ...MANUAL, only: 'delivered' })
  assert.deepEqual(s.meta.received, ['delivered-delivered'])
  assert.equal(r.accepted, 1)
})

test('zero eligible: nothing is sent and the receipt says so', async () => {
  const s = shop([order('a', { purchase_event_sent_at: ago(1) })])
  const r = await runMetaDispatch(s.deps, MANUAL)
  assert.equal(r.ready, 0)
  assert.equal(s.meta.received.length, 0)
})

test('denied, withdrawn and missing consent, expired, cancelled, test and held are skipped', async () => {
  const s = shop([
    order('ok'), order('denied'), order('nochoice'), order('nomatch'),
    order('old', { confirmed_at: ago(24 * 8) }), order('cancel', { status: 'cancelled' }),
    order('qa', { is_test: true }), order('held', { meta_signal_holds: { state: 'hold' } }),
  ])
  s.consent.set('denied', 'denied_or_withdrawn')
  s.consent.set('nochoice', 'missing_choice')
  s.consent.set('nomatch', 'missing_identity')
  await runMetaDispatch(s.deps, MANUAL)
  assert.deepEqual(s.meta.received, ['ok-purchase'])
})

test('consent revoked after the page loaded: the server re-check wins, nothing is sent or marked sent', async () => {
  const s = shop([order('a')])
  const realSend = s.deps.send
  s.deps.send = async (id, kind) => { s.consent.set(id, 'denied_or_withdrawn'); return realSend(id, kind) }
  const r = await runMetaDispatch(s.deps, MANUAL)
  assert.equal(s.meta.received.length, 0)
  assert.equal(s.db.get('a').purchase_event_sent_at, null)
  assert.equal(r.notSent, 1)
})

test('repeat press: the second press after a batch sends nothing more', async () => {
  const s = shop([order('a'), order('b')])
  await runMetaDispatch(s.deps, MANUAL)
  const r2 = await runMetaDispatch(s.deps, MANUAL)
  assert.equal(r2.ready, 0)
  assert.equal(s.meta.received.length, 2)
})

test('concurrent tabs: two presses at once - the lease lets one work on each event, Meta gets each once', async () => {
  const s = shop([order('a'), order('b'), order('c')])
  const [r1, r2] = await Promise.all([runMetaDispatch(s.deps, MANUAL), runMetaDispatch(s.deps, MANUAL)])
  assert.deepEqual([...s.meta.received].sort(), ['a-purchase', 'b-purchase', 'c-purchase'])
  assert.equal(r1.accepted + r2.accepted, 3)
  assert.equal(s.attempts.length, 3)
})

test('bulk racing a single Send button on the same event: one claim wins, Meta gets it once', async () => {
  let s
  s = shop([order('a')], { onClaim: async () => { await s.sender('a', 'purchase', false) } })
  await runMetaDispatch(s.deps, MANUAL)
  assert.deepEqual(s.meta.received, ['a-purchase'])
  assert.equal(s.attempts.length, 1)
})

test('partial failure: accepted, refused and unclear replies are each counted, and the batch carries on', async () => {
  const s = shop([order('a', { confirmed_at: ago(30) }), order('b', { confirmed_at: ago(20) }), order('c', { confirmed_at: ago(10) })], {
    metaScript: id => (id === 'b-purchase' ? 'rejected' : id === 'c-purchase' ? 'ambiguous' : 'accepted'),
  })
  const r = await runMetaDispatch(s.deps, MANUAL)
  assert.equal(r.accepted, 1)
  assert.equal(r.rejected, 1)
  assert.equal(r.ambiguous, 1)
  // Every attempt keeps its receipt; nothing is deleted.
  assert.equal(s.attempts.length, 3)
})

test('lost reply: an unclear send is retried later only through the safe policy (same event id, after backoff)', async () => {
  const s = shop([order('a')], { metaScript: (id, n) => (n === 0 ? 'ambiguous' : 'accepted') })
  await runMetaDispatch(s.deps, MANUAL)
  const early = await runMetaDispatch(s.deps, MANUAL) // inside the 10-minute backoff
  assert.equal(early.retried, 0)
  s.setNow(NOW + 11 * 60e3)
  const later = await runMetaDispatch(s.deps, MANUAL)
  assert.equal(later.retried, 1)
  assert.deepEqual(s.meta.received, ['a-purchase']) // Meta de-duplicates the same event id
})

test('stale pending receipt (reply lost) counts as unclear; a fresh pending one is left alone', async () => {
  const s = shop([order('a', { purchase_event_sent_at: ago(1) })])
  s.attempts.push({ order_id: 'a', event_name: 'Purchase', status: 'pending', created_at: new Date(NOW - 2 * 60e3).toISOString(), response_metadata: { outcome: 'pending' } })
  const fresh = await runMetaDispatch(s.deps, MANUAL)
  assert.equal(fresh.retried, 0)
  s.setNow(NOW + 25 * 60e3)
  const stale = await runMetaDispatch(s.deps, MANUAL)
  assert.equal(stale.retried, 1)
})

test('batch cap: one press sends at most 10; the rest are reported as remaining, not scheduled', async () => {
  const s = shop(Array.from({ length: 13 }, (_, i) => order(`o${i}`, { confirmed_at: ago(i + 1) })))
  const r = await runMetaDispatch(s.deps, MANUAL)
  assert.equal(r.accepted, 10)
  assert.equal(r.remaining, 3)
  assert.ok(r.nextDeadline)
})

test('timeout budget: no new send starts after the budget; the rest stay remaining', async () => {
  const s = shop([order('a', { confirmed_at: ago(3) }), order('b', { confirmed_at: ago(2) }), order('c', { confirmed_at: ago(1) })])
  let t = NOW
  s.deps.now = () => t
  const realSend = s.deps.send
  s.deps.send = async (id, kind) => { t += 30000; return realSend(id, kind) }
  const r = await runMetaDispatch(s.deps, { ...MANUAL, budgetMs: 40000 })
  assert.equal(r.accepted, 2)
  assert.equal(r.remaining, 1)
})

test('a caller can never raise the batch above the hard cap', async () => {
  const s = shop(Array.from({ length: 30 }, (_, i) => order(`o${i}`)))
  const r = await runMetaDispatch(s.deps, { ...MANUAL, maxPerRun: 1000 })
  assert.equal(r.accepted, MAX_PER_RUN_HARD)
})

// ── Server action, page and automatic switch (source guards) ─────────────────

test('the bulk action checks the admin role first, then production server and Live mode, and reuses the canonical sender', () => {
  const a = src('src/app/actions/metaBulk.ts').replace(/^\s*\/\/.*$/gm, '')
  assert.match(a, /^'use server'/m)
  const guard = a.indexOf('adminGuard()')
  assert.ok(guard > 0 && guard < a.indexOf('runMetaDispatch('))
  assert.match(a, /isServerTrackingEnabled\(\)/)
  assert.match(a, /getTrackingMode\(\)\) !== 'live'/)
  assert.match(a, /metaDispatchDeps\('manual'/)
  assert.doesNotMatch(a, /meta_auto_send|cron|setInterval|setTimeout/)
  // No direct writes to the sent flags from the action.
  assert.doesNotMatch(a, /_event_sent_at/)
})

test('manual mode skips only the automatic switch; the automatic job still needs it', () => {
  const j = src('src/utils/jobs/metaConversions.ts')
  assert.match(j, /if \(!isServerTrackingEnabled\(\)\) return false\s+if \(\(await getTrackingMode\(\)\) !== 'live'\) return false\s+if \(mode === 'manual'\) return true/)
  assert.match(j, /meta_auto_send === true/)
  assert.match(j, /reportOrderConversion\(orderId, kind\)/)
})

test('the page shows both buttons with live counts; zero eligible disables the button', () => {
  const p = src('src/app/admin/meta/page.tsx')
  assert.match(p, /<MetaBulkSend purchase=\{bulkPreview\('purchase'\)\} delivered=\{bulkPreview\('delivered'\)\} \/>/)
  const b = src('src/app/admin/meta/MetaBulkSend.tsx')
  assert.match(b, /disabled=\{\(n === 0 && retries === 0\) \|\| pending\}/)
  assert.match(b, /Send all eligible Purchases/)
  assert.match(b, /Send all eligible Delivered/)
  assert.match(b, /Yes, send now/)
  // The single per-order buttons are still there.
  assert.match(p, /label="Send Purchase to Meta"/)
  assert.match(p, /label="Send Delivered to Meta"/)
})

test('the automatic switch is not offered while automatic sending is not installed', () => {
  const c = src('src/app/admin/meta/MetaAutoSendCard.tsx')
  assert.match(c, /\{installed && <MetaAutoSendSwitch/)
})

test('the Run 18 migration adds no automatic switch and no schedule', () => {
  const m = src('supabase/migrations/20261209211005_run18_meta_manual_bulk_lease.sql').replace(/--.*$/gm, '')
  assert.doesNotMatch(m, /meta_auto_send|cron\.|set_meta_auto_send/)
  for (const f of fs.readdirSync(path.join(root, 'supabase/migrations'))) {
    const body = src(`supabase/migrations/${f}`).replace(/--.*$/gm, '')
    assert.doesNotMatch(body, /meta_auto_send|job-meta-conversions/, f)
  }
})

// ── The migration on real Postgres ───────────────────────────────────────────

const O1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
async function freshDb() {
  const db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table public.orders (id uuid primary key);
    create table public.conversion_events (
      id uuid primary key default gen_random_uuid(), order_id uuid, platform text, event_name text,
      event_id text, status text, created_at timestamptz default now(), response_metadata jsonb);
    grant select, insert, update on public.conversion_events to service_role;
    insert into public.orders values ('${O1}');
    insert into public.conversion_events (order_id, platform, event_name, event_id, status) values
      ('${O1}', 'meta', 'Purchase', 'E1', 'sent'), ('${O1}', 'meta', 'Purchase', 'E1', 'failed');
  `)
  await db.exec(src('supabase/migrations/20261209211005_run18_meta_manual_bulk_lease.sql'))
  return db
}
const claim = (db, holder, secs = 300) =>
  db.query(`select public.claim_meta_dispatch_lease('${O1}', 'purchase', '${holder}', ${secs}) as ok`).then(r => r.rows[0].ok)

test('PG: the migration applies over existing receipts and keeps them', async () => {
  const db = await freshDb()
  const { rows } = await db.query('select count(*)::int n from public.conversion_events')
  assert.equal(rows[0].n, 2)
})

test('PG: a lease is exclusive until released or expired; release frees only the holder’s own', async () => {
  const db = await freshDb()
  assert.equal(await claim(db, 'tab1'), true)
  assert.equal(await claim(db, 'tab2'), false)
  const other = await db.query(`select public.release_meta_dispatch_lease('${O1}', 'purchase', 'tab2') as ok`)
  assert.equal(other.rows[0].ok, false)
  assert.equal(await claim(db, 'tab2'), false)
  await db.query(`select public.release_meta_dispatch_lease('${O1}', 'purchase', 'tab1')`)
  assert.equal(await claim(db, 'tab2'), true)
  await db.exec(`update public.meta_dispatch_leases set expires_at = now() - interval '1 second'`)
  assert.equal(await claim(db, 'tab3'), true) // a crashed holder's lease expires
})

test('PG: bad lease input is refused', async () => {
  const db = await freshDb()
  await assert.rejects(db.query(`select public.claim_meta_dispatch_lease('${O1}', 'refund', 'x', 300)`), /BAD_LEASE/)
  await assert.rejects(claim(db, 'x', 5), /BAD_LEASE/)
})

test('PG: one pending receipt per order+event; a second sender is refused with 23505', async () => {
  const db = await freshDb()
  const ins = status => db.query(`insert into public.conversion_events (order_id, platform, event_name, event_id, status) values ('${O1}', 'meta', 'Purchase', 'E2', '${status}')`)
  await ins('pending')
  await assert.rejects(ins('pending'), e => e.code === '23505')
  await ins('sent') // finalised and other statuses are unaffected
})

test('PG: shop users (anon, authenticated) cannot read leases or call the lease functions; service_role can', async () => {
  const db = await freshDb()
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`set role ${role}`)
    await assert.rejects(db.query('select * from public.meta_dispatch_leases'), /permission denied/)
    await assert.rejects(claim(db, 'evil'), /permission denied/)
    await db.exec('reset role')
  }
  await db.exec('set role service_role')
  assert.equal(await claim(db, 'svc'), true)
  await db.exec('reset role')
})

test('PG: rollback removes only the Run 18 objects and keeps every receipt', async () => {
  const db = await freshDb()
  await db.exec(src('supabase/not-applied/20261209211005_run18_meta_manual_bulk_lease.rollback.sql'))
  const t = await db.query(`select count(*)::int n from information_schema.tables where table_name='meta_dispatch_leases'`)
  assert.equal(t.rows[0].n, 0)
  const r = await db.query('select count(*)::int n from public.conversion_events')
  assert.equal(r.rows[0].n, 2)
  // Re-applying after a rollback works (forward-compatible).
  await db.exec(src('supabase/migrations/20261209211005_run18_meta_manual_bulk_lease.sql'))
})
