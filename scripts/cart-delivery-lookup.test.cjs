// Run 23.1: the basket's delivery check under races. Deterministic: every
// server answer is a promise the test resolves by hand, in any order.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const root = path.join(__dirname, '..')
function load(file) {
  const js = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const module = { exports: {} }
  vm.runInNewContext(js, { module, exports: module.exports, require })
  return module.exports
}
const { createCartDeliveryLookup } = load('src/utils/cartDeliveryLookup.ts')
const { normalisePostcode, isValidUkPostcode } = load('src/utils/postcode.ts')

function harness() {
  const calls = []
  const states = []
  const lookup = createCartDeliveryLookup({
    check: postcode => new Promise((resolve, reject) => calls.push({ postcode, resolve, reject })),
    normalise: normalisePostcode,
    isValid: isValidUkPostcode,
    onState: s => states.push(s),
  })
  return { lookup, calls, states, last: () => states[states.length - 1] }
}
const tick = () => new Promise(r => setImmediate(r))
const mainland = (postcode, fee = 0) => ({ status: 'mainland', postcode, fee })

test('valid, then cleared while the answer is on its way: not stuck on checking, old answer ignored', async () => {
  const h = harness()
  h.lookup.setPostcode('BB10 1AA')
  const pending = h.lookup.check()
  assert.equal(h.last().kind, 'checking')
  h.lookup.setPostcode('')
  assert.equal(h.last().kind, 'idle')
  h.calls[0].resolve(mainland('BB10 1AA'))
  assert.equal(await pending, null)
  await tick()
  assert.equal(h.last().kind, 'idle')
})

test('valid, then edited to half a postcode: idle, and the late answer is ignored', async () => {
  const h = harness()
  h.lookup.setPostcode('BB10 1AA')
  h.lookup.check()
  h.lookup.setPostcode('BB10 1')
  h.calls[0].resolve(mainland('BB10 1AA'))
  await tick()
  assert.equal(h.last().kind, 'idle')
})

test('A then B with answers coming back in reverse order: only B is shown', async () => {
  const h = harness()
  h.lookup.setPostcode('BB10 1AA')
  const a = h.lookup.check()
  h.lookup.setPostcode('EX1 1AA')
  const b = h.lookup.check()
  h.calls[1].resolve(mainland('EX1 1AA', 40))
  await tick()
  h.calls[0].resolve(mainland('BB10 1AA', 0))
  assert.equal(await a, null)
  const got = await b
  assert.equal(got.kind, 'done')
  assert.equal(got.result.postcode, 'EX1 1AA')
  assert.equal(h.last().result.fee, 40)
})

test('an older answer cannot clear a newer check', async () => {
  const h = harness()
  h.lookup.setPostcode('BB10 1AA')
  h.lookup.check()
  h.lookup.setPostcode('EX1 1AA')
  h.lookup.check()
  h.calls[0].resolve(mainland('BB10 1AA'))
  await tick()
  assert.equal(h.last().kind, 'checking')
  assert.equal(h.last().postcode, 'EX1 1AA')
})

test('network failure is "failed", never a checked answer; Try again sends a fresh request', async () => {
  const h = harness()
  h.lookup.setPostcode('BB10 1AA')
  const first = h.lookup.check()
  h.calls[0].reject(new Error('offline'))
  assert.equal((await first).kind, 'failed')
  const again = h.lookup.retry()
  assert.equal(h.calls.length, 2)
  h.calls[1].resolve(mainland('BB10 1AA'))
  assert.equal((await again).kind, 'done')
})

test('rapid presses of continue while the same postcode is checking send one request', async () => {
  const h = harness()
  h.lookup.setPostcode('BB10 1AA')
  const p1 = h.lookup.check()
  const p2 = h.lookup.check()
  const p3 = h.lookup.check()
  assert.equal(h.calls.length, 1)
  h.calls[0].resolve(mainland('BB10 1AA'))
  const [r1, r2, r3] = await Promise.all([p1, p2, p3])
  assert.equal(r1, r2)
  assert.equal(r2, r3)
  assert.equal(r1.kind, 'done')
})

test('an answer already in hand for the same postcode is reused, not asked again', async () => {
  const h = harness()
  h.lookup.setPostcode('bb10 1aa')
  const first = h.lookup.check()
  h.calls[0].resolve(mainland('BB10 1AA'))
  await first
  h.lookup.setPostcode('BB101AA')
  const again = await h.lookup.check()
  assert.equal(h.calls.length, 1)
  assert.equal(again.kind, 'done')
})

test('basket closed (unmount / back) mid-check: nothing more is shown', async () => {
  const h = harness()
  h.lookup.setPostcode('BB10 1AA')
  const pending = h.lookup.check()
  const shown = h.states.length
  h.lookup.dispose()
  h.calls[0].resolve(mainland('BB10 1AA'))
  assert.equal(await pending, null)
  assert.equal(h.states.length, shown)
})

test('blank postcode: nothing to check, nothing sent', async () => {
  const h = harness()
  h.lookup.setPostcode('')
  const s = await h.lookup.check()
  assert.equal(s.kind, 'idle')
  assert.equal(h.calls.length, 0)
})
