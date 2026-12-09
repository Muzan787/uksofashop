// Run 16 storefront changes: colour labels, and source-level guards on the
// product page pieces (rendered checks live in the Playwright QA script).
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const root = path.join(__dirname, '..')
const src = f => fs.readFileSync(path.join(root, f), 'utf8')
function load(file) {
  const js = ts.transpileModule(src(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const module = { exports: {} }
  vm.runInNewContext(js, { module, exports: module.exports, require })
  return module.exports
}
const { colourName, variantDisplayLabel, isRgbColourValue } = load('src/utils/colourLabel.ts')

test('Bishop RGB colour falls back to its material', () => {
  assert.equal(isRgbColourValue('145, 122, 107'), true)
  assert.equal(isRgbColourValue('rgb(145,122,107)'), true)
  assert.equal(colourName('145, 122, 107', 'Tokyo fabric'), 'Tokyo fabric')
  assert.equal(variantDisplayLabel('145, 122, 107', 'Tokyo fabric'), 'Tokyo fabric')
  assert.equal(variantDisplayLabel('145, 122, 107', null), 'Fabric')
})
test('real colour names pass through unchanged', () => {
  assert.equal(colourName('Grey', 'Fabric'), 'Grey')
  assert.equal(variantDisplayLabel('Grey', 'Fabric'), 'Grey Fabric')
  assert.equal(variantDisplayLabel('Elephant Grey', 'Leather'), 'Elephant Grey Leather')
  assert.equal(isRgbColourValue('Tan Faux Leather'), false)
  assert.equal(isRgbColourValue('3+2'), false)
})
// Run 17 (owner direction, 9 Dec): shorter product page. The Run 16 chips
// under the price, the boxed photo-request row and the collection style chips
// are removed; the original compact treatments are restored. These tests
// replace the Run 16 ones that asserted the removed pieces existed.
test('Run 17: "More pictures & videos" is back in its original place (on the phone photo, link under it on desktop)', () => {
  const g = src('src/components/Product/Gallery.tsx')
  const overlay = g.slice(g.indexOf('justify-between gap-2 px-3 pb-2'), g.indexOf('aria-label="Open the full-size photograph"'))
  assert.ok(overlay.includes('photoRequest.href'), 'phone pill on the photograph, as before Run 16')
  assert.ok(g.includes('More pictures &amp; videos'), "owner's wording kept")
  assert.match(g, /Want more pictures or videos of this \{noun\}\? Ask on WhatsApp/)
  assert.ok(!g.includes('data-testid="photo-request"'), 'no extra boxed row under the gallery')
  // Same href and prefilled message: both links use photoRequest.href.
  assert.equal((g.match(/href=\{photoRequest\.href\}/g) || []).length, 2)
})
test('Run 17: no extra chips under the price; the original one-line payment / UK-made note is back', () => {
  const b = src('src/components/Product/BuyBox.tsx')
  assert.ok(!/TrustChip/.test(b), 'no trust chips')
  assert.ok(!/returns\.short/.test(b), 'no blanket returns badge')
  assert.ok(!/fabricCount/.test(b))
  assert.match(b, /\{PROMISES\.payment\.label\}, no card needed/)
  assert.match(b, /product\.origin === 'uk' && \(/)
  assert.ok(!/70\+/.test(b), 'no "70+"')
  const p = src('src/components/Product/ProductPageClient.tsx')
  assert.ok(!/fabricCount=/.test(p))
})
test('no new free-delivery, "usually" or urgency wording in the product pieces', () => {
  for (const f of ['src/components/Product/BuyBox.tsx', 'src/components/Product/FabricChoice.tsx', 'src/components/Category/FilterSidebar.tsx']) {
    assert.ok(!/usually £|only \d+ left|ends tonight|hurry|free delivery/i.test(src(f)), f)
  }
})
test('fabric preview: real chooser fabrics, five when five exist, accurate remainder', () => {
  const f = src('src/components/Product/FabricChoice.tsx')
  assert.match(f, /collections\.map\(c => c\.fabrics\[0\]\)/)
  assert.match(f, /const PREVIEW = 5/)
  assert.match(f, /const remaining = total - preview\.length/)
  assert.match(f, /loading="lazy"/)
  // Mirror of the component's selection, run on real shapes.
  const pick = (collections) => {
    const preview = collections.map(c => c.fabrics[0]).filter(Boolean).slice(0, 5)
    for (const c of collections) for (const x of c.fabrics) { if (preview.length >= 5) break; if (!preview.some(p => p.id === x.id)) preview.push(x) }
    return preview
  }
  const lib = (sizes) => sizes.map((n, ci) => ({ fabrics: Array.from({ length: n }, (_, i) => ({ id: `${ci}-${i}` })) }))
  const seven = lib([10, 10, 10, 10, 10, 10, 10]) // 70 fabrics, 7 ranges
  assert.equal(pick(seven).length, 5); assert.equal(70 - pick(seven).length, 65)
  assert.deepEqual(pick(seven).map(x => x.id), ['0-0', '1-0', '2-0', '3-0', '4-0'])
  const two = lib([3, 40])
  assert.equal(pick(two).length, 5)
  assert.equal(new Set(pick(two).map(x => x.id)).size, 5, 'no repeats')
  assert.equal(pick(lib([2])).length, 2, 'never more than exist')
})
test('Run 17: the collection page has no quick style chips; the original filter sheet is unchanged', () => {
  const f = src('src/components/Category/FilterSidebar.tsx')
  assert.ok(!/quick-style-chips/.test(f))
})
test('Meta sender writes the pending receipt BEFORE calling Meta, and finalises it after', () => {
  const s = src('src/utils/orderConversions.ts')
  const pending = s.indexOf("status: 'pending' as const")
  const call = s.indexOf('sendCapiEvent({')
  const finalise = s.indexOf(".update(metaRow).eq('id', pendingId)")
  assert.ok(pending > 0 && call > 0 && finalise > 0)
  assert.ok(pending < call, 'pending row precedes the provider call')
  assert.ok(call < finalise, 'finalised after the reply')
  assert.match(s, /pendingError\?\.code === '23505'\) return/)
})
test('auto-send stays OFF by default and nothing schedules it', () => {
  const m = src('supabase/not-applied/20261208120000_run14_meta_auto_send.sql')
  assert.match(m, /meta_auto_send boolean not null default false/)
  const r16 = src('supabase/not-applied/20261209120000_run16_meta_dispatch_hardening.sql')
  assert.ok(!/cron\.schedule|meta_auto_send\s*=\s*true/i.test(r16))
  assert.match(r16, /grant select, insert, update, delete on table public\.meta_dispatch_leases to service_role/)
})
test('session capture is built lazily (it sits inside the googleMeasurement/consent import cycle)', () => {
  const s = src('src/utils/googleSessionClient.ts')
  assert.ok(!/export const googleSessionCapture = createSessionCapture\(/.test(s), 'no construction at import time')
  assert.match(s, /instance \?\?= createSessionCapture\(/)
})
test('Run 17: a stale pending receipt is retried, and closed before the retry opens its own', () => {
  const s = src('src/utils/orderConversions.ts')
  assert.match(s, /import \{ attemptOutcome, MAX_ATTEMPTS, PENDING_STALE_MS, RETRY_WINDOW_MS \} from '\.\/metaDispatch'/)
  assert.match(s, /const outcomes = rows\.map\(r => attemptOutcome\(r as never, now\)\)/)
  const close = s.indexOf("reason: 'reply_lost_stale_pending'")
  const openPending = s.indexOf("status: 'pending' as const")
  assert.ok(close > 0 && openPending > 0 && close < openPending, 'stale pending closed before the new pending row')
  assert.match(s, /\.eq\('id', r\.id\)\.eq\('status', 'pending'\)\.lt\('created_at', staleBefore\)/)
  assert.ok(!/from\('conversion_events'\)\s*\.delete/.test(s), 'receipts are never deleted')
})
