// The pieces of the first screen: what needs doing (most urgent first), what
// people are waiting on, whether everything is working, and the latest orders.
import type { ReactNode } from 'react'
import Link from 'next/link'
import { Icon } from './icons'
import { StagePill } from './OrderRows'
import { Panel, Pill, type Tone } from './ui'

export interface HomeTask { key: string; tone: 'urgent' | 'attention' | 'info'; title: string; detail: string; href: string }
const WORD = { urgent: 'Do today', attention: 'Needs you', info: 'To check' } as const
const TONE: Record<HomeTask['tone'], Tone> = { urgent: 'bad', attention: 'action', info: 'info' }

export function TaskList({ tasks }: { tasks: HomeTask[] }) {
  return (
    <Panel title="Needs doing" id="needs-doing" flush aside={<Link href="/admin/workstation" className="text-sm font-semibold underline underline-offset-4">Open the Workstation</Link>}>
      {tasks.length === 0 ? (
        <p className="m-0 border-t border-zinc-200 px-5 py-6 text-sm text-zinc-600">Nothing is waiting on you right now.</p>
      ) : (
        <ul className="adm-rows">
          {tasks.map((t) => (
            <li key={t.key}>
              <Link href={t.href} className="adm-row flex-nowrap">
                <span className="w-[84px] shrink-0"><Pill tone={TONE[t.tone]}>{WORD[t.tone]}</Pill></span>
                <span className="min-w-0 flex-1"><b className="block">{t.title}</b><small className="block">{t.detail}</small></span>
                <Icon name="next" size={17} className="shrink-0 text-zinc-400" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

export function WaitingList({ items }: { items: { key: string; label: string; href: string }[] }) {
  return (
    <Panel title="People waiting on you" id="waiting" flush>
      {items.length === 0 ? (
        <p className="m-0 border-t border-zinc-200 px-5 py-5 text-sm text-zinc-600">No messages, samples, reviews or reminders are waiting.</p>
      ) : (
        <ul className="adm-rows">
          {items.map((i) => (
            <li key={i.key}><Link href={i.href} className="adm-row flex-nowrap"><b className="min-w-0 flex-1 !font-medium">{i.label}</b><Icon name="next" size={17} className="shrink-0 text-zinc-400" /></Link></li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

export function HealthPanel({ headline, state, items }: { headline: string; state: 'good' | 'action' | 'bad'; items: { key: string; title: string; summary: string; tone: 'action' | 'bad' }[] }) {
  return (
    <Panel title="Is everything working?" id="health" flush aside={<Pill dot tone={state}>{state === 'good' ? 'Working' : state === 'bad' ? 'Problem' : 'Partly set up'}</Pill>}>
      <p className="m-0 px-4 pb-3 text-sm text-zinc-700 lg:px-5">{headline}</p>
      {items.length > 0 && (
        <ul className="adm-rows" data-line="">
          {items.slice(0, 5).map((c) => (
            <li key={c.key} className="px-4 py-3 text-sm lg:px-5"><span className="flex flex-wrap items-center gap-2"><b className="font-semibold">{c.title}</b><Pill tone={c.tone}>{c.tone === 'bad' ? 'Problem' : 'Not set up'}</Pill></span><span className="mt-0.5 block text-zinc-600">{c.summary}</span></li>
          ))}
        </ul>
      )}
      <p className="m-0 border-t border-zinc-200 px-4 py-3 text-sm font-semibold lg:px-5"><Link href="/admin/status" className="underline underline-offset-4">{items.length > 5 ? `See all ${items.length} on Status` : 'Open Status'}</Link></p>
    </Panel>
  )
}

export interface LatestOrder { id: string; code: string; status: string | null; statusLabel: string; test: boolean; customer: string; total: string; placed: string | null }
export function LatestOrders({ orders, allHref }: { orders: LatestOrder[]; allHref: string }) {
  return (
    <Panel title="Latest orders" id="latest" flush aside={<Link href={allHref} className="text-sm font-semibold underline underline-offset-4">All orders</Link>}>
      {orders.length === 0 ? (
        <p className="m-0 border-t border-zinc-200 px-5 py-6 text-sm text-zinc-600">No orders yet. They appear here as soon as one is placed.</p>
      ) : (
        <ul className="adm-rows">
          {orders.map((o) => (
            <li key={o.id}>
              <Link href={`/admin/orders/${o.id}`} className="adm-row">
                <span className="w-[92px] font-mono text-sm font-semibold">{o.code}</span>
                <b className="min-w-0 flex-1 truncate">{o.customer}</b>
                <b className="tabular-nums">{o.total}</b>
                <span className="full flex flex-wrap items-center gap-2"><StagePill status={o.status} label={o.statusLabel} />{o.test && <Pill>Test</Pill>}{o.placed && <small>{o.placed}</small>}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

export interface Job { key: string; href: string; tone: Tone; tag: string; code?: string | null; title: string; aside?: ReactNode; why: string; todo?: string; when?: ReactNode; late?: boolean }

/** Open jobs, one row each. The whole row opens the record where the job is done. */
export function JobList({ jobs }: { jobs: Job[] }) {
  return (
    <ul className="adm-rows">
      {jobs.map((j) => (
        <li key={j.key}>
          <Link href={j.href} className="adm-row adm-job">
            <span className="tag"><Pill tone={j.tone}>{j.tag}</Pill></span>
            <span className="min-w-0 flex-1">
              <b className="block">{j.code && <span className="font-mono">{j.code} </span>}{j.title}{j.aside && <span className="aside"> {j.aside}</span>}</b>
              <small className="block">{j.why}{j.todo ? ` ${j.todo}` : ''}</small>
              {j.when && <small className={`block ${j.late ? 'late' : ''}`}>{j.when}</small>}
            </span>
            <Icon name="next" size={17} className="shrink-0 text-zinc-400" />
          </Link>
        </li>
      ))}
    </ul>
  )
}
