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
test('"More pictures & videos" is no longer drawn on the phone photograph', () => {
  const g = src('src/components/Product/Gallery.tsx')
  const overlay = g.slice(g.indexOf('justify-end gap-2 px-3 pb-2'), g.indexOf('aria-label="Open the full-size photograph"'))
  assert.ok(overlay.length > 0)
  assert.ok(!overlay.includes('photoRequest'), 'no photo request inside the on-image controls')
  assert.ok(g.includes('data-testid="photo-request"'))
  assert.ok(g.includes('More pictures &amp; videos'), "owner's wording kept")
})
test('made-to-order chips only on made-to-order lines; fabric count is the live total', () => {
  const b = src('src/components/Product/BuyBox.tsx')
  assert.match(b, /madeToOrder && product\.origin !== 'uk' && <TrustChip/)
  assert.match(b, /\{madeToOrder && fabricCount > 0 && \(/)
  assert.ok(!/70\+/.test(b), 'no "70+"')
  const p = src('src/components/Product/ProductPageClient.tsx')
  assert.match(p, /fabricCount=\{madeToOrder \? fabrics\.reduce/)
})
test('no new free-delivery, "usually" or urgency wording in the Run 16 pieces', () => {
  for (const f of ['src/components/Product/BuyBox.tsx', 'src/components/Product/FabricChoice.tsx', 'src/components/Category/FilterSidebar.tsx']) {
    const added = src(f).split('Run 16')[1] || ''
    assert.ok(!/usually £|only \d+ left|ends tonight|hurry/i.test(added), f)
  }
})
test('fabric preview shows real chooser fabrics and the accurate remainder', () => {
  const f = src('src/components/Product/FabricChoice.tsx')
  assert.match(f, /collections\.map\(c => c\.fabrics\[0\]\)/)
  assert.match(f, /const remaining = total - preview\.length/)
})
test('quick style chips come from the facet tally and need a real choice', () => {
  const f = src('src/components/Category/FilterSidebar.tsx')
  assert.match(f, /styles\.filter\(o => o\.count > 0\)\.length >= 2/)
  assert.match(f, /onClick=\{\(\) => toggle\('style', o\.value\)\}/)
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
