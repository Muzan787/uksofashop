import type { Metadata } from 'next'
// src/app/admin/status/page.tsx
//
// Is everything working? One card per part of the shop - green (OK), amber
// (not set up yet) or red (problem) - in words as well as colour, with a
// sentence you can act on and a few supporting facts. The verdicts come from
// utils/health/checks.ts, the same function behind the Home health card.
import { createClient } from '@/utils/supabase/server'
import { loadHealthReport } from '@/utils/health/loadHealth'
import { dualTimeText } from '@/utils/adminTime'
import { StatePill, STATE_EDGE } from '@/components/Admin/HealthState'
import { PageHeader } from '@/components/Admin/kit/ui'

export const metadata: Metadata = { title: 'Status' }
export const dynamic = 'force-dynamic'

export default async function AdminStatusPage() {
  const supabase = await createClient()
  const report = await loadHealthReport(supabase)
  const counts = {
    red: report.checks.filter(c => c.state === 'red').length,
    amber: report.checks.filter(c => c.state === 'amber').length,
  }

  return (
    <div className="adm-stack">
      <header className="space-y-3">
        <PageHeader title="Status" intro={report.headline} />
        <div className="flex flex-wrap items-center gap-2">
          <StatePill state={report.state} />
          {counts.red > 0 && <span className="text-sm text-ink-700">{counts.red} {counts.red === 1 ? 'problem' : 'problems'}</span>}
          {counts.amber > 0 && <span className="text-sm text-ink-700">{counts.amber} not set up yet</span>}
          <span className="text-xs text-ink-500">Checked {dualTimeText(new Date())}</span>
        </div>
      </header>

      <ul className="m-0 grid list-none items-start gap-3 p-0 lg:grid-cols-2 lg:gap-4">
        {report.checks.map(c => (
          <li key={c.key} id={c.key} className={`scroll-mt-6 rounded-md border border-l-4 border-calico-300 bg-white p-4 shadow-sm ${STATE_EDGE[c.state]}`}>
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-base font-bold text-ink-900">{c.title}</h2>
              <StatePill state={c.state} />
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-700">{c.summary}</p>
            {c.details.length > 0 && (
              <ul className="mt-2 space-y-1 border-t border-calico-100 pt-2 text-xs leading-relaxed text-ink-500">
                {c.details.map((d, i) => <li key={i} className="break-words">{d}</li>)}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
