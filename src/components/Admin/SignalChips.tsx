// src/components/Admin/SignalChips.tsx
//
// Run 11: one line of chips per order in Admin -> Orders - Meta Purchase, Meta
// Delivered and GA4 - in the Meta queue's own words, with the send-by time for
// an event that is ready. The chips flow into the row of tags they are put in.
// Tone only, never a new rule (see utils/orderSignals).

import { Pill } from '@/components/Admin/kit/ui'
import type { OrderSignals } from '@/utils/orderSignals'
import type { QueueItem } from '@/utils/metaQueue'
import { dualTimeText } from '@/utils/adminTime'

const TONE = { good: 'good', wait: 'action', bad: 'bad', none: 'quiet' } as const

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
  const { purchase, delivered, ga4 } = signals
  // Both events in the same place say so once: the answer is still there for
  // every order, without three grey labels on each one.
  const together = purchase.state === delivered.state && !purchase.sendBy && !delivered.sendBy
  return (
    <>
      <Pill tone={TONE[metaTone(purchase)]} title={purchase.note} className="whitespace-normal">
        {together ? 'Meta' : 'Meta Purchase'}: {purchase.label}{sendBy(purchase.sendBy)}
      </Pill>
      {!together && (
        <Pill tone={TONE[metaTone(delivered)]} title={delivered.note} className="whitespace-normal">
          Meta Delivered: {delivered.label}{sendBy(delivered.sendBy)}
        </Pill>
      )}
      <Pill tone={TONE[ga4.tone]}>{ga4.label}</Pill>
    </>
  )
}
