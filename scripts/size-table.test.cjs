// Run 28: the "sizes compared" table reads the sizes already in the catalogue and never guesses one.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')

const module_ = { exports: {} }
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', 'src/utils/sizeTable.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { module: module_, exports: module_.exports })
const { readSize, buildSizeRows, isSizeShape } = module_.exports
const plain = v => JSON.parse(JSON.stringify(v))

test('U-shapes: three runs, however the size was typed', () => {
  assert.deepEqual(plain(readSize('u-shaped-sofa', '190x320x190cm')), { sizes: ['190 × 320 × 190'], height: null, depth: null })
  assert.deepEqual(plain(readSize('u-shaped-sofa', 'L:240cm x 300cm x 180cm H:95cm D:90cm')), { sizes: ['240 × 300 × 180'], height: 95, depth: 90 })
  assert.equal(readSize('u-shaped-sofa', '240cm x 190cm H:90cm D:95cm'), null, 'an L-shape is not shown as a U-shape')
})

test('corners: two walls, and nothing with three', () => {
  assert.deepEqual(plain(readSize('corner-sofa', 'L:240cm x 240cm H:95cm D:90cm')), { sizes: ['240 × 240'], height: 95, depth: 90 })
  assert.deepEqual(plain(readSize('corner-sofa', '240 x 240')), { sizes: ['240 × 240'], height: null, depth: null })
  assert.equal(readSize('corner-sofa', '190cm x 300cm x 190cm H:90cm D:95cm'), null)
})

test('3+2 sets: one length per sofa, in every spelling in the catalogue', () => {
  const read = s => plain(readSize('3-2-seater', s))?.sizes
  assert.deepEqual(read('3 Seater: L:198cm H:97cm D:99cm | 2 Seater: L:168cm H:97cm D:99cm'), ['198', '168'])
  assert.deepEqual(read('3-Seater L:198 cm H:97cm D:94cm 2-seater L:168cm H:97cm D:94cm'), ['198', '168'])
  assert.deepEqual(read('3 Seater: 192 | 2 Seater: 172'), ['192', '172'])
  assert.equal(readSize('3-2-seater', 'L:198cm H:97cm'), null)
})

test('rows: unreadable sizes are left out, cheapest first', () => {
  const rows = buildSizeRows('corner-sofa', [
    { title: 'B', href: '/b', price: 799, dimensions: '240 x 240' },
    { title: 'No size', href: '/n', price: 100, dimensions: '' },
    { title: 'A', href: '/a', price: 599, dimensions: '230cm x 230cm' },
  ])
  assert.deepEqual(plain(rows.map(r => r.title)), ['A', 'B'])
  assert.equal(isSizeShape('leather-sofa'), false)
  assert.equal(isSizeShape('toString'), false)
})

test('the written search titles are for real sofas, fit the result and name no price', () => {
  const m = { exports: {} }
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', 'src/constants/productSeo.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { module: m, exports: m.exports })
  for (const [slug, { title, description }] of Object.entries(m.exports.PRODUCT_SEO)) {
    assert.match(slug, /^[a-z0-9-]+$/)
    assert.ok(`${title} | UK Sofa Shop`.length <= 60, `${title} is too long`)
    assert.ok(description.length >= 110 && description.length <= 160, `${slug}: ${description.length}`)
    assert.doesNotMatch(title + description, /£|cheap|best|guarantee/i)
  }
})
