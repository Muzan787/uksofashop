// Careers: the job application form and the job_applications table.
//
// Replays both migrations into PGlite with stand-in Supabase roles, then
// checks the things the page depends on:
//   1. anon can insert an application and do nothing else - no reads, no
//      updates, no choosing its own status;
//   2. the table refuses what the form refuses, so a post that skips the form
//      still cannot store junk;
//   3. the form's rules (src/utils/careers.ts) and the table agree - a form
//      that passes in the browser is a row the database accepts;
//   4. the 7 Dec change (gender in; shifts, setup and salary out) did not
//      break the form that was live when it ran.
const { test, before } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const Module = require('node:module')
const ts = require('typescript')
const { PGlite } = require('@electric-sql/pglite')

const root = path.join(__dirname, '..')
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8')

function loadTs(rel) {
  const filename = path.join(root, rel)
  const { outputText } = ts.transpileModule(read(rel), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  })
  const m = new Module(filename)
  m.filename = filename
  m.paths = Module._nodeModulePaths(path.dirname(filename))
  m._compile(outputText, filename)
  return m.exports
}

const careers = loadTs('src/utils/careers.ts')
const { validateApplication, toRow, londonToday, addDays, normaliseWhatsApp } = careers

const GOOD = () => ({
  fullName: 'Ayesha Khan',
  gender: 'female',
  whatsapp: '+92 300 1234567',
  city: 'Lahore',
  education: '',
  englishLevel: 'fluent',
  experience: 'Two years answering customer chats for an online clothing shop.',
  writingTest: 'Hi! Yes, the corner sofa comes in grey. Delivery is usually 2-4 days to most of the UK. Can I take your postcode?',
  startDate: addDays(londonToday(), 7),
})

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
  `)
  // What Supabase's default privileges do to every new public table - the
  // migration has to take this back, so the test starts from it too.
  await db.exec(`alter default privileges in schema public grant all on tables to anon, authenticated;`)
  await db.exec(read('supabase/migrations/20261207151153_job_applications.sql'))
  await db.exec(read('supabase/migrations/20261207161214_job_applications_gender.sql'))
})

/** Run as a role inside a transaction that is always rolled back. */
async function as(role, sql, params = [], settings = '') {
  await db.exec('begin')
  try {
    await db.exec(`set local role ${role}; ${settings}`)
    return await db.query(sql, params)
  } finally {
    await db.exec('rollback')
  }
}

function insertSql(row) {
  const cols = Object.keys(row)
  return {
    sql: `insert into public.job_applications (${cols.join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')})`,
    params: Object.values(row),
  }
}

async function anonInsert(row) {
  const { sql, params } = insertSql(row)
  return as('anon', sql, params)
}

function goodRow() {
  const result = validateApplication(GOOD())
  assert.ok(result.ok, JSON.stringify(result.errors))
  return toRow(result.data)
}

// ── 1. What anon can and cannot do ──────────────────────────────────────────

test('anon can submit an application, and it lands as new', async () => {
  const { sql, params } = insertSql(goodRow())
  await db.exec('begin')
  try {
    await db.exec('set local role anon')
    await db.query(sql, params)
    await db.exec('reset role')
    const { rows } = await db.query('select status, whatsapp_number, gender, shifts, expected_salary_pkr from public.job_applications')
    assert.equal(rows.length, 1)
    assert.equal(rows[0].status, 'new')
    assert.equal(rows[0].whatsapp_number, '+923001234567')
    assert.equal(rows[0].gender, 'female')
    assert.equal(rows[0].shifts, null)
    assert.equal(rows[0].expected_salary_pkr, null)
  } finally {
    await db.exec('rollback')
  }
})

test('anon cannot read, change or delete applications', async () => {
  await assert.rejects(as('anon', 'select * from public.job_applications'), /permission denied/)
  await assert.rejects(as('anon', 'select count(*) from public.job_applications'), /permission denied/)
  await assert.rejects(as('anon', `update public.job_applications set status = 'hired'`), /permission denied/)
  await assert.rejects(as('anon', 'delete from public.job_applications'), /permission denied/)
})

test('anon cannot choose its own status, id or created_at', async () => {
  await assert.rejects(anonInsert({ ...goodRow(), status: 'hired' }), /permission denied/)
  await assert.rejects(anonInsert({ ...goodRow(), created_at: '2020-01-01' }), /permission denied/)
  await assert.rejects(anonInsert({ ...goodRow(), id: '00000000-0000-4000-8000-000000000000' }), /permission denied/)
})

test('a signed-in customer cannot read applications; an admin can', async () => {
  await db.exec('begin')
  try {
    const { sql, params } = insertSql(goodRow())
    await db.exec('set local role anon')
    await db.query(sql, params)
    await db.exec('reset role')
    await db.exec('set local role authenticated')
    assert.equal((await db.query('select id from public.job_applications')).rows.length, 0)
    await db.exec('savepoint refused')
    await assert.rejects(db.query(`insert into public.job_applications (full_name) values ('x')`), /permission denied/)
    await db.exec('rollback to savepoint refused')
    await db.exec(`set local test.is_admin = 'on'`)
    assert.equal((await db.query('select id from public.job_applications')).rows.length, 1)
  } finally {
    await db.exec('rollback')
  }
})

// ── 2. The table refuses junk even without the form ─────────────────────────

test('the table refuses what the form refuses', async () => {
  const bad = {
    full_name: ' ',
    gender: 'other',
    whatsapp_number: '03001234567',
    city: 'X',
    education: 'x'.repeat(201),
    english_level: 'native',
    experience: 'short',
    writing_test_reply: 'Yes.',
    earliest_start_date: '2020-01-01',
  }
  for (const [col, value] of Object.entries(bad)) {
    await assert.rejects(anonInsert({ ...goodRow(), [col]: value }), /check constraint/, col)
  }
  await assert.rejects(anonInsert({ ...goodRow(), earliest_start_date: addDays(londonToday(), 400) }), /check constraint/, 'too far ahead')
})

test('the retired questions are optional now, but still refuse nonsense', async () => {
  await anonInsert(goodRow())
  await assert.rejects(anonInsert({ ...goodRow(), shifts: ['lunch'] }), /check constraint/)
  await assert.rejects(anonInsert({ ...goodRow(), expected_salary_pkr: 50 }), /check constraint/)
})

// ── 3. The form's rules ─────────────────────────────────────────────────────

test('a complete form passes and becomes a row the table accepts', async () => {
  const result = validateApplication(GOOD())
  assert.ok(result.ok)
  assert.equal(result.data.education, null)
  assert.equal(result.data.gender, 'female')
  await anonInsert(toRow(result.data))
})

test('gender is required and is male or female', () => {
  assert.ok(validateApplication({ ...GOOD(), gender: 'male' }).ok)
  for (const gender of ['', 'other', undefined]) {
    const result = validateApplication({ ...GOOD(), gender })
    assert.ok(!result.ok, String(gender))
    assert.equal(result.errors.gender, 'Please choose your gender.')
  }
})

test('the form no longer asks about shifts, setup or salary', () => {
  const row = goodRow()
  for (const col of ['shifts', 'device', 'internet_type', 'has_backup_power', 'expected_salary_pkr']) {
    assert.ok(!(col in row), col)
  }
})

test('WhatsApp numbers are stored one way however they are typed', () => {
  assert.equal(normaliseWhatsApp('+92 300-123 4567'), '+923001234567')
  assert.equal(normaliseWhatsApp('0092 300 1234567'), '+923001234567')
  assert.equal(normaliseWhatsApp('92 300 1234567'), '+923001234567')
  assert.equal(normaliseWhatsApp('(+44) 7476 616022'), '+447476616022')
  const local = validateApplication({ ...GOOD(), whatsapp: '0300 1234567' })
  assert.ok(!local.ok)
  assert.match(local.errors.whatsapp, /country code/)
})

test('every required field has its own message when missing', () => {
  const empty = {
    fullName: '', gender: '', whatsapp: '', city: '', education: '', englishLevel: '',
    experience: '', writingTest: '', startDate: '',
  }
  const result = validateApplication(empty)
  assert.ok(!result.ok)
  const required = Object.keys(empty).filter(k => k !== 'education')
  assert.deepEqual(Object.keys(result.errors).sort(), required.sort())
  for (const message of Object.values(result.errors)) assert.match(message, /^[A-Z]/)
})

test('start date: today is fine, the past and more than a year out are not', () => {
  const today = londonToday()
  assert.ok(validateApplication({ ...GOOD(), startDate: today }).ok)
  assert.ok(!validateApplication({ ...GOOD(), startDate: addDays(today, -5) }).ok)
  assert.ok(!validateApplication({ ...GOOD(), startDate: addDays(today, 366) }).ok)
  assert.ok(!validateApplication({ ...GOOD(), startDate: '2026-02-30' }).ok)
})

// ── 4. The switch-over ──────────────────────────────────────────────────────

test('the form live before 7 Dec still inserts after the gender migration', async () => {
  // Exactly what the earlier form sent: every old question, no gender.
  await anonInsert({
    full_name: 'Bilal Ahmed',
    whatsapp_number: '+923001234567',
    city: 'Karachi',
    education: null,
    english_level: 'good',
    experience: 'One year on a call centre help desk.',
    shifts: ['uk_night'],
    device: 'both',
    internet_type: 'mobile_data',
    has_backup_power: false,
    writing_test_reply: 'Hello! Yes, it comes in grey, and delivery is 2-4 days.',
    expected_salary_pkr: 55000,
    earliest_start_date: addDays(londonToday(), 3),
  })
})

test('the server action checks the honeypot first and writes with the anon key', () => {
  const src = read('src/app/actions/careers.ts')
  assert.match(src, /^'use server'/)
  assert.match(src, /createPublicClient/)
  assert.doesNotMatch(src, /createAdminClient|createUntypedAdminClient|SERVICE_ROLE/)
  assert.ok(src.indexOf('HONEYPOT_FIELD') < src.indexOf('validateApplication('), 'honeypot before validation')
  assert.ok(src.indexOf('validateApplication(') < src.indexOf('.insert('), 'validation before insert')
})
