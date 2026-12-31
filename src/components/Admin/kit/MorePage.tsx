// The phone's More tab: every page that is not on the bottom bar, in the same
// groups as the laptop sidebar, each with one line saying what is waiting or
// what it is for, then Sign out. It works on a laptop too.
import Link from 'next/link'
import { GROUPS, TABS } from './brand'
import { Icon } from './icons'
import { PageHeader, Pill } from './ui'

export function MorePage({ notes, signOut, shopHref }: { notes: Record<string, { text: string; waiting?: boolean }>; signOut: () => Promise<void>; shopHref: string }) {
  const onBar = new Set(TABS.map((t) => t.href))
  return (
    <div className="adm-stack">
      <PageHeader title="More" intro="Everything that isn’t on the bottom bar." />
      {GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => !onBar.has(i.href)) })).filter((g) => g.items.length > 0).map((g) => (
        <section key={g.label} aria-labelledby={`more-${g.label.replace(/\W+/g, '-').toLowerCase()}`}>
          <h2 id={`more-${g.label.replace(/\W+/g, '-').toLowerCase()}`} className="mb-2 px-1 text-sm font-semibold text-zinc-600">{g.label}</h2>
          <div className="adm-panel">
            <ul className="adm-rows">
              {g.items.map((i) => (
                <li key={i.href}>
                  <Link href={i.href} className="adm-row flex-nowrap">
                    <Icon name={i.icon} size={21} className="shrink-0 text-zinc-500" />
                    <span className="min-w-0 flex-1"><b className="block">{i.label}</b><small className="block">{notes[i.href]?.text ?? i.note}</small></span>
                    {notes[i.href]?.waiting && <Pill tone="action">Waiting</Pill>}
                    <Icon name="next" size={17} className="shrink-0 text-zinc-400" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ))}
      <div className="grid gap-2 sm:grid-cols-2">
        <a href={shopHref} target="_blank" rel="noopener" className="adm-btn"><Icon name="shop" size={18} /> Open the shop</a>
        <form action={signOut}><button type="submit" className="adm-btn w-full" data-kind="danger"><Icon name="signout" size={18} /> Sign out</button></form>
      </div>
    </div>
  )
}
