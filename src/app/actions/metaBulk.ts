// src/app/actions/metaBulk.ts
'use server'
//
// Run 18: Admin -> Meta -> "Send all eligible Purchases (N)" and
// "Send all eligible Delivered (N)".
//
// One press = one bounded batch, started by a signed-in admin, run on the
// server and finished before the reply. It is NOT automatic sending: nothing
// is scheduled, the automatic switch is not read or changed, and no later run
// is queued. It reuses the tested dispatcher (utils/metaDispatch.ts) and the
// production sender (utils/orderConversions.ts reportOrderConversion), so every
// event is re-checked at the moment of sending exactly as the single Send
// button checks it: confirmed / really delivered, not test, not cancelled, not
// held, not Google-origin, ad consent recorded and not withdrawn, inside Meta's
// 7-day limit, with the order's own stable event id. Each event is claimed
// (orders.*_event_sent_at) before it leaves, and a per-event lease plus the
// one-pending-receipt index stop two tabs, a double press, or a press racing
// a single Send from sending the same event twice.
//
// CSRF: Next.js Server Actions only accept POSTs whose Origin matches the
// site's host, and this action also requires the admin role on every call.

import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { adminGuard } from '@/utils/auth'
import { runMetaDispatch, type DispatchKind } from '@/utils/metaDispatch'
import { metaDispatchDeps } from '@/utils/jobs/metaConversions'
import { isServerTrackingEnabled } from '@/utils/trackingEnv'
import { getTrackingMode } from '@/utils/trackingMode'

/** One press sends at most this many events, and starts no new send after the budget. */
const BULK_BATCH_CAP = 10
const BULK_BUDGET_MS = 40_000

export type BulkSendResult =
  | {
      ok: true
      kind: DispatchKind
      ready: number
      accepted: number
      refused: number
      unclear: number
      skipped: number
      notSent: number
      busy: number
      retried: number
      remaining: number
      nextDeadline: string | null
      /** Order references and outcomes only - no customer data. */
      lines: string[]
    }
  | { ok: false; text: string }

export async function sendAllEligibleMeta(kind: DispatchKind): Promise<BulkSendResult> {
  if (await adminGuard()) return { ok: false, text: 'You are not signed in as an admin any more. Sign in again.' }
  if (kind !== 'purchase' && kind !== 'delivered') return { ok: false, text: 'Choose Purchases or Delivered.' }
  if (!isServerTrackingEnabled()) return { ok: false, text: 'This is not the live shop server, so nothing can be sent to Meta from here.' }
  if ((await getTrackingMode()) !== 'live') return { ok: false, text: 'Tracking is not set to Live (Advanced and technical). Nothing was sent.' }

  const s = await runMetaDispatch(metaDispatchDeps('manual', randomUUID().slice(0, 8)), {
    only: kind,
    maxPerRun: BULK_BATCH_CAP,
    budgetMs: BULK_BUDGET_MS,
  })
  // A summary with order references only, for the server log.
  console.info(`[meta-bulk] ${kind}: ready ${s.ready}, accepted ${s.accepted}, refused ${s.rejected}, unclear ${s.ambiguous}, not sent ${s.notSent}, busy ${s.leaseBusy}, remaining ${s.remaining}`)

  revalidatePath('/admin/meta')
  revalidatePath('/admin/orders')
  revalidatePath('/admin/more')
  return {
    ok: true,
    kind,
    ready: s.ready,
    accepted: s.accepted,
    refused: s.rejected,
    unclear: s.ambiguous,
    skipped: s.skipped,
    notSent: s.notSent,
    busy: s.leaseBusy,
    retried: s.retried,
    remaining: s.remaining,
    nextDeadline: s.nextDeadline,
    lines: s.log.slice(0, 40),
  }
}
