// src/utils/supabase/localAdmin.ts
//
// Stand-in for the service-role client in the Run 11 LOCAL REVIEW build, which
// holds no service-role key. It is returned by createAdminClient() only when
// LOCAL_REVIEW_MODE=1 and no key is configured (see admin.ts).
//
// - Tables with no public policy that the storefront needs as labels (offer
//   tiers, exclusions, codes, delivery outcodes, settings) are answered from the
//   read-only snapshot in 02_work/local-db/fixtures/catalogue.json.
// - Offer RPCs (calculate_order_offer, issue_paid_offer_entitlement,
//   delivery_distance_fee) run in the local PGlite database, which carries the
//   production function bodies.
// - Everything else falls through to an anon client whose fetch refuses writes,
//   so reads see only public rows and writes fail with a LOCAL_REVIEW error.

import 'server-only'
import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js'
import { guardFetch, LOCAL_DB_URL } from '@/utils/localReview'

type Row = Record<string, unknown>
type Result = { data: unknown; error: { message: string; code?: string } | null; count?: number | null }

const FIXTURE_TABLES = new Set([
  'offer_product_tiers', 'offer_excluded_products', 'offer_codes', 'delivery_distance_fees', 'shop_settings',
])
const LOCAL_RPC = new Set(['calculate_order_offer', 'issue_paid_offer_entitlement', 'delivery_distance_fee'])

let snapshot: Promise<Record<string, Row[]>> | null = null
function loadSnapshot() {
  snapshot ??= (async () => {
    const fs = await import('node:fs/promises')
    const path = await import('node:path')
    const file = process.env.LOCAL_REVIEW_FIXTURES
      || path.resolve(process.cwd(), '..', 'local-db', 'fixtures', 'catalogue.json')
    return JSON.parse(await fs.readFile(file, 'utf8'))
  })()
  return snapshot
}

const WRITE_BLOCKED: Result = {
  data: null,
  error: { message: 'LOCAL_REVIEW: writes are disabled in the review build.', code: 'LOCAL_REVIEW' },
}

/** A tiny read-only query builder over one snapshot table. */
function fixtureQuery(table: string) {
  const filters: ((r: Row) => boolean)[] = []
  let columns: string[] | null = null
  let mode: 'many' | 'single' | 'maybe' = 'many'
  let limitN: number | null = null
  let orderBy: { col: string; asc: boolean } | null = null
  let writing = false

  const run = async (): Promise<Result> => {
    if (writing) return WRITE_BLOCKED
    const all = ((await loadSnapshot())[table] ?? []) as Row[]
    let rows = all.filter(r => filters.every(f => f(r)))
    if (orderBy) {
      const { col, asc } = orderBy
      rows = [...rows].sort((a, b) => (a[col]! > b[col]! ? 1 : a[col]! < b[col]! ? -1 : 0) * (asc ? 1 : -1))
    }
    if (limitN !== null) rows = rows.slice(0, limitN)
    const pick = (r: Row) => (columns ? Object.fromEntries(columns.map(c => [c, r[c] ?? null])) : r)
    if (mode === 'many') return { data: rows.map(pick), error: null, count: rows.length }
    if (rows.length === 0) {
      return mode === 'maybe' ? { data: null, error: null } : { data: null, error: { message: 'No rows (local snapshot)', code: 'PGRST116' } }
    }
    return { data: pick(rows[0]), error: null }
  }

  const builder: Record<string, unknown> = {
    select(cols?: string) {
      const list = (cols ?? '*').split(',').map(s => s.trim()).filter(Boolean)
      columns = list.includes('*') ? null : list.map(c => c.split(':').pop()!.trim())
      return builder
    },
    eq(col: string, v: unknown) { filters.push(r => String(r[col]) === String(v)); return builder },
    neq(col: string, v: unknown) { filters.push(r => String(r[col]) !== String(v)); return builder },
    in(col: string, vs: unknown[]) { const s = new Set(vs.map(String)); filters.push(r => s.has(String(r[col]))); return builder },
    is(col: string, v: unknown) { filters.push(r => (r[col] ?? null) === v); return builder },
    order(col: string, opts?: { ascending?: boolean }) { orderBy = { col, asc: opts?.ascending !== false }; return builder },
    limit(n: number) { limitN = n; return builder },
    range(from: number, to: number) { limitN = to - from + 1; return builder },
    single() { mode = 'single'; return builder },
    maybeSingle() { mode = 'maybe'; return builder },
    insert() { writing = true; return builder },
    update() { writing = true; return builder },
    upsert() { writing = true; return builder },
    delete() { writing = true; return builder },
    then(onOk: (r: Result) => unknown, onErr?: (e: unknown) => unknown) { return run().then(onOk, onErr) },
  }
  return builder
}

/** Call a whitelisted offer function in the local PGlite database. */
function localRpc(fn: string, args: Record<string, unknown> = {}) {
  const run = async (): Promise<Result> => {
    try {
      const res = await fetch(`${LOCAL_DB_URL}/rpc/${fn}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(args),
        cache: 'no-store',
      })
      return (await res.json()) as Result
    } catch {
      return {
        data: null,
        error: { message: 'LOCAL_REVIEW: the local quote database is not running (node 02_work/local-db/server.mjs).', code: 'LOCAL_REVIEW' },
      }
    }
  }
  return { then: (ok: (r: Result) => unknown, err?: (e: unknown) => unknown) => run().then(ok, err) }
}

let cached: SupabaseClient | null = null

export function createLocalAdminClient(): SupabaseClient {
  if (cached) return cached
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('Supabase public credentials are not configured.')
  const base = createSupabaseClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: guardFetch(fetch) },
  })
  cached = new Proxy(base, {
    get(target, prop, receiver) {
      if (prop === 'from') {
        return (table: string) => (FIXTURE_TABLES.has(table) ? fixtureQuery(table) : target.from(table))
      }
      if (prop === 'rpc') {
        return (fn: string, args?: Record<string, unknown>) =>
          LOCAL_RPC.has(fn) ? localRpc(fn, args) : target.rpc(fn, args)
      }
      return Reflect.get(target, prop, receiver)
    },
  }) as SupabaseClient
  return cached
}
