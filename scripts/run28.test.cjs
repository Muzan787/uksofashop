// Run 28 (31 Dec 2026): staff verification, hold reasons and the shared admin design.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { PGlite } = require('@electric-sql/pglite')
const vm = require('node:vm')
const ts = require('typescript')

const root = path.join(__dirname, '..')
const src = f => fs.readFileSync(path.join(root, f), 'utf8')
function load(file) {
  const js = ts.transpileModule(src(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const module = { exports: {} }
  vm.runInNewContext(js, { module, exports: module.exports })
  return module.exports
}
const { holdReason, HOLD_REASONS } = load('src/utils/holdReason.ts')

const STAFF = '11111111-1111-4111-8111-111111111111'
const SHOPPER = '22222222-2222-4222-8222-222222222222'
const id = n => `aaaaaaaa-aaaa-4aaa-8aaa-00000000000${n}`
const CONFIRMED = id(1), WAITING = id(2), DELIVERED = id(3), CANCELLED = id(4)

async function freshDb() {
  const db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create schema private;
    grant usage on schema auth, private, public to anon, authenticated, service_role;
    create table auth.users (id uuid primary key);
    insert into auth.users values ('${STAFF}'), ('${SHOPPER}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    create function private.is_admin() returns boolean language sql stable as $$ select auth.uid() = '${STAFF}'::uuid $$;
    create function private.require_admin() returns void language plpgsql as $$ begin if private.is_admin() is not true then raise exception 'NOT_AUTHORISED' using errcode = '42501'; end if; end $$;
    create table public.orders (id uuid primary key, status text, total_amount numeric, updated_at timestamptz default '2026-12-01');
    create table public.order_events (id bigserial primary key, order_id uuid, kind text check (kind in ('placed','status_changed','details_changed','test_flag_changed','source_changed','note','visit_matched')), staff_id uuid, note text);
    insert into public.orders (id, status, total_amount) values
      ('${CONFIRMED}', 'confirmed', 700), ('${WAITING}', 'pending_cod', 700), ('${DELIVERED}', 'delivered', 700), ('${CANCELLED}', 'cancelled', 700);
    create table public.touched (n int);
    create function public.touch() returns trigger language plpgsql as $$ begin insert into public.touched values (1); return new; end $$;
    create trigger any_change after update on public.orders for each row execute function public.touch();
  `)
  await db.exec(src('supabase/migrations/20261231140000_run28_order_verifications.sql'))
  return db
}
async function as(db, role, uid, fn) {
  await db.exec(`select set_config('app.uid', '${uid ?? ''}', false); set role ${role}`)
  try { return await fn() } finally { await db.exec('reset role') }
}
const verify = (db, order) => db.query(`select public.verify_order('${order}') r`).then(x => x.rows[0].r)

test('PG: staff can record that they spoke to the customer, once', async () => {
  const db = await freshDb()
  const first = await as(db, 'authenticated', STAFF, () => verify(db, CONFIRMED))
  assert.equal(first.already, false)
  const { rows: [saved] } = await db.query('select * from public.order_verifications')
  assert.equal(saved.verified_by, STAFF)
  const again = await as(db, 'authenticated', STAFF, () => verify(db, CONFIRMED))
  assert.equal(again.already, true)
  const { rows: [after] } = await db.query('select * from public.order_verifications')
  assert.deepEqual(after, saved) // the first record stands
  const { rows: events } = await db.query('select kind, staff_id, note from public.order_events')
  assert.equal(events.length, 1)
  assert.equal(events[0].kind, 'note')
  assert.equal(events[0].staff_id, STAFF)
})

test('PG: recording it never writes to the order, so nothing is pushed or recalculated', async () => {
  const db = await freshDb()
  await as(db, 'authenticated', STAFF, () => verify(db, CONFIRMED))
  assert.equal((await db.query('select count(*)::int n from public.touched')).rows[0].n, 0)
})

test('PG: only a confirmed or delivered order can be verified', async () => {
  const db = await freshDb()
  await as(db, 'authenticated', STAFF, async () => {
    await assert.rejects(verify(db, WAITING), /NOT_CONFIRMED/)
    await assert.rejects(verify(db, CANCELLED), /NOT_CONFIRMED/)
    await assert.rejects(verify(db, id(9)), /NOT_FOUND/)
    assert.equal((await verify(db, DELIVERED)).already, false)
  })
})

test('PG: shoppers and visitors can neither verify nor read verifications; nobody can write the table directly', async () => {
  const db = await freshDb()
  await as(db, 'authenticated', STAFF, () => verify(db, CONFIRMED))
  await as(db, 'authenticated', SHOPPER, async () => {
    await assert.rejects(verify(db, DELIVERED), /NOT_AUTHORISED/)
    assert.equal((await db.query('select * from public.order_verifications')).rows.length, 0)
  })
  await as(db, 'anon', null, async () => {
    await assert.rejects(verify(db, DELIVERED), /permission denied/)
    await assert.rejects(db.query('select * from public.order_verifications'), /permission denied/)
  })
  await as(db, 'authenticated', STAFF, async () => {
    assert.equal((await db.query('select * from public.order_verifications')).rows.length, 1)
    await assert.rejects(db.query(`insert into public.order_verifications (order_id) values ('${DELIVERED}')`), /permission denied/)
    await assert.rejects(db.query('update public.order_verifications set verified_by = null'), /permission denied/)
    await assert.rejects(db.query('delete from public.order_verifications'), /permission denied/)
  })
})

test('PG: the server may read both new tables without relying on default grants, and write neither', async () => {
  const db = await freshDb()
  await db.query('select * from public.order_verifications')
  const read = await as(db, 'service_role', null, () => db.query('select count(*)::int n from public.order_verifications'))
  assert.equal(read.rows[0].n, 0)
  await assert.rejects(as(db, 'service_role', null, () => db.query(`insert into public.order_verifications (order_id, verified_by) values ('${CONFIRMED}', '${STAFF}')`)), /permission denied/)
  for (const f of ['20261231140000_run28_order_verifications', '20261231150000_run28_delivery_fees_editor']) {
    assert.match(src(`supabase/migrations/${f}.sql`), /grant select on public\.\w+ to service_role;/, f)
  }
})

test('a hold keeps the reason picked, the note, or both, and ignores a reason that is not on the list', () => {
  assert.equal(holdReason(HOLD_REASONS[0], undefined), HOLD_REASONS[0])
  assert.equal(holdReason(HOLD_REASONS[1], ' try Monday '), `${HOLD_REASONS[1]}: try Monday`)
  assert.equal(holdReason('', 'Moving house'), 'Moving house')
  assert.equal(holdReason('made up', 'Moving house'), 'Moving house')
  assert.equal(holdReason(null, undefined), '')
})

test('verification is a record for staff: it does not decide what is sent to Meta', () => {
  for (const f of ['src/utils/metaQueue.ts', 'src/utils/metaSignals.ts', 'src/utils/metaDispatch.ts', 'src/app/actions/metaBulk.ts']) {
    assert.doesNotMatch(src(f), /order_verifications|verify_order/, f)
  }
})

test('the page inside the admin frame waits in a component of its own, never in <main> (React error 418)', () => {
  assert.match(src('src/components/Admin/kit/AdminShell.tsx'), /<main [^>]*><PageSlot>\{children\}<\/PageSlot><\/main>/)
  const outer = src('src/components/Layout/MainLayoutWrapper.tsx')
  const admin = outer.slice(outer.indexOf('if (isAdmin)'), outer.indexOf('// If it\'s a normal storefront route'))
  assert.doesNotMatch(admin.replace(/\/\/.*$/gm, ''), /<main\b/) // one <main>, the admin's own
})

test('an order the customer confirmed alone becomes one job, and Home links to it', () => {
  const rules = load('src/utils/workstationRules.ts')
  const line = { id: 'x', code: 'AAAA1111', href: '/admin/orders/x', what: '', why: '', action: '', deadline: null, source: 'order' }
  assert.equal(rules.classifyWork({ ...line, type: 'verify_order' }, Date.now()).group, 'action')
  assert.equal(rules.parseWorkFilters({ type: 'verify_order' }).type, 'verify_order')
  const { buildTasks } = load('src/utils/adminTasks.ts')
  const none = { waitingToConfirm: 0, oldestWaitingDays: null, metaEligible: 0, metaSoonestHours: null, overdueDeliveries: 0, googleUnverified: 0, failedEmails: 0, leadsWaiting: 0 }
  assert.equal(buildTasks({ ...none, toVerify: 0 }).length, 0)
  assert.equal(buildTasks({ ...none, toVerify: null }).length, 0)
  const [task] = buildTasks({ ...none, toVerify: 2 })
  assert.equal(task.href, '/admin/workstation?type=verify_order')
  assert.match(task.title, /^2 confirmed orders need a call$/)
})

// ── Delivery fees, changed from Settings ─────────────────────────────────────

const F = load('src/utils/deliveryFeesForm.ts')
const FEES = [['EX1', 40, 'Devon', 230], ['EX2', 40, 'Devon', 231], ['TR1', 80, 'Cornwall', 264]]
async function feeDb() {
  const db = await freshDb()
  await db.exec(`
    create table public.delivery_distance_fees (
      outcode text primary key check (outcode = upper(outcode)), fee numeric not null check (fee > 0 and fee <= 100),
      region text not null, miles integer, updated_at timestamptz not null default now());
    alter table public.delivery_distance_fees enable row level security;
    insert into public.delivery_distance_fees (outcode, fee, region, miles) values ${FEES.map(f => `('${f[0]}', ${f[1]}, '${f[2]}', ${f[3]})`).join(',')};
  `)
  await db.exec(src('supabase/migrations/20261231150000_run28_delivery_fees_editor.sql'))
  return db
}
const feeRows = async db => (await db.query('select outcode, fee::float8 fee, region, miles from public.delivery_distance_fees order by outcode')).rows.map(r => [r.outcode, r.fee, r.region, r.miles])
const save = (db, p) => db.query('select public.save_delivery_fees($1::jsonb) r', [JSON.stringify(p)]).then(x => x.rows[0].r)
const devon = { region: 'Devon', fee: 40 }

test('PG: adding the editor changes no fee', async () => {
  assert.deepEqual(await feeRows(await feeDb()), FEES)
})

test('PG: staff change one area; the others and the kept mileage stay, and the change is written down', async () => {
  const db = await feeDb()
  const r = await as(db, 'authenticated', STAFF, () => save(db, { from: devon, region: 'Devon', fee: 45, outcodes: ['ex1', 'EX3'] }))
  assert.equal(r.changed, true)
  assert.deepEqual(await feeRows(db), [['EX1', 45, 'Devon', 230], ['EX3', 45, 'Devon', null], ['TR1', 80, 'Cornwall', 264]])
  const { rows } = await db.query('select changed_by, before, after from public.delivery_fee_changes')
  assert.equal(rows.length, 1)
  assert.equal(rows[0].changed_by, STAFF)
  assert.deepEqual(rows[0].before.outcodes, ['EX1', 'EX2'])
  assert.deepEqual(rows[0].after, { region: 'Devon', fee: 45, outcodes: ['EX1', 'EX3'] })
})

test('PG: saving an area as it is changes nothing and writes nothing down', async () => {
  const db = await feeDb()
  const r = await as(db, 'authenticated', STAFF, () => save(db, { from: devon, region: 'Devon', fee: 40, outcodes: ['EX2', 'EX1'] }))
  assert.equal(r.changed, false)
  assert.equal((await db.query('select * from public.delivery_fee_changes')).rows.length, 0)
})

test('PG: an area can be added, and removed to make delivery free there', async () => {
  const db = await feeDb()
  await as(db, 'authenticated', STAFF, async () => {
    await save(db, { from: null, region: 'Isle end', fee: 60, outcodes: ['PA20'] })
    await save(db, { from: devon, region: 'Devon', fee: 40, outcodes: [] })
  })
  assert.deepEqual((await feeRows(db)).map(r => r[0]), ['PA20', 'TR1'])
})

test('PG: a bad change is refused whole, and nothing is saved', async () => {
  const db = await feeDb()
  await as(db, 'authenticated', STAFF, async () => {
    await assert.rejects(save(db, { from: devon, region: 'Devon', fee: 40, outcodes: ['EX1', 'TR1'] }), /CODE_ELSEWHERE/)
    await assert.rejects(save(db, { from: devon, region: 'Devon', fee: 0, outcodes: ['EX1'] }), /BAD_FEE/)
    await assert.rejects(save(db, { from: devon, region: 'Devon', fee: 101, outcodes: ['EX1'] }), /BAD_FEE/)
    await assert.rejects(save(db, { from: devon, region: 'Devon', fee: '40', outcodes: ['EX1'] }), /BAD_FEE/)
    await assert.rejects(save(db, { from: devon, region: 'Devon', fee: 40, outcodes: ['EX1 1AA'] }), /BAD_CODE/)
    await assert.rejects(save(db, { from: devon, region: 'Cornwall', fee: 80, outcodes: ['EX1'] }), /AREA_EXISTS/)
    await assert.rejects(save(db, { from: { region: 'Devon', fee: 35 }, region: 'Devon', fee: 40, outcodes: ['EX1'] }), /AREA_CHANGED/)
    await assert.rejects(save(db, { from: null, region: 'New', fee: 40, outcodes: [] }), /NO_CODES/)
    await assert.rejects(save(db, { from: null, region: 'New', fee: 40 }), /BAD_CODES/)
  })
  assert.deepEqual(await feeRows(db), FEES)
  assert.equal((await db.query('select * from public.delivery_fee_changes')).rows.length, 0)
})

test('PG: shoppers and visitors can neither change a fee nor read the changes', async () => {
  const db = await feeDb()
  const change = { from: devon, region: 'Devon', fee: 1, outcodes: ['EX1'] }
  await as(db, 'authenticated', SHOPPER, async () => {
    await assert.rejects(save(db, change), /NOT_AUTHORISED/)
    assert.equal((await db.query('select * from public.delivery_fee_changes')).rows.length, 0)
  })
  await as(db, 'anon', null, async () => {
    await assert.rejects(save(db, change), /permission denied/)
    await assert.rejects(db.query('select * from public.delivery_fee_changes'), /permission denied/)
  })
  assert.deepEqual(await feeRows(db), FEES)
})

test('the delivery area form reads districts however they are typed, and says what is wrong', () => {
  const area = { from: null, region: ' Devon ', fee: '40', outcodes: 'ex1, EX2\nex2' }
  const good = F.checkFeeArea(area)
  assert.equal(good.ok, true)
  assert.equal(good.p.region, 'Devon')
  assert.deepEqual([...good.p.outcodes], ['EX1', 'EX2'])
  assert.match(F.checkFeeArea({ ...area, outcodes: 'EX1 BANANA' }).text, /BANANA/)
  assert.equal(F.checkFeeArea({ ...area, fee: '-4' }).ok, false)
  assert.equal(F.checkFeeArea({ ...area, fee: '100.5' }).ok, false)
  assert.match(F.feeRefusal('CODE_ELSEWHERE', 'TR1'), /Take them out of it first: TR1\./)
  assert.equal(F.feeRefusal('something else'), 'That didn’t save. Try again.')
})

test('the order page offers a Meta send only when the sender would accept it', () => {
  const view = src('src/app/admin/orders/[id]/OrderView.tsx')
  assert.match(view, /const canSend = \(item: QueueItem \| undefined\) => !item \|\| item\.state === 'eligible'/)
  for (const kind of ['purchase', 'delivered']) {
    assert.match(view, new RegExp(`canSend\\(signals\\?\\.${kind}\\) \\? \\(\\s*<MetaConversionButton orderId=\\{order\\.id\\} kind="${kind}"`), kind)
  }
  assert.equal(view.match(/<MetaConversionButton/g).length, 2)
})
