import type { Metadata } from 'next'
// src/app/admin/inventory/page.tsx
//
// The product list (admin upgrade K1): each product's photo, type, size,
// colour swatches and flags (hidden, featured, made to order, no photo, no
// size); search by name, range, colour or SKU; filters by type and by
// shown, hidden or needs attention; totals; and Add a product. A card opens
// the editor; the eye hides or shows it straight away.
import Link from 'next/link'
import { createClient } from '@/utils/supabase/server'
import { activateProduct, deleteProduct } from '@/app/actions/inventory'
import ConfirmSubmit from '@/components/Admin/ConfirmSubmit'
import { percentOff, pounds } from '@/utils/pricing'
import { matchesSearch, needsAttention, productFlags, productSize, type ListProduct, type ProductFlag } from '@/utils/catalogue'
import { Metric, Metrics, Note, PageHeader } from '@/components/Admin/kit/ui'
import { ProductList, type ProductItem } from '@/components/Admin/kit/ProductList'
import { Icon } from '@/components/Admin/kit/icons'

export const metadata: Metadata = { title: 'Products' }
export const dynamic = 'force-dynamic'

const SHOW = [
  { key: 'all', label: 'All' },
  { key: 'shown', label: 'In the shop' },
  { key: 'hidden', label: 'Hidden' },
  { key: 'attention', label: 'Needs attention' },
] as const

const FLAG: Record<ProductFlag, ProductItem['flags'][number]> = {
  hidden: { text: 'Hidden', tone: 'quiet' },
  featured: { text: 'Featured', tone: 'info' },
  'made-to-order': { text: 'Made to order', tone: 'quiet' },
  'no-photo': { text: 'No photo', tone: 'action' },
  'no-size': { text: 'No size', tone: 'action' },
}
const SORT = ['range', 'new', 'title']

type Row = ListProduct & {
  id: string
  base_price: number
  was_price: number | null
  category_id: string | null
  product_categories: { category_id: string }[]
  variant_groups: { name: string } | null
}

type SearchParams = Promise<{ q?: string; type?: string; show?: string; sort?: string; page?: string; deleted?: string }>

export default async function InventoryPage(props: { searchParams: SearchParams }) {
  const sp = await props.searchParams
  const q = (sp.q ?? '').trim().slice(0, 80)
  const show = SHOW.some(s => s.key === sp.show) ? sp.show! : 'all'
  // This list has always opened on the newest products.
  const sort = SORT.includes(sp.sort ?? '') ? sp.sort! : 'new'
  const supabase = await createClient()

  const [{ data, error }, { data: categories }] = await Promise.all([
    supabase
      .from('products')
      .select('id, title, base_price, was_price, is_active, is_featured, custom_made, size_label, gallery_images, specifications, category_id, variant_groups(name), product_categories(category_id), product_variants(sku, color, color_hex, image_url, is_active, priority)')
      .order('created_at', { ascending: false }),
    supabase.from('categories').select('id, name').order('sort').order('name'),
  ])

  if (error) throw new Error(`Products: ${error.message}`)

  const all = ((data ?? []) as unknown as Omit<Row, 'variant_group'>[]).map(p => ({
    ...p,
    variant_group: p.variant_groups?.name ?? null,
    product_variants: [...(p.product_variants ?? [])].sort((a, b) =>
      ((a as { priority?: number | null }).priority ?? 99) - ((b as { priority?: number | null }).priority ?? 99)),
  })) as Row[]
  const type = (categories ?? []).some(c => c.id === sp.type) ? sp.type! : ''
  const categoryName = new Map((categories ?? []).map(c => [c.id, c.name]))

  const totals = {
    all: all.length,
    shown: all.filter(p => p.is_active).length,
    hidden: all.filter(p => !p.is_active).length,
    attention: all.filter(needsAttention).length,
  }

  const products = all.filter(p =>
    matchesSearch(p, q)
    && (!type || p.category_id === type || p.product_categories.some(c => c.category_id === type))
    && (show === 'all'
      || (show === 'shown' && p.is_active)
      || (show === 'hidden' && !p.is_active)
      || (show === 'attention' && needsAttention(p))))

  const rangeOf = (p: Row) => p.variant_group ?? 'Not in a range'
  // Loaded newest first; the other two orders are worked out here.
  if (sort === 'title') products.sort((a, b) => a.title.localeCompare(b.title, 'en-GB', { numeric: true }))
  if (sort === 'range') products.sort((a, b) => Number(!a.variant_group) - Number(!b.variant_group) || rangeOf(a).localeCompare(rangeOf(b), 'en-GB') || a.title.localeCompare(b.title, 'en-GB', { numeric: true }))

  const toItem = (p: Row): ProductItem => {
    const shownVariants = p.product_variants.filter(v => v.is_active !== false)
    const photo = shownVariants.find(v => v.image_url)?.image_url ?? p.gallery_images?.[0] ?? null
    const off = p.was_price ? percentOff(p.base_price, p.was_price) : 0
    return {
      id: p.id,
      href: `/admin/inventory/${p.id}/edit`,
      title: p.title,
      // eslint-disable-next-line @next/next/no-img-element -- Admin thumbnail: behind auth, never indexed.
      photo: photo ? <img src={photo} alt="" width={60} height={60} loading="lazy" /> : null,
      meta: [p.category_id ? categoryName.get(p.category_id) : null, p.size_label ?? productSize(p)].filter(Boolean).join(' · ') || 'No type or size',
      price: pounds(p.base_price),
      was: off >= 1 ? pounds(p.was_price!) : null,
      colours: shownVariants.map(v => ({ name: v.color ?? v.sku, hex: v.color_hex })),
      hidden: !p.is_active,
      flags: productFlags(p).map(f => FLAG[f]),
      group: rangeOf(p),
      toggle: (
        <form action={p.is_active ? deleteProduct : activateProduct}>
          <input type="hidden" name="productId" value={p.id} />
          <ConfirmSubmit question={p.is_active ? `Hide ${p.title}? Customers stop seeing it straight away. Its orders and photos stay, and you can show it again at any time.` : undefined}>
            {p.is_active ? 'Hide' : 'Show'}<span className="sr-only"> {p.title}</span>
          </ConfirmSubmit>
        </form>
      ),
    }
  }

  return (
    <div className="adm-stack">
      <PageHeader
        title="Products"
        intro="Every product, hidden ones included. Changes show in the shop on the next visit."
        actions={<>
          <Link href="/admin/catalogue" className="adm-btn">Categories and fabrics</Link>
          <Link href="/admin/inventory/new" className="adm-btn" data-kind="primary"><Icon name="plus" size={17} /> Add a product</Link>
        </>}
      />
      {sp.deleted && <Note tone="good" role="status">Deleted “{sp.deleted.slice(0, 120)}”.</Note>}
      <Metrics label="The catalogue at a glance" cols={3}>
        <Metric label="In the shop" value={totals.shown} note={totals.hidden ? `${totals.hidden} hidden` : 'Nothing hidden'} />
        <Metric label="Colourways" value={all.reduce((n, p) => n + p.product_variants.length, 0)} note="Each with its own SKU" />
        <Metric label="Need attention" value={totals.attention} note={totals.attention ? 'Missing a photo or size' : 'Nothing missing'} tone={totals.attention ? 'action' : 'good'} href={totals.attention ? '/admin/inventory?show=attention' : undefined} />
      </Metrics>
      <ProductList
        base="/admin/inventory"
        q={q}
        show={show}
        shows={SHOW.map(s => ({ key: s.key, label: s.label, count: totals[s.key] }))}
        type={type}
        types={(categories ?? []).map(c => ({ value: c.id, label: c.name }))}
        sort={sort}
        defaultSort="new"
        items={products.map(toItem)}
        page={Number(sp.page) || 1}
      />
    </div>
  )
}
