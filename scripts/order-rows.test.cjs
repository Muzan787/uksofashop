// The delivery day on each row of Admin -> Orders (utils/orderDeliveryDay.ts).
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
  const req = spec => load(path.join(path.dirname(file), `${spec}.ts`))
  vm.runInNewContext(js, { module, exports: module.exports, require: req, Date, Intl })
  return module.exports
}

const { orderDeliveryDay } = load('src/utils/orderDeliveryDay.ts')
const now = new Date('2026-12-10T12:00:00Z')
const day = (status, preferred_delivery_date, delivered_at = null, at = now) =>
  ({ ...orderDeliveryDay({ status, preferred_delivery_date, delivered_at }, at) })

test('an open order shows its day and how far off it is', () => {
  assert.deepEqual(day('confirmed', '2026-12-10'), { day: 'Thu 10 Dec', note: 'Today', tone: 'soon' })
  assert.deepEqual(day('confirmed', '2026-12-11'), { day: 'Fri 11 Dec', note: 'Tomorrow', tone: 'soon' })
  assert.deepEqual(day('confirmed', '2026-12-19'), { day: 'Sat 19 Dec', note: 'In 9 days', tone: 'set' })
  assert.deepEqual(day('confirmed', '2027-01-09'), { day: 'Sat 9 Jan 2027', note: 'In 30 days', tone: 'set' })
})

test('a day that has gone by on an open order reads as late', () => {
  assert.deepEqual(day('confirmed', '2026-12-09'), { day: 'Wed 9 Dec', note: 'Yesterday', tone: 'late' })
  assert.deepEqual(day('confirmed', '2026-12-06'), { day: 'Sun 6 Dec', note: '4 days ago', tone: 'late' })
})

test('an order not yet confirmed shows its day too; no day says so', () => {
  assert.equal(day('pending_cod', '2026-12-15').note, 'In 5 days')
  assert.equal(day(null, '2026-12-15').note, 'In 5 days')
  assert.deepEqual(day('confirmed', null), { day: 'No day yet', note: null, tone: 'none' })
})

test('on hold is to rebook, delivered is the day it went, cancelled has none', () => {
  assert.deepEqual(day('on_hold', '2026-12-06'), { day: 'To rebook', note: 'Was Sun 6 Dec', tone: 'none' })
  assert.deepEqual(day('delivered', '2026-12-06', '2026-12-05T15:00:00Z'), { day: 'Sat 5 Dec', note: 'Delivered', tone: 'done' })
  assert.deepEqual(day('cancelled', '2026-12-06'), { day: '-', note: null, tone: 'none' })
})

test('today is the UK day, not the server one', () => {
  // 23:30 UTC on 9 June is already 10 June in London.
  assert.equal(day('confirmed', '2026-06-10', null, new Date('2026-06-09T23:30:00Z')).note, 'Today')
})
