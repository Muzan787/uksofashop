// Seasonal wording (utils/seasonal.ts): dates are real, UK-timezone based, and
// nothing in the copy invents a sale, a price, a deadline or a Christmas promise.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const file = 'src/utils/seasonal.ts'
const js = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
const m = { exports: {} }
vm.runInNewContext(js, { module: m, exports: m.exports, Intl, Date, Math }, { filename: file })
const s = m.exports
const at = iso => new Date(iso)

test('the 2026 dates are the real ones and fall on the right weekdays', () => {
  assert.equal(new Date(s.BLACK_FRIDAY + 'T12:00:00Z').getUTCDay(), 5, 'Black Friday is a Friday')
  assert.equal(new Date(s.CYBER_MONDAY + 'T12:00:00Z').getUTCDay(), 1, 'Cyber Monday is a Monday')
  assert.equal(new Date(s.CHRISTMAS_DAY + 'T12:00:00Z').getUTCDay(), 5)
  assert.equal(new Date(s.SEASON_START + 'T12:00:00Z').getUTCDay(), 6, 'the early season starts on Saturday 14 Nov')
})

// Run 11 (owner decision, 30 Nov): Black Friday wording is retired. The
// season reads Christmas to Christmas Day, then New Year to 31 Jan 2027.
test('phases follow the UK calendar day', () => {
  assert.equal(s.seasonPhase(at('2026-11-13T12:00:00Z')), 'off')
  assert.equal(s.seasonPhase(at('2026-11-14T00:30:00Z')), 'christmas')
  assert.equal(s.seasonPhase(at('2026-11-30T22:00:00Z')), 'christmas')
  assert.equal(s.seasonPhase(at('2026-12-01T00:00:00Z')), 'christmas')
  assert.equal(s.seasonPhase(at('2026-12-25T18:00:00Z')), 'christmas')
  assert.equal(s.seasonPhase(at('2026-12-26T00:00:00Z')), 'new_year')
  assert.equal(s.seasonPhase(at('2027-01-31T23:30:00Z')), 'new_year')
  assert.equal(s.seasonPhase(at('2027-02-01T00:00:00Z')), 'off')
})

test('the shown code is CHRISTMAS, then NEWYEAR; never BLACKFRIDAY in the live phases', () => {
  assert.equal(s.seasonCode(s.seasonPhase(at('2026-12-01T12:00:00Z'))), 'CHRISTMAS')
  assert.equal(s.seasonCode(s.seasonPhase(at('2027-01-10T12:00:00Z'))), 'NEWYEAR')
  assert.equal(s.seasonCode('off'), null)
  for (const phase of ['christmas', 'new_year']) {
    for (const m of s.seasonMessages(phase, true).concat(s.seasonMessages(phase, false))) {
      assert.doesNotMatch(m.lead + m.short, /black ?friday/i, phase)
    }
  }
})

test('UK clocks: 23:30 UTC in summer time is already the next UK day, in winter it is not', () => {
  assert.equal(s.ukDateKey(at('2026-07-01T23:30:00Z')), '2026-07-02')
  assert.equal(s.ukDateKey(at('2026-12-01T23:30:00Z')), '2026-12-01')
})

test('days until Black Friday counts calendar days', () => {
  assert.equal(s.daysUntil(s.BLACK_FRIDAY, at('2026-11-14T10:00:00Z')), 13)
  assert.equal(s.daysUntil(s.BLACK_FRIDAY, at('2026-11-27T10:00:00Z')), 0)
})

test('no seasonal sentence states a price, a discount figure, a stock level or a Christmas guarantee', () => {
  const words = []
  for (const phase of ['run_up', 'black_friday', 'christmas']) {
    for (const offer of [true, false]) { const b = s.seasonBar(phase, offer); words.push(b.lead, b.cta) }
    const strip = s.seasonStrip(phase)
    words.push(strip.eyebrow, strip.headline, strip.body, strip.cta)
  }
  const all = words.join(' \n ')
  assert.doesNotMatch(all, /£\s?\d/, 'no pound figure is invented here')
  assert.doesNotMatch(all, /\d+\s?%/, 'no percentage is invented here')
  assert.doesNotMatch(all, /only \d+ left|selling fast|last chance|hurry/i, 'no scarcity or pressure wording')
  assert.doesNotMatch(all, /guaranteed? (by|before|for) christmas|order by \d/i, 'no Christmas guarantee or cut-off')
})

test('off-season there is no bar text, no strip and no link', () => {
  assert.equal(s.seasonBar('off', true), null)
  assert.equal(s.seasonBar('off', false), null)
  assert.equal(s.seasonStrip('off'), null)
  assert.equal(s.seasonHref('off'), null)
})

test('Monday is the one day without delivery', () => {
  assert.equal(s.isDeliveryDay('2026-11-30'), false)
  assert.equal(s.isDeliveryDay('2026-11-27'), true)
})

test('the bar names an action and a real destination, and only mentions an offer when the visitor holds one', () => {
  for (const phase of ['run_up', 'black_friday', 'christmas']) {
    for (const offer of [true, false]) {
      const b = s.seasonBar(phase, offer)
      assert.ok(b.cta.length > 0)
      assert.match(b.href, /^\/(collection\/made-to-order-sofas|christmas)$/)
      if (phase !== 'christmas') assert.equal(b.href, s.MADE_TO_ORDER_HREF, 'Black Friday links go to made-to-order sofas only, never /shop/all')
      if (!offer) assert.doesNotMatch(b.lead + ' ' + b.cta, /your offer|your sofa offer/i, 'no offer claimed without an entitlement')
    }
  }
  assert.doesNotMatch(s.seasonBar('run_up', false).lead, /^Black Friday is \d/, 'not a bare date any more')
})

test('the seasonal announcement has no stored dismissal: a refresh or a new page shows it again', () => {
  const header = fs.readFileSync(path.join(__dirname, '..', 'src/components/Layout/Header.tsx'), 'utf8')
  assert.match(header, /setAnnoVisible\(true\)/)
  assert.doesNotMatch(header, /(localStorage|sessionStorage).*anno/i)
})
