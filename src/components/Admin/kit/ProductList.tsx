// The product list, the same in both shops: find by name, SKU, type or state,
// sort, 30 to a page, and hide or show a product without opening it. Each shop
// loads its own catalogue and maps it to ProductItem.
import type { ReactNode } from 'react'
import Link from 'next/link'
import { Icon } from './icons'
import { Chips, EmptyState, Pager, Pill, type Tone } from './ui'

export interface ProductItem {
  id: string
  href: string
  title: string
  /** A small picture, or null when the product has none. */
  photo: ReactNode | null
  /** Type, size and options in one line. */
  meta: string
  price: string
  was?: string | null
  colours: { name: string; hex: string | null }[]
  hidden: boolean
  flags: { text: string; tone: Tone }[]
  /** Heading it sits under when sorted by range. */
  group: string
  /** The hide or show button. */
  toggle: ReactNode
}

export const PRODUCTS_PER_PAGE = 30

export function ProductList({ base, q, show, shows, type, typeLabel = 'Type', types, sort, defaultSort, items, page }: {
  base: string
  q: string
  show: string
  /** The states to filter by, each with its count over the whole catalogue. The first is "All". */
  shows: { key: string; label: string; count: number }[]
  type: string
  typeLabel?: string
  types: { value: string; label: string }[]
  sort: string
  defaultSort: string
  /** Every product that matches, already sorted. */
  items: ProductItem[]
  page: number
}) {
  const all = shows[0]!.key
  const href = (change: { show?: string; page?: number }) => {
    const p = new URLSearchParams()
    const s = change.show ?? show
    if (q) p.set('q', q)
    if (type) p.set('type', type)
    if (s !== all) p.set('show', s)
    if (sort !== defaultSort) p.set('sort', sort)
    if (change.page && change.page > 1) p.set('page', String(change.page))
    const query = p.toString()
    return query ? `${base}?${query}` : base
  }
  const last = Math.max(1, Math.ceil(items.length / PRODUCTS_PER_PAGE))
  const at = Math.min(Math.max(1, page), last)
  const shown = items.slice((at - 1) * PRODUCTS_PER_PAGE, at * PRODUCTS_PER_PAGE)
  const groups: { name: string | null; items: ProductItem[] }[] = []
  for (const item of shown) {
    const name = sort === 'range' ? item.group : null
    const open = groups.at(-1)
    if (open && open.name === name) open.items.push(item)
    else groups.push({ name, items: [item] })
  }
  const filtered = Boolean(q || type || show !== all)

  return (
    <>
      <div className="flex min-w-0 flex-col gap-3">
        <form action={base} method="get" role="search" className="adm-product-find">
          {show !== all && <input type="hidden" name="show" value={show} />}
          <label className="adm-field grow"><span>Search</span><input name="q" type="search" defaultValue={q} maxLength={80} autoComplete="off" placeholder="Name, range, colour or SKU" className="adm-input" /></label>
          <label className="adm-field"><span>{typeLabel}</span>
            <select name="type" defaultValue={type} className="adm-input"><option value="">All</option>{types.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select>
          </label>
          <label className="adm-field"><span>Sort</span>
            <select name="sort" defaultValue={sort} className="adm-input"><option value="range">By range</option><option value="new">Newest first</option><option value="title">A to Z</option></select>
          </label>
          <button type="submit" className="adm-btn">Find</button>
        </form>
        <Chips label="Show" items={shows.map((s) => ({ href: href({ show: s.key }), text: s.label, count: s.count, on: show === s.key }))} />
      </div>
      {filtered && <p className="m-0 text-sm text-zinc-600">{items.length} {items.length === 1 ? 'product' : 'products'} found.{' '}<Link href={base} className="font-semibold text-zinc-900 underline">Clear</Link></p>}
      {items.length === 0 ? (
        <EmptyState title={filtered ? 'No products match' : 'No products yet'} body={filtered ? 'Try another word, type or filter.' : 'Add the first product to start selling.'} />
      ) : (
        <div className="adm-panel overflow-hidden">
          {groups.map((g, i) => (
            <section key={`${g.name ?? 'all'}-${i}`} aria-label={g.name ?? 'Products'}>
              {g.name && <h2 className="adm-product-group">{g.name}</h2>}
              <ul className="adm-rows">
                {g.items.map((p) => (
                  <li key={p.id} className="adm-product" data-hidden={p.hidden ? '' : undefined}>
                    <span className="pic">{p.photo ?? <Icon name="products" size={22} />}</span>
                    <span className="main">
                      <Link href={p.href}>{p.title}</Link>
                      <small>{p.meta}</small>
                      {p.flags.length > 0 && <span className="flags">{p.flags.map((f) => <Pill key={f.text} tone={f.tone}>{f.text}</Pill>)}</span>}
                    </span>
                    <span className="cols">
                      {p.colours.length > 0 && <span className="sr-only">Colours: {p.colours.map((c) => c.name).join(', ')}</span>}
                      {p.colours.slice(0, 7).map((c, n) => <i key={`${c.name}-${n}`} aria-hidden="true" title={c.name} style={{ background: c.hex ?? '#d9dee3' }} />)}
                      {p.colours.length > 7 && <small aria-hidden="true">+{p.colours.length - 7}</small>}
                    </span>
                    <span className="price"><b>{p.price}</b>{p.was && <small><s>{p.was}</s></small>}</span>
                    <span className="act">{p.toggle}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      <Pager page={at} last={last} href={(n) => href({ page: n })} />
    </>
  )
}
