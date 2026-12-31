'use client'
// src/app/admin/settings/DeliveryFeesEditor.tsx
//
// The areas that pay for delivery: a name, a charge and its postcode
// districts. Saving changes what checkout charges from the next quote on;
// orders already placed keep the charge they were placed with.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Plus } from 'lucide-react'
import { removeDeliveryArea, saveDeliveryArea } from '@/app/actions/settings'
import { checkFeeArea, type FeeArea } from '@/utils/deliveryFeesForm'
import { askFirst } from '@/components/Admin/kit/confirm'
import { gbpFigure } from '@/utils/shopSettings'

export interface FeeGroup extends FeeArea { outcodes: string[]; miles: number[] }

export default function DeliveryFeesEditor({ groups, canEdit }: { groups: FeeGroup[]; canEdit: boolean }) {
  const [adding, setAdding] = useState(false)
  return (
    <div className="mt-3">
      <ul className="m-0 list-none divide-y divide-calico-100 border-y border-calico-100 p-0">
        {groups.map(g => (
          <li key={`${g.fee}-${g.region}`}>
            <details>
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="block font-semibold text-ink-900">{g.region}</span>
                  <span className="block text-sm text-ink-500">
                    {g.outcodes.length} {g.outcodes.length === 1 ? 'district' : 'districts'}
                    {g.miles.length > 0 && ` · ${Math.min(...g.miles)}-${Math.max(...g.miles)} miles`}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-bold tabular-nums text-ink-900">{gbpFigure(g.fee)}</span>
                  <span className="block text-sm font-semibold underline">{canEdit ? 'Edit' : 'Districts'}</span>
                </span>
              </summary>
              {canEdit ? <AreaForm group={g} /> : <p className="m-0 pb-3 font-mono text-xs leading-relaxed text-ink-700">{g.outcodes.join(' ')}</p>}
            </details>
          </li>
        ))}
      </ul>
      {!canEdit ? <p className="m-0 mt-3 text-sm text-ink-500">Shown here to check. Editing opens once the database update for it is applied.</p> : adding
        ? <div className="mt-4 rounded-md border border-calico-300 p-3"><p className="m-0 font-bold">New area</p><AreaForm group={null} onDone={() => setAdding(false)} /></div>
        : <button type="button" className="adm-btn mt-4" onClick={() => setAdding(true)}><Plus className="h-4 w-4" aria-hidden="true" /> Add an area</button>}
    </div>
  )
}

function AreaForm({ group, onDone }: { group: FeeGroup | null; onDone?: () => void }) {
  const router = useRouter()
  const [region, setRegion] = useState(group?.region ?? '')
  const [fee, setFee] = useState(group ? String(group.fee) : '')
  const [codes, setCodes] = useState(group?.outcodes.join(' ') ?? '')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const from = group ? { region: group.region, fee: group.fee } : null

  async function run(act: () => Promise<{ ok: true } | { ok: false; text: string }>, done: string) {
    setBusy(true)
    const res = await act().catch(() => ({ ok: false as const, text: 'Couldn’t reach the server. Try again.' }))
    setBusy(false)
    setMessage(res.ok ? { ok: true, text: done } : { ok: false, text: res.text })
    if (res.ok) { router.refresh(); onDone?.() }
  }

  async function save() {
    const checked = checkFeeArea({ from, region, fee, outcodes: codes })
    if (!checked.ok) { setMessage({ ok: false, text: checked.text }); return }
    const n = checked.p.outcodes.length
    if (!await askFirst(`Charge ${gbpFigure(checked.p.fee)} for delivery to ${checked.p.region} (${n} ${n === 1 ? 'district' : 'districts'})? Customers pay this from their next quote.`)) return
    await run(() => saveDeliveryArea({ from, region, fee, outcodes: codes }), 'Saved. Checkout charges this from now on.')
  }

  return (
    <div className="grid gap-3 pb-4 pt-2 sm:grid-cols-[1fr_9rem]">
      <label className="adm-field"><span>Area</span><input className="adm-input" value={region} maxLength={60} onChange={e => setRegion(e.target.value)} placeholder="e.g. Devon" /></label>
      <label className="adm-field"><span>Charge (£)</span><input className="adm-input" value={fee} inputMode="decimal" onChange={e => setFee(e.target.value)} /></label>
      <label className="adm-field sm:col-span-2"><span>Postcode districts</span>
        <textarea className="adm-input font-mono" rows={4} value={codes} autoCapitalize="characters" spellCheck={false} onChange={e => setCodes(e.target.value)} placeholder="EX1 EX2 EX3" /></label>
      <p className="m-0 text-sm text-ink-500 sm:col-span-2">The first half of each postcode, with spaces between. A district taken out goes back to free delivery.</p>
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button type="button" className="adm-btn" data-kind="primary" disabled={busy} onClick={() => void save()}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />} {group ? 'Save area' : 'Add area'}
        </button>
        {group
          ? <button type="button" className="adm-btn" data-kind="danger" disabled={busy} onClick={async () => {
              if (await askFirst(`Make delivery free for all ${group.outcodes.length} districts in ${group.region}? The area is removed.`)) {
                await run(() => removeDeliveryArea({ region: group.region, fee: group.fee }), 'Removed. Delivery there is free now.')
              }
            }}>Make it free</button>
          : <button type="button" className="adm-btn" disabled={busy} onClick={onDone}>Cancel</button>}
      </div>
      {message && <p role={message.ok ? 'status' : 'alert'} className={`m-0 text-sm font-semibold sm:col-span-2 ${message.ok ? 'text-green-800' : 'text-red-700'}`}>{message.text}</p>}
    </div>
  )
}
