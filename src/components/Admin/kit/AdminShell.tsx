'use client'
// The frame around every admin page (Run 28): a grouped sidebar on a laptop,
// five tabs on a phone, and a top bar with one search for pages, orders and
// products. The same file lives in both shops; the shop's name, icons and list
// of pages come from ./brand and ./icons.
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { BRAND, GROUPS, TABS, currentPage, currentTab } from './brand'
import { Icon } from './icons'
import { CommandPalette } from './CommandPalette'
import { ConfirmHost } from './confirm'

export interface Pulse {
  /** Waiting work by page address, e.g. { '/admin/orders': 4 }. */
  counts: Record<string, number>
  /** Everything a person should act on, for the bell. */
  todo: number | null
  latest: { id: string; code: string; name: string } | null
}

const REFRESH_MS = 90_000

/**
 * The page inside the frame. It is a component of its own on purpose: a page
 * that is still arriving makes whatever holds it wait, and when <main> itself
 * waited, React 19.2 claimed <main> twice and threw the whole page away
 * (error 418, seen on live staff pages until Run 28).
 */
function PageSlot({ children }: { children: React.ReactNode }) {
  return children
}

export function AdminShell({ email, signOut, children }: { email: string; signOut: () => Promise<void>; children: React.ReactNode }) {
  const pathname = usePathname()
  const [finding, setFinding] = useState(false)
  const [pulse, setPulse] = useState<Pulse | null>(null)
  const [arrived, setArrived] = useState<Pulse['latest']>(null)
  const seen = useRef<string | null>(null)
  const page = currentPage(pathname)
  const tab = currentTab(pathname)

  // The counts beside the menu, and a quiet note when a new order lands while
  // the admin is open. A failed read keeps the last answer rather than showing 0.
  const beat = useCallback(async () => {
    if (document.visibilityState === 'hidden') return
    try {
      const res = await fetch('/admin/pulse', { cache: 'no-store' })
      if (!res.ok) return
      const next = (await res.json()) as Pulse
      setPulse(next)
      const id = next.latest?.id ?? null
      if (seen.current && id && id !== seen.current) setArrived(next.latest)
      if (id) seen.current = id
    } catch { /* offline for a moment: the next beat tries again */ }
  }, [])
  useEffect(() => {
    const first = setTimeout(beat, 0)
    const t = setInterval(beat, REFRESH_MS)
    document.addEventListener('visibilitychange', beat)
    return () => { clearTimeout(first); clearInterval(t); document.removeEventListener('visibilitychange', beat) }
  }, [beat, pathname])

  // Ctrl K, or / when not typing, opens the search from anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable="true"]')
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) { e.preventDefault(); setFinding(true) }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const count = (href: string) => pulse?.counts[href] ?? 0

  return (
    <div className="adm" data-shop={BRAND.key}>
      <a href="#admin-page" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:font-semibold">Skip to the page</a>

      <aside className="adm-side">
        <Link href="/admin" className="adm-brand">
          <span className="adm-mark" aria-hidden="true">{BRAND.mark}</span>
          <span><b>{BRAND.name}</b><small>Admin</small></span>
        </Link>
        <nav aria-label="Admin" className="adm-nav">
          {GROUPS.map((g) => (
            <div key={g.label}>
              <p id={`nav-${g.label.replace(/\W+/g, '-').toLowerCase()}`}>{g.label}</p>
              <ul aria-labelledby={`nav-${g.label.replace(/\W+/g, '-').toLowerCase()}`}>
                {g.items.map((i) => (
                  <li key={i.href}>
                    <Link href={i.href} aria-current={page?.href === i.href ? 'page' : undefined}>
                      <Icon name={i.icon} size={18} />
                      {i.label}
                      {count(i.href) > 0 && <span className="adm-count" data-tone={i.urgent ? 'warn' : undefined}>{count(i.href)}<span className="sr-only"> waiting</span></span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="adm-foot">
          <span className="adm-avatar" aria-hidden="true">{(email[0] ?? 'A').toUpperCase()}</span>
          <span><b>Signed in</b><small title={email}>{email}</small></span>
          <form action={signOut}>
            <button type="submit" className="adm-ico" aria-label="Sign out" title="Sign out"><Icon name="signout" size={18} /></button>
          </form>
        </div>
      </aside>

      <div className="adm-col">
        <header className="adm-topbar">
          <div className="adm-where">
            <span className="adm-mark" aria-hidden="true">{BRAND.mark}</span>
            <span>{page?.label ?? 'Admin'}</span>
          </div>
          <button type="button" className="adm-search" onClick={() => setFinding(true)}>
            <Icon name="search" size={17} /> Find an order, product or page <kbd>Ctrl K</kbd>
          </button>
          <button type="button" className="adm-ico adm-only-phone" aria-label="Find an order, product or page" onClick={() => setFinding(true)}><Icon name="search" size={21} /></button>
          <Link href="/admin/workstation" className="adm-ico" aria-label={pulse?.todo ? `${pulse.todo} jobs waiting` : 'Workstation'} title="What needs doing">
            <Icon name="bell" size={20} />
            {!!pulse?.todo && <i aria-hidden="true">{pulse.todo > 99 ? '99+' : pulse.todo}</i>}
          </Link>
          <a href={BRAND.shopHref} target="_blank" rel="noopener" className="adm-ico adm-only-desk" aria-label="Open the shop in a new tab" title="Open the shop"><Icon name="shop" size={20} /></a>
          <Link href="/admin/orders/new" className="adm-btn adm-only-desk" data-kind="primary"><Icon name="plus" size={17} /> New order</Link>
        </header>
        <main id="admin-page" tabIndex={-1} className="adm-main"><PageSlot>{children}</PageSlot></main>
      </div>

      <nav aria-label="Admin tabs" className="adm-tabs">
        {TABS.map((t) => (
          <Link key={t.href} href={t.href} aria-current={tab === t.href ? 'page' : undefined}>
            <Icon name={t.icon} size={22} />
            {t.label}
            {count(t.href) > 0 && <i aria-hidden="true">{count(t.href) > 99 ? '99+' : count(t.href)}</i>}
          </Link>
        ))}
      </nav>

      <div className="adm-toasts" aria-live="polite">
        {arrived && (
          <div className="adm-toast">
            <span>New order from {arrived.name}. <Link href={`/admin/orders/${arrived.id}`} onClick={() => setArrived(null)}>Open {arrived.code}</Link></span>
            <button type="button" aria-label="Dismiss" onClick={() => setArrived(null)}><Icon name="close" size={16} /></button>
          </div>
        )}
      </div>
      <CommandPalette open={finding} onClose={() => setFinding(false)} />
      <ConfirmHost />
    </div>
  )
}
