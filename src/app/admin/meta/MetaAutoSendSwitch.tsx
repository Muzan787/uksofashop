'use client'
// src/app/admin/meta/MetaAutoSendSwitch.tsx
//
// Run 14: On / Off for automatic Meta sending. Turning it on asks first.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { setMetaAutoSend } from '@/app/actions/tracking'
import { askFirst } from '@/components/Admin/kit/confirm'

export default function MetaAutoSendSwitch({ on, installed }: { on: boolean; installed: boolean }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  async function change(next: boolean) {
    const ask = next
      ? 'Turn on automatic sending? Every 30 minutes the shop will send events marked “Ready to send”, oldest deadline first, exactly as the Send button would. Hold and Don’t send still apply.'
      : 'Stop automatic sending? Nothing more is sent automatically; the Send button still works.'
    if (!(await askFirst(ask))) return
    setBusy(true)
    setMessage(null)
    const res = await setMetaAutoSend(next)
    setBusy(false)
    setMessage(res.ok ? { ok: true, text: next ? 'On. The next run sends what is ready.' : 'Off. Nothing more is sent automatically.' } : { ok: false, text: res.text })
    if (res.ok) router.refresh()
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={busy || !installed}
        onClick={() => change(!on)}
        className={`inline-flex min-h-12 items-center gap-2 rounded-sm border px-4 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-60 ${
          on ? 'border-ember-500 bg-white text-ink-900 hover:bg-calico-100' : 'border-green-600 bg-green-600 text-white hover:bg-green-700'
        }`}
      >
        {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {on ? 'Stop automatic sending' : 'Turn on automatic sending'}
      </button>
      {message && (
        <p role="status" className={`m-0 text-sm ${message.ok ? 'text-green-800' : 'text-ember-700'}`}>{message.text}</p>
      )}
    </div>
  )
}
