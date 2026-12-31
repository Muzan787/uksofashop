// src/app/admin/workstation/page.tsx
//
// Workstation (Run 8): one line per job, grouped Urgent / Needs action /
// Waiting on customer / Needs review / Completed, with filters. Each line opens
// the exact record where the existing guarded action is done. See
// utils/workstation.ts for what it reads and what it will never do.
import Link from 'next/link'
import { Chips, Finder, PageHeader, Panel } from '@/components/Admin/ui/AdminUi'
import { JobList } from '@/components/Admin/kit/HomePieces'
import { loadWorkstation } from '@/utils/workstation'
import { dayText, dualTimeText } from '@/utils/adminTime'
import { WORK_GROUPS, WORK_TYPES, filterWork, parseWorkFilters, type WorkGroup, type WorkItem } from '@/utils/workstationRules'

export const dynamic = 'force-dynamic'

const TONE: Record<WorkGroup, 'action' | 'info' | 'quiet' | 'good' | 'bad'> = {
  urgent: 'bad', action: 'action', waiting: 'info', review: 'quiet', completed: 'good',
}

/** UK and Pakistan times, the admin's standard (utils/adminTime). */
function when(iso: string | null | undefined): string {
  return iso ? dualTimeText(iso) ?? '' : ''
}

export default async function WorkstationPage(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await props.searchParams
  const f = parseWorkFilters(sp)
  const data = await loadWorkstation()
  const shown = filterWork(data.items, f)
  const href = (over: Partial<{ group: string; type: string; q: string }>) => {
    const p = new URLSearchParams()
    const g = over.group ?? f.group; const t = over.type ?? f.type; const q = over.q ?? f.q
    if (g !== 'open') p.set('group', g)
    if (t !== 'all') p.set('type', t)
    if (q) p.set('q', q)
    const s = p.toString()
    return `/admin/workstation${s ? `?${s}` : ''}`
  }
  const inGroup = (g: WorkGroup) => data.items.filter(i => i.group === g && (f.type === 'all' || i.type === f.type)).length
  const open = data.items.filter(i => i.group !== 'completed' && (f.type === 'all' || i.type === f.type)).length

  return (
    <div className="space-y-5">
      <PageHeader
        title="Workstation"
        lead="Every open job, one line each, with what to do and by when. Each button opens the exact order or page where the job is done with the usual safeguards; nothing is sent or changed from here."
      />

      {data.failed.length > 0 && (
        <p role="status" className="m-0 rounded-md border border-mulberry-700/30 bg-mulberry-50 px-4 py-3 text-sm text-mulberry-700">
          Could not load: {data.failed.join(', ')}. Those jobs are missing from the list below, not zero.
        </p>
      )}

      <section className="flex flex-col gap-3" aria-label="Filters">
        <Chips label="Group" items={[
          { href: href({ group: 'open' }), text: 'All open', count: open, on: f.group === 'open' },
          ...WORK_GROUPS.map(g => ({ href: href({ group: g.key }), text: g.label, count: inGroup(g.key), on: f.group === g.key })),
        ]} />
        <Chips label="Kind of job" items={[
          { href: href({ type: 'all' }), text: 'Every kind', on: f.type === 'all' },
          ...WORK_TYPES.map(t => ({ href: href({ type: t.key }), text: t.label, on: f.type === t.key })),
        ]} />
        <Finder action="/admin/workstation" q={f.q} label="Find by order code" placeholder="Order code" keep={{ group: f.group === 'open' ? undefined : f.group, type: f.type === 'all' ? undefined : f.type }} />
      </section>

      <Panel title={`${shown.length} ${shown.length === 1 ? 'job' : 'jobs'}`} flush>
        {shown.length === 0 ? (
          <p className="m-0 border-t border-calico-300 px-5 py-6 text-sm text-ink-500">Nothing here{f.q || f.type !== 'all' || f.group !== 'open' ? ' for these filters' : ''}.</p>
        ) : (
          <JobList jobs={shown.map((i: WorkItem) => ({
            key: i.id, href: i.href, tone: TONE[i.group], tag: WORK_GROUPS.find(g => g.key === i.group)?.label ?? '',
            code: i.code, title: i.what, why: i.why, todo: i.group === 'completed' ? undefined : i.action,
            when: i.doneAt ? when(i.doneAt)
              : i.deadline && i.type === 'meta_send' ? `Meta accepts it until ${when(i.deadline)}`
              : i.deadline && i.type === 'verify_order' ? `Delivery wanted ${dayText(i.deadline)}` : undefined,
            late: i.group === 'urgent',
          }))} />
        )}
      </Panel>

      <Panel title="Counted on their own pages">
        <ul className="m-0 grid list-none gap-2 p-0 text-sm sm:grid-cols-3">
          <li><Link href="/admin/leads?tab=reminders" className="inline-flex min-h-11 items-center gap-1 lg:min-h-0">Baskets waiting for a reminder: <strong>{data.leadsWaiting ?? 'unknown'}</strong></Link></li>
          <li><Link href="/admin/google" className="inline-flex min-h-11 items-center gap-1 lg:min-h-0">Google-click rows not verified in Google Ads: <strong>{data.googleUnverified ?? 'unknown'}</strong></Link></li>
          <li><Link href="/admin/status" className="inline-flex min-h-11 items-center gap-1 lg:min-h-0">Emails not sent (7 days): <strong>{data.failedEmails ?? 'unknown'}</strong></Link></li>
        </ul>
      </Panel>
    </div>
  )
}
