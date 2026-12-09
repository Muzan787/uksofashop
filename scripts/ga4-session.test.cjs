// Run 16: consented GA4 session capture (utils/googleSessionCapture.ts and
// sessionCaptureDecision in utils/googleSession.ts). Pure, with fake timers.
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
  vm.runInNewContext(js, { module, exports: module.exports, require, Date, Number, JSON, Math, Promise })
  return module.exports
}
const { createSessionCapture, SESSION_RETRY_MS } = load('src/utils/googleSessionCapture.ts')
const { sessionCaptureDecision, googleSessionId } = load('src/utils/googleSession.ts')

function harness({ consent = 'granted', enabled = true, serverHasCookieAfter = 0 } = {}) {
  const sends = []; let timers = []; let clock = 0; let c = consent
  const cap = createSessionCapture({
    enabled,
    consent: () => c,
    send: async reason => { sends.push(reason); return clock >= serverHasCookieAfter },
    setTimer: (fn, ms) => { const t = { fn, at: clock + ms }; timers.push(t); return t },
    clearTimer: t => { timers = timers.filter(x => x !== t) },
  })
  const advance = async ms => {
    clock += ms
    for (const t of timers.filter(t => t.at <= clock)) { timers = timers.filter(x => x !== t); t.fn() }
    await new Promise(r => setImmediate(r))
  }
  return { cap, sends, advance, setConsent: v => { c = v }, timers: () => timers.length }
}

test('retries are at about 4 s and 10 s', () => assert.deepEqual([...SESSION_RETRY_MS], [4000, 10000]))

test('late gtag init: first retry finds no cookie, second captures, then stops', async () => {
  const h = harness({ serverHasCookieAfter: 9000 })
  h.cap.schedule()
  await h.advance(4000); assert.deepEqual(h.sends, ['retry_4s']); assert.equal(h.cap.isDone(), false)
  await h.advance(6000); assert.deepEqual(h.sends, ['retry_4s', 'retry_10s']); assert.equal(h.cap.isDone(), true)
  await h.cap.attempt('checkout'); await h.cap.attempt('order')
  assert.equal(h.sends.length, 2, 'no request after success')
})

test('SPA navigation: repeated checkout attempts and re-schedules never stack or duplicate', async () => {
  const h = harness({ serverHasCookieAfter: 0 })
  h.cap.schedule(); h.cap.schedule(); h.cap.schedule()
  assert.equal(h.timers(), 2, 'one pair of timers, not three')
  await Promise.all([h.cap.attempt('checkout'), h.cap.attempt('checkout')])
  assert.deepEqual(h.sends, ['checkout'], 'in-flight request is shared')
  assert.equal(h.timers(), 0, 'success cancels pending retries')
})

test('denied consent: nothing is ever sent', async () => {
  const h = harness({ consent: 'denied' })
  h.cap.schedule(); await h.advance(11000)
  await h.cap.attempt('checkout'); await h.cap.attempt('order')
  assert.deepEqual(h.sends, [])
})

test('withdrawn consent between retries: the later retry sends nothing', async () => {
  const h = harness({ serverHasCookieAfter: 99999 })
  h.cap.schedule(); await h.advance(4000)
  h.setConsent('denied'); h.cap.cancel(); await h.advance(6000)
  await h.cap.attempt('order')
  assert.deepEqual(h.sends, ['retry_4s'])
})

test('disabled build (QA / tracking off): nothing is sent', async () => {
  const h = harness({ enabled: false }); h.cap.schedule(); await h.advance(11000); await h.cap.attempt('order')
  assert.deepEqual(h.sends, [])
})

test('a failing request does not throw and can be retried', async () => {
  let n = 0
  const cap = createSessionCapture({ enabled: true, consent: () => 'granted', send: async () => { n++; if (n === 1) throw new Error('net'); return true }, setTimer: () => 0, clearTimer: () => {} })
  assert.equal(await cap.attempt('checkout'), false)
  assert.equal(await cap.attempt('order'), true)
})

const granted = { analytics_storage: 'granted', ad_user_data: 'granted', reason: 'granted', ga_session_id: null }
test('server decision: stores only on an explicit grant with both cookies', () => {
  assert.equal(sessionCaptureDecision(granted, '1765280000', '123.456'), 'store')
  assert.equal(sessionCaptureDecision(granted, null, '123.456'), 'no_cookie')
  assert.equal(sessionCaptureDecision(granted, '1765280000', null), 'no_cookie')
  assert.equal(sessionCaptureDecision(null, '1765280000', '123.456'), 'not_consented')
  assert.equal(sessionCaptureDecision({ ...granted, analytics_storage: 'denied', ad_user_data: 'denied', reason: 'revoked' }, '1765280000', '1.2'), 'not_consented')
  assert.equal(sessionCaptureDecision({ ...granted, reason: 'revoked' }, '1765280000', '1.2'), 'not_consented')
})

test('server decision: idempotent - an existing session is never replaced', () => {
  assert.equal(sessionCaptureDecision({ ...granted, ga_session_id: '1765270000' }, '1765280000', '1.2'), 'already')
})

test('cookie parser: GS1 and GS2 accepted, stale or future rejected', () => {
  const now = 1765280000 * 1000 + 60_000
  assert.equal(googleSessionId('GS1.1.1765280000.1.0.1765280000.0.0.0', now), '1765280000')
  assert.equal(googleSessionId('GS2.1.s1765280000$o1$g0$t1765280000', now), '1765280000')
  assert.equal(googleSessionId('GS1.1.1765180000.1.0', now), null, 'older than 24 h')
  assert.equal(googleSessionId('GS1.1.1765290000.1.0', now), null, 'in the future')
  assert.equal(googleSessionId(undefined, now), null)
})
