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
//      break the form that was live when it ran;
//   5. Admin -> Job applications (8 Dec): an admin can keep a private note
//      and delete, and change nothing else; nobody else can do either.
const { test, before } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const Module = require('node:module')
const ts = require('typescript')
const { PGlite } = require('@electric-sql/pglite')

const root = path.join(__dirname, '..')
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8')

const loaded = new Map()

/** A TypeScript source file as a module; '@/x' imports load src/x.ts the same way. */
function loadTs(rel) {
  if (loaded.has(rel)) return loaded.get(rel).exports
  const filename = path.join(root, rel)
  const { outputText } = ts.transpileModule(read(rel), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  })
  const m = new Module(filename)
  m.filename = filename
  m.paths = Module._nodeModulePaths(path.dirname(filename))
  loaded.set(rel, m)
  const req = spec => (spec.startsWith('@/') ? loadTs(`src/${spec.slice(2)}.ts`) : m.require(spec))
  new Function('exports', 'require', 'module', '__filename', '__dirname', outputText)(m.exports, req, m, filename, path.dirname(filename))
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

// Renamed to the version Supabase records once it is applied.
const ADMIN_MIGRATION = 'supabase/migrations/20261208173612_job_applications_admin.sql'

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
  await db.exec(read(ADMIN_MIGRATION))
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

// ── 5. Admin -> Job applications (8 Dec) ────────────────────────────────────

/** Insert one application as anon, then run `fn` as `role` in the same rolled-back transaction. */
async function withApplication(role, admin, fn) {
  await db.exec('begin')
  try {
    const { sql, params } = insertSql(goodRow())
    await db.exec('set local role anon')
    await db.query(sql, params)
    await db.exec('reset role')
    const { rows: [{ id }] } = await db.query('select id from public.job_applications')
    await db.exec(`set local role ${role}`)
    if (admin) await db.exec(`set local test.is_admin = 'on'`)
    return await fn(id)
  } finally {
    await db.exec('rollback')
  }
}

test('an admin can keep a note on an application, clear it, and delete it', async () => {
  await withApplication('authenticated', true, async id => {
    const noted = await db.query(`update public.job_applications set admin_note = 'Good reply, ring Tuesday' where id = $1 returning admin_note`, [id])
    assert.deepEqual(noted.rows, [{ admin_note: 'Good reply, ring Tuesday' }])
    await db.query('update public.job_applications set admin_note = null where id = $1', [id])
    const gone = await db.query('delete from public.job_applications where id = $1 returning id', [id])
    assert.equal(gone.rows.length, 1)
  })
})

test('an admin cannot edit what the applicant sent, or the stage', async () => {
  for (const set of [`full_name = 'Someone Else'`, `whatsapp_number = '+447000000000'`, `writing_test_reply = 'x'`, `created_at = now()`, `status = 'hired'`]) {
    await assert.rejects(
      withApplication('authenticated', true, id => db.query(`update public.job_applications set ${set} where id = $1`, [id])),
      /permission denied/, set,
    )
  }
})

test('the note keeps to the table limit, and the screen to the same one', async () => {
  await assert.rejects(
    withApplication('authenticated', true, id => db.query(`update public.job_applications set admin_note = $2 where id = $1`, [id, 'x'.repeat(2001)])),
    /check constraint/,
  )
  const { NOTE_MAX } = loadTs('src/utils/careersAdmin.ts')
  assert.match(read(ADMIN_MIGRATION), new RegExp(`char_length\\(admin_note\\) <= ${NOTE_MAX}`), 'NOTE_MAX matches the CHECK')
})

test('a signed-in customer changes and deletes nothing; anon still cannot', async () => {
  await withApplication('authenticated', false, async id => {
    assert.equal((await db.query(`update public.job_applications set admin_note = 'x' where id = $1`, [id])).affectedRows, 0)
    assert.equal((await db.query('delete from public.job_applications where id = $1', [id])).affectedRows, 0)
  })
  await assert.rejects(as('anon', `update public.job_applications set admin_note = 'x'`), /permission denied/)
  await assert.rejects(as('anon', 'delete from public.job_applications'), /permission denied/)
})

test('the list filters by gender and keeps it in the address', () => {
  const { readGender, listHref, newApplicationsSince } = loadTs('src/utils/careersAdmin.ts')
  assert.equal(readGender(undefined), 'all')
  assert.equal(readGender('female'), 'female')
  assert.equal(readGender('other'), 'all')
  assert.equal(listHref('all'), '/admin/careers')
  assert.equal(listHref('male'), '/admin/careers?gender=male')
  assert.equal(newApplicationsSince(new Date('2026-12-08T12:00:00Z')), '2026-12-07T12:00:00.000Z')
})

test('WhatsApp opens a chat with the applicant, the first line written', () => {
  const { applicantChatLink, formatWhatsAppNumber, formatDay } = loadTs('src/utils/careersAdmin.ts')
  const link = applicantChatLink('+923001234567', 'Ayesha Khan')
  assert.match(link, /^https:\/\/wa\.me\/923001234567\?text=/)
  assert.match(decodeURIComponent(link.split('text=')[1]), /^Hi Ayesha, this is UK Sofa Shop/)
  assert.equal(applicantChatLink('03001234567', 'Ayesha'), null)
  assert.equal(formatWhatsAppNumber('+923001234567'), '+92 300 1234567')
  assert.equal(formatWhatsAppNumber('+447476616022'), '+447476616022')
  assert.equal(formatDay('2026-12-15'), 'Tue 15 Dec 2026')
})

test('Home shows the last day\'s applications, and only when there are some', () => {
  const { waitingChips } = loadTs('src/utils/adminWaiting.ts')
  const base = { samples: 0, messages: 0, reviews: 0, reminders: 0, enquiries: 0 }
  assert.equal(waitingChips(base).length, 0)
  assert.equal(waitingChips({ ...base, applications: 0 }).length, 0)
  const [chip] = waitingChips({ ...base, applications: 3 })
  assert.equal(chip.label, '3 new job applications')
  assert.equal(chip.href, '/admin/careers')
  assert.equal(waitingChips({ ...base, applications: 1 })[0].label, '1 new job application')
})

test('the admin actions check the caller and write through their own session', () => {
  const src = read('src/app/actions/careers-admin.ts')
  assert.match(src, /^\/\/ src\/app\/actions\/careers-admin\.ts\r?\n'use server'/)
  assert.doesNotMatch(src, /createAdminClient|createUntypedAdminClient|SERVICE_ROLE/)
  for (const fn of ['saveApplicationNote', 'deleteApplication']) {
    const body = src.slice(src.indexOf(`export async function ${fn}`))
    assert.ok(body.indexOf('await requireAdmin()') !== -1 && body.indexOf('await requireAdmin()') < body.indexOf('createClient()'), `${fn} checks the caller first`)
  }
  // Only the note is ever written - the one column the grant allows.
  const updates = [...src.matchAll(/\.update\(\{([^}]*)\}\)/g)].map(m => m[1].trim())
  assert.ok(updates.length > 0)
  for (const u of updates) assert.match(u, /^admin_note:/)
})

test('Job applications is in the admin menu and behind More on a phone', () => {
  const nav = loadTs('src/utils/adminNav.ts')
  assert.ok(nav.ADMIN_SECTIONS.some(s => s.key === 'careers' && s.href === '/admin/careers'))
  assert.ok(nav.MORE_SECTION_KEYS.includes('careers'))
  assert.equal(nav.activePhoneTab('/admin/careers/0b7c5c7e-1111-4111-8111-111111111111'), 'more')
})
