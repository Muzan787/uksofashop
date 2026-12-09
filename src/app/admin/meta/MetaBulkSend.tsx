'use client'
// src/app/admin/meta/MetaBulkSend.tsx
//
// Run 18: the two manual one-press buttons in Admin -> Meta -> Ready to send.
// The counts and the preview come from the page's own queue (the same
// classification as every row below). The server re-checks every event when
// the owner confirms, so the preview can only be smaller at send time, never
// larger. One confirmation starts one bounded batch; the receipt says what
// Meta did with each event.

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, ShoppingCart, Truck } from 'lucide-react'
import { sendAllEligibleMeta, type BulkSendResult } from '@/app/actions/metaBulk'

export type BulkPreview = {
  kind: 'purchase' | 'delivered'
  /** Eligible now, oldest deadline first: order reference and send-by text. */
  eligible: { ref: string; sendBy: string }[]
  /** Unsent but not sendable, by reason label, e.g. "Cannot send: no ad consent" -> 3. */
  skipped: { label: string; count: number }[]
  oldestDeadline: string | null
  /** Sent events with an unclear reply that the safe retry policy allows now (order references). */
  retryDue: string[]
}

const COPY = {
  purchase: { title: 'Purchases', button: 'Send all eligible Purchases', Icon: ShoppingCart, tone: 'bg-blue-700 hover:bg-blue-800' },
  delivered: { title: 'Delivered', button: 'Send all eligible Delivered', Icon: Truck, tone: 'bg-green-700 hover:bg-green-800' },
} as const

const BATCH = 10

export function Receipt({ r }: { r: Extract<BulkSendResult, { ok: true }> }) {
  return (
    <div role="status" className="mt-3 rounded-sm border border-calico-300 bg-calico-50 p-3 text-xs leading-relaxed text-ink-900">
      <p className="m-0 font-bold">
        Done: {r.accepted} accepted by Meta · {r.refused} refused · {r.unclear} reply unclear · {r.notSent + r.skipped} not sent
        {r.busy ? ` · ${r.busy} busy in another tab` : ''}{r.retried ? ` · ${r.retried} safe retries` : ''}
      </p>
      {r.remaining > 0 && (
        <p className="m-0 mt-1 font-semibold text-ember-700">
          {r.remaining} more still ready. This press stopped at its limit; press the button again to continue.
        </p>
      )}
      {r.ready === 0 && <p className="m-0 mt-1">Nothing was ready when the server checked again. Nothing was sent.</p>}
      {r.lines.length > 0 && (
        <ul className="m-0 mt-2 list-none space-y-0.5 p-0 font-mono text-[11px] text-ink-700">
          {r.lines.map(line => <li key={line}>{line}</li>)}
        </ul>
      )}
    </div>
  )
}

function BulkButton({ preview }: { preview: BulkPreview }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [confirming, setConfirming] = useState(false)
  const [result, setResult] = useState<BulkSendResult | null>(null)
  const c = COPY[preview.kind]
  const n = preview.eligible.length
  const retries = preview.retryDue.length
  const skippedTotal = preview.skipped.reduce((a, s) => a + s.count, 0)

  const send = () => {
    if (pending) return
    setConfirming(false)
    setResult(null)
    startTransition(async () => {
      const r = await sendAllEligibleMeta(preview.kind)
      setResult(r)
      router.refresh()
    })
  }

  return (
    <div className="rounded-md border border-calico-300 bg-white p-4 shadow-sm">
      <p className="m-0 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink-700">
        <c.Icon className="h-4 w-4" aria-hidden="true" /> {c.title}
      </p>
      <p className="m-0 mt-1 text-sm text-ink-700">
        <strong className="text-ink-900">{n}</strong> ready to send
        {preview.oldestDeadline ? <> · oldest must be sent by <strong className="text-ink-900">{preview.oldestDeadline}</strong></> : null}
        {skippedTotal ? <> · {skippedTotal} unsent with a reason</> : null}
        {retries ? <> · {retries} unclear repl{retries === 1 ? 'y' : 'ies'} due a safe retry</> : null}
      </p>
      <button
        type="button"
        disabled={(n === 0 && retries === 0) || pending}
        aria-expanded={confirming}
        onClick={() => setConfirming(true)}
        className={`mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-sm px-3 py-2.5 text-sm font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-50 ${c.tone}`}
      >
        {pending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
        {pending ? 'Sending… keep this page open' : `${c.button} (${n})`}
      </button>

      {confirming && !pending && (
        <div role="dialog" aria-label={`Confirm ${c.button}`} className="mt-3 rounded-sm border border-amber-300 bg-amber-50 p-3 text-xs leading-relaxed text-ink-900">
          <p className="m-0 font-bold">
            Send {Math.min(n, BATCH)} new {preview.kind === 'purchase' ? 'Purchase' : 'Delivered'} event{Math.min(n, BATCH) === 1 ? '' : 's'} to Meta now, oldest deadline first?
          </p>
          <ul className="m-0 mt-1.5 list-none space-y-0.5 p-0 font-mono text-[11px]">
            {preview.eligible.slice(0, BATCH).map(e => <li key={e.ref}>#{e.ref} · send by {e.sendBy}</li>)}
          </ul>
          {n > BATCH && <p className="m-0 mt-1">{n - BATCH} more wait for the next press.</p>}
          {retries > 0 && <p className="m-0 mt-1">Also retries {retries} unclear repl{retries === 1 ? 'y' : 'ies'} with the same event id ({preview.retryDue.map(r => `#${r}`).join(', ')}); Meta counts each once.</p>}
          {preview.kind === 'delivered' && <p className="m-0 mt-1">An order whose Purchase is still unsent gets its Purchase first, as the single button does.</p>}
          {skippedTotal > 0 && (
            <p className="m-0 mt-1 text-ink-700">
              Not included: {preview.skipped.map(s => `${s.label} (${s.count})`).join(' · ')}.
            </p>
          )}
          <p className="m-0 mt-1 text-ink-700">Each one is checked again on the server before it is sent. Nothing is sent automatically later.</p>
          <div className="mt-2.5 flex gap-2">
            <button type="button" onClick={send} className={`min-h-11 flex-1 rounded-sm px-3 text-sm font-bold text-white ${c.tone}`}>Yes, send now</button>
            <button type="button" onClick={() => setConfirming(false)} className="min-h-11 flex-1 rounded-sm border border-calico-300 bg-white px-3 text-sm font-bold text-ink-900">Cancel</button>
          </div>
        </div>
      )}

      {result && !result.ok && <p role="alert" className="m-0 mt-3 text-xs font-semibold text-red-700">{result.text}</p>}
      {result && result.ok && <Receipt r={result} />}
    </div>
  )
}

export default function MetaBulkSend({ purchase, delivered }: { purchase: BulkPreview; delivered: BulkPreview }) {
  return (
    <section aria-labelledby="ready-to-send-heading" className="space-y-3">
      <div>
        <h2 id="ready-to-send-heading" className="m-0 text-base font-bold text-ink-900">Ready to send</h2>
        <p className="m-0 mt-0.5 text-sm text-ink-600">
          Manual mode: nothing goes to Meta until you press a button. One press sends one batch (up to {BATCH}), and the single Send buttons below still work.
        </p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <BulkButton preview={purchase} />
        <BulkButton preview={delivered} />
      </div>
    </section>
  )
}
