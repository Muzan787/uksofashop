// The admin's shared pieces (Run 28): page header, panel, figures, status pill,
// filter chips, notes, empty state, rows and a small bar chart. The same file
// lives in both shops' admins, so a page built here looks and behaves the same
// in each; colours come from admin-kit.css and the shop's own brand block.
//
// Rules the pieces enforce: figures are tabular; a figure that could not be
// loaded says "Unknown", never 0; colour never carries meaning without words;
// touch targets are at least 44px on a phone.
import type { CSSProperties, ReactNode } from 'react'
import Link from 'next/link'

export type Tone = 'plain' | 'ready' | 'info' | 'action' | 'attention' | 'good' | 'bad' | 'blocked' | 'quiet'

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export function PageHeader({ title, intro, lead, actions, crumbs, children }: {
  title: ReactNode
  intro?: ReactNode
  lead?: ReactNode
  actions?: ReactNode
  /** Where this page sits, for pages below a section. */
  crumbs?: { href: string; label: string }[]
  /** Pills or facts that belong beside the title. */
  children?: ReactNode
}) {
  const text = intro ?? lead
  return (
    <header className="adm-head">
      <div>
        {crumbs && (
          <nav aria-label="Breadcrumb" className="adm-crumbs">
            <span aria-hidden="true">←</span>
            {crumbs.map((c, i) => (
              <span key={c.href}>
                {i > 0 && <span aria-hidden="true">/ </span>}
                <Link href={c.href}>{c.label}</Link>
              </span>
            ))}
          </nav>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1>{title}</h1>
          {children}
        </div>
        {text && <div className="adm-lead">{text}</div>}
      </div>
      {actions && <div className="adm-actions print:hidden">{actions}</div>}
    </header>
  )
}

export function Panel({ title, aside, id, children, className = '', tone = 'plain', flush = false }: {
  title?: string
  aside?: ReactNode
  id?: string
  children: ReactNode
  className?: string
  tone?: 'plain' | 'action'
  /** For lists and tables that run edge to edge. */
  flush?: boolean
}) {
  const heading = title ? `${id ?? slug(title)}-heading` : undefined
  return (
    <section id={id} aria-labelledby={heading} data-tone={tone} className={`adm-panel ${className}`}>
      {(title || aside) && (
        <div className="adm-panel-head">
          {title && <h2 id={heading}>{title}</h2>}
          {aside}
        </div>
      )}
      <div className="adm-panel-body" data-flush={flush ? '' : undefined}>{children}</div>
    </section>
  )
}

export function Metrics({ children, cols = 4, label = 'Figures' }: { children: ReactNode; cols?: 2 | 3 | 4 | 5 | 6; label?: string }) {
  return <div role="group" aria-label={label} className="adm-metrics" style={{ '--cols': cols } as CSSProperties}>{children}</div>
}

export function Metric({ label, value, note, href, tone = 'plain' }: { label: string; value: ReactNode; note?: ReactNode; href?: string; tone?: Tone }) {
  const t = tone === 'attention' ? 'action' : tone
  const body = (
    <>
      <span className="t">{label}</span>
      <span className="n">{value ?? 'Unknown'}</span>
      {note && <span className="d">{note}</span>}
    </>
  )
  return href ? <Link href={href} data-tone={t} className="adm-metric">{body}</Link> : <div data-tone={t} className="adm-metric">{body}</div>
}

export function Pill({ tone = 'quiet', children, dot = false, className = '', title }: { tone?: Tone; children: ReactNode; dot?: boolean; className?: string; title?: string }) {
  return <span title={title} data-tone={tone} data-dot={dot ? '' : undefined} className={`adm-pill ${className}`}>{children}</span>
}

export function EmptyState({ title, body, action }: { title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="adm-empty">
      <b>{title}</b>
      {body && <p>{body}</p>}
      {action}
    </div>
  )
}

export function Note({ tone = 'plain', children, role }: { tone?: 'plain' | 'good' | 'bad' | 'warn' | 'info'; children: ReactNode; role?: 'status' | 'alert' }) {
  return <div role={role} data-tone={tone} className="adm-note">{children}</div>
}

/** Filters that are links: they work without JavaScript and can be shared or bookmarked. */
export function Chips({ label, items }: { label: string; items: { href: string; text: string; count?: number | null; on: boolean }[] }) {
  return (
    <nav aria-label={label}>
      <ul className="adm-chips">
        {items.map((i) => (
          <li key={i.href + i.text}>
            <Link href={i.href} aria-current={i.on ? 'page' : undefined} scroll={false}>
              {i.text}
              {i.count !== undefined && i.count !== null && <span>{i.count}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** A search box that keeps the page's other filters. */
export function Finder({ action, q, placeholder, label, keep = {}, id = 'find' }: { action: string; q: string; placeholder: string; label: string; keep?: Record<string, string | undefined>; id?: string }) {
  return (
    <form action={action} method="get" role="search" className="adm-finder">
      {Object.entries(keep).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      <label htmlFor={id} className="sr-only">{label}</label>
      <input id={id} name="q" type="search" defaultValue={q} maxLength={80} autoComplete="off" placeholder={placeholder} className="adm-input" />
      <button type="submit" className="adm-btn">Search</button>
    </form>
  )
}

export function Pager({ page, last, href }: { page: number; last: number; href: (page: number) => string }) {
  if (last <= 1) return null
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-4">
      {page > 1 ? <Link href={href(page - 1)} className="adm-btn">Newer</Link> : <span />}
      <span className="text-sm tabular-nums text-zinc-600">Page {page} of {last}</span>
      {page < last ? <Link href={href(page + 1)} className="adm-btn">Older</Link> : <span />}
    </nav>
  )
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export interface DayPoint { day: string; value: number; label: string }

/** One bar a day. Every value is also in the hidden table, so nothing is only a picture. */
export function DayBars({ points, caption }: { points: DayPoint[]; caption: string }) {
  const max = Math.max(1, ...points.map((p) => p.value))
  const short = (d: string) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`
  return (
    <figure className="m-0">
      <ul className="adm-bars" aria-hidden="true">
        {points.map((p) => (
          <li key={p.day} data-zero={p.value === 0 ? '' : undefined}>
            <span style={{ height: `${Math.round((p.value / max) * 100)}%` }} />
            <em>{short(p.day)}: {p.label}</em>
          </li>
        ))}
      </ul>
      {points.length > 0 && (
        <div className="adm-axis" aria-hidden="true">
          <span>{short(points[0]!.day)}</span>
          <span>{short(points[points.length - 1]!.day)}</span>
        </div>
      )}
      <table className="sr-only">
        <caption>{caption}</caption>
        <tbody>{points.map((p) => <tr key={p.day}><th scope="row">{short(p.day)}</th><td>{p.label}</td></tr>)}</tbody>
      </table>
    </figure>
  )
}

/** What a page shows while its figures load: the same shape, so nothing jumps. */
export function PageSkeleton() {
  return (
    <div className="adm-stack" role="status" aria-label="Loading">
      <div className="adm-skel" style={{ height: 32, width: 220 }} />
      <div className="adm-skel" style={{ height: 96 }} />
      <div className="adm-skel" style={{ height: 320 }} />
    </div>
  )
}

export interface Step { label: string; done: boolean; note: ReactNode }

/** How far an order has come, one box a stage. */
export function Steps({ label, steps }: { label: string; steps: Step[] }) {
  return (
    <ol aria-label={label} className="adm-steps">
      {steps.map((s, i) => (
        <li key={s.label} data-done={s.done ? '' : undefined}>
          <strong>{i + 1}. {s.done && <><span aria-hidden="true">✓ </span><span className="sr-only">Done: </span></>}{s.label}</strong>
          <span>{s.note}</span>
        </li>
      ))}
    </ol>
  )
}
