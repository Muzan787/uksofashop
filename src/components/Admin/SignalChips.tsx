// src/components/Admin/SignalChips.tsx
//
// Run 11: one line of chips per order in Admin -> Orders - Meta Purchase, Meta
// Delivered and GA4 - in the Meta queue's own words, with the send-by time for
// an event that is ready. Tone only, never a new rule (see utils/orderSignals).

import type { OrderSignals } from '@/utils/orderSignals'
import type { QueueItem } from '@/utils/metaQueue'
import { dualTimeText } from '@/utils/adminTime'

const TONE = {
  good: 'border-green-200 bg-green-50 text-green-800',
  wait: 'border-amber-200 bg-amber-50 text-amber-800',
  bad: 'border-rose-200 bg-rose-50 text-rose-800',
  none: 'border-calico-300 bg-calico-50 text-ink-600',
} as const

function metaTone(item: QueueItem): keyof typeof TONE {
  if (item.state === 'accepted') return 'good'
  if (item.state === 'eligible' || item.state === 'sent_unconfirmed' || item.state === 'awaiting_evidence') return 'wait'
  if (item.state === 'not_ready' || item.state === 'google_origin') return 'none'
  return 'bad'
}

// The admin's one time format (UK and Pakistan clocks), as everywhere else.
const sendBy = (iso: string | null) => {
  const text = iso ? dualTimeText(iso) : null
  return text ? ` · send by ${text}` : ''
}

export default function SignalChips({ signals }: { signals: OrderSignals }) {
  const chip = 'inline-flex items-center rounded-sm border px-2 py-0.5 text-xs font-semibold'
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5" aria-label="Conversion signals">
      <span className={`${chip} ${TONE[metaTone(signals.purchase)]}`} title={signals.purchase.note}>
        Meta Purchase: {signals.purchase.label}{sendBy(signals.purchase.sendBy)}
      </span>
      <span className={`${chip} ${TONE[metaTone(signals.delivered)]}`} title={signals.delivered.note}>
        Meta Delivered: {signals.delivered.label}{sendBy(signals.delivered.sendBy)}
      </span>
      <span className={`${chip} ${TONE[signals.ga4.tone]}`}>{signals.ga4.label}</span>
    </div>
  )
}
