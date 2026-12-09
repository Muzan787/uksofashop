// src/app/admin/meta/MetaAutoSendCard.tsx
//
// Run 14: Admin -> Meta -> Automatic sending. Shows whether the
// meta-conversions job is on, its last and next run, what the last run did,
// and the stop switch. Reads only; the switch is MetaAutoSendSwitch.

import { createUntypedAdminClient } from '@/utils/supabase/admin'
import { dualTimeText } from '@/utils/adminTime'
import MetaAutoSendSwitch from './MetaAutoSendSwitch'

type RunDetail = {
  enabled?: boolean; ready?: number; accepted?: number; ambiguous?: number; rejected?: number
  skipped?: number; retried?: number; leaseBusy?: number; notSent?: number; nextDeadline?: string | null; error?: string
}

/** The schedule is :11 and :41 every hour (see the Run 14 schedule migration). */
export function nextScheduledRun(now: Date): Date {
  const next = new Date(now)
  next.setUTCSeconds(0, 0)
  const m = next.getUTCMinutes()
  if (m < 11) next.setUTCMinutes(11)
  else if (m < 41) next.setUTCMinutes(41)
  else { next.setUTCHours(next.getUTCHours() + 1); next.setUTCMinutes(11) }
  return next
}

export default async function MetaAutoSendCard() {
  const db = createUntypedAdminClient()
  const [settings, runs] = await Promise.all([
    db.from('shop_settings').select('meta_auto_send, meta_auto_send_changed_at').maybeSingle(),
    db.from('job_runs').select('started_at, finished_at, status, detail').eq('job', 'meta-conversions')
      .order('started_at', { ascending: false }).limit(1),
  ])
  const installed = !settings.error
  const on = installed && (settings.data as { meta_auto_send?: boolean } | null)?.meta_auto_send === true
  const last = (runs.data ?? [])[0] as { started_at: string; finished_at: string | null; status: string; detail: RunDetail | null } | undefined
  const d = last?.detail ?? {}

  return (
    <section className="rounded-md border border-calico-300 bg-white p-4 shadow-sm" aria-labelledby="auto-send-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="auto-send-heading" className="m-0 flex items-center gap-2 text-base font-bold text-ink-900">
            Automatic sending
            <span className={`rounded-pill px-2 py-0.5 text-[10px] uppercase tracking-wider ${on ? 'bg-green-600 text-white' : 'bg-calico-200 text-ink-700'}`}>
              {on ? 'On' : 'Off'}
            </span>
          </h2>
          <p className="m-0 mt-1 max-w-2xl text-sm text-ink-600">
            {installed
              ? 'When on, every 30 minutes the shop sends events marked “Ready to send”, oldest deadline first, through the same sender as the Send button. Consent, Hold and Don’t send are checked again at the moment of sending.'
              : 'Not installed and not scheduled: the shop never sends to Meta on its own. Use the “Send all eligible” buttons above or a single Send button below.'}
          </p>
        </div>
        {installed && <MetaAutoSendSwitch on={on} installed={installed} />}
      </div>
      {installed && (
        <dl className="m-0 mt-3 grid gap-2 text-sm sm:grid-cols-4">
          <div><dt className="text-xs text-ink-500">Last run</dt><dd className="m-0 font-semibold text-ink-900">{last ? `${dualTimeText(last.started_at)} · ${last.status}` : 'Never'}</dd></div>
          <div><dt className="text-xs text-ink-500">Next run</dt><dd className="m-0 font-semibold text-ink-900">{on ? dualTimeText(nextScheduledRun(new Date()).toISOString()) : 'Off'}</dd></div>
          <div><dt className="text-xs text-ink-500">Last run sent</dt><dd className="m-0 font-semibold text-ink-900">{last && d.enabled ? `${d.accepted ?? 0} accepted · ${d.ambiguous ?? 0} unclear · ${d.rejected ?? 0} refused${d.retried ? ` · ${d.retried} retried` : ''}` : '—'}</dd></div>
          <div><dt className="text-xs text-ink-500">Earliest deadline waiting</dt><dd className="m-0 font-semibold text-ink-900">{d.nextDeadline ? dualTimeText(d.nextDeadline) : '—'}</dd></div>
        </dl>
      )}
    </section>
  )
}
