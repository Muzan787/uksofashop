// src/app/admin/orders/listQuery.ts
//
// Which orders a filter means, in one place: the list, its counts and the CSV
// all use this, so the file always holds exactly what the screen shows.

export const FILTERS = [
  { key: 'attention', label: 'Needs attention' },
  { key: 'pending_cod', label: 'Waiting' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'unscheduled', label: 'No delivery day' },
  { key: 'deposits', label: 'With a deposit' },
  { key: 'on_hold', label: 'On hold' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'cancelled', label: 'Cancelled' },
  { key: 'test', label: 'Test' },
  { key: 'all', label: 'All' },
] as const

/**
 * Orders still waiting on you: taken but not acknowledged, acknowledged but
 * not yet delivered, or on hold to be rebooked. This is the default view, because a flat reverse-
 * chronological list buries the two or three that need doing today under
 * everything already delivered.
 */
export const OPEN_STATUSES = ['pending_cod', 'confirmed', 'on_hold']

/** The filter asked for. `filter=hold` is the other spelling of `status=on_hold`, so one link style works everywhere. */
export function chosenFilter(sp: { status?: string; filter?: string }, searching: boolean): string {
  const asked = sp.status ?? (sp.filter === 'hold' ? 'on_hold' : sp.filter)
  // A search looks across every status unless a filter was picked as well.
  return FILTERS.some(f => f.key === asked) ? asked! : searching ? 'all' : 'attention'
}

interface Filterable<Q> {
  in(column: string, values: string[]): Q
  eq(column: string, value: string | boolean): Q
  is(column: string, value: null): Q
  gt(column: string, value: number): Q
}

export function applyFilter<Q extends Filterable<Q>>(query: Q, status: string, matched: string[] | null): Q {
  let q = query
  if (matched) q = q.in('id', matched.length ? matched : ['00000000-0000-0000-0000-000000000000'])
  if (status === 'attention') return q.in('status', OPEN_STATUSES).eq('is_test', false)
  if (status === 'unscheduled') return q.eq('status', 'confirmed').is('preferred_delivery_date', null).eq('is_test', false)
  if (status === 'deposits') return q.in('status', OPEN_STATUSES).gt('deposit_paid', 0).eq('is_test', false)
  if (status === 'test') return q.eq('is_test', true)
  if (status !== 'all') return q.eq('status', status).eq('is_test', false)
  // A search still finds a test order by its code; browsing "All" shows real orders.
  return matched ? q : q.eq('is_test', false)
}
