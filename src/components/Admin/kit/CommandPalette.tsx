'use client'
// One search for the whole admin: type a page or job ("deposit", "reviews"), an
// order code, a customer's name, phone or postcode, or a product. Pages match
// at once; orders and products come from /admin/find, which runs the same
// admin-only searches the lists use.
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ALL_PAGES } from './brand'
import { Icon, type IconName } from './icons'

interface Hit { href: string; title: string; note: string; icon: IconName }
interface Found { orders: Hit[]; products: Hit[] }

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null)
  const [q, setQ] = useState('')
  const [found, setFound] = useState<Found & { q: string } | null>(null)
  const [failed, setFailed] = useState(false)
  const [at, setAt] = useState(0)

  useEffect(() => {
    const d = box.current
    if (open && !d?.open) d?.showModal()
    if (!open && d?.open) d.close()
  }, [open])

  const term = q.trim()
  useEffect(() => {
    if (term.length < 2) return
    const stop = new AbortController()
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/admin/find?q=${encodeURIComponent(term)}`, { signal: stop.signal, cache: 'no-store' })
        if (!res.ok) throw new Error(String(res.status))
        setFound({ ...((await res.json()) as Found), q: term })
        setFailed(false)
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setFailed(true)
      }
    }, 180)
    return () => { clearTimeout(t); stop.abort() }
  }, [term])

  const groups = useMemo(() => {
    const words = term.toLowerCase().split(/\s+/).filter(Boolean)
    const pages = ALL_PAGES.filter((p) => words.every((w) => `${p.label} ${p.note} ${p.words ?? ''}`.toLowerCase().includes(w)))
    const fresh = term.length >= 2 && found ? found : null
    return [
      { name: 'Orders', items: fresh?.orders ?? [] },
      { name: 'Products', items: fresh?.products ?? [] },
      { name: 'Pages and jobs', items: pages.slice(0, words.length ? 8 : 12).map((p) => ({ href: p.href, title: p.label, note: p.note, icon: p.icon })) },
    ].filter((g) => g.items.length > 0)
  }, [term, found])
  const flat = groups.flatMap((g) => g.items)
  const active = Math.min(at, Math.max(0, flat.length - 1))

  const close = () => { onClose(); setQ(''); setFound(null); setAt(0) }

  return (
    <dialog ref={box} className="adm-dialog adm-palette" aria-label="Find an order, product or page" onClose={close} onClick={(e) => { if (e.target === box.current) close() }}>
      <div>
        <Icon name="search" size={19} />
        <input
          type="search" value={q} autoFocus role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant={flat.length ? `palette-${active}` : undefined}
          aria-label="Find an order, product or page" placeholder="Order code, name, phone, postcode, product or page" autoComplete="off" spellCheck={false}
          onChange={(e) => { setQ(e.target.value); setAt(0) }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setAt(Math.min(active + 1, flat.length - 1)) }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(active - 1, 0)) }
            else if (e.key === 'Enter' && flat[active]) { e.preventDefault(); document.getElementById(`palette-${active}`)?.click() }
          }}
        />
        <button type="button" className="adm-ico" aria-label="Close" onClick={close}><Icon name="close" size={18} /></button>
      </div>
      <div role="listbox" id="palette-list" aria-label="Results">
        {groups.map((g) => (
          <div key={g.name} role="group" aria-label={g.name}>
            <p>{g.name}</p>
            {g.items.map((h) => {
              const i = flat.indexOf(h)
              return (
                <Link key={h.href + h.title} href={h.href} id={`palette-${i}`} role="option" tabIndex={-1} aria-selected={i === active} onPointerMove={() => i !== active && setAt(i)} onClick={close}>
                  <Icon name={h.icon} size={18} />
                  <span><b>{h.title}</b><small>{h.note}</small></span>
                </Link>
              )
            })}
          </div>
        ))}
        {flat.length === 0 && <p role="status">{failed ? 'The order search didn’t answer. Try again in a moment.' : term.length < 2 ? 'Keep typing.' : found?.q === term ? `Nothing matches “${term}”.` : 'Looking…'}</p>}
      </div>
    </dialog>
  )
}
