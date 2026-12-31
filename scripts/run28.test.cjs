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
