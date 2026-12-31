// src/components/Category/SizeTable.tsx
//
// Run 28: every sofa of one shape and its size, side by side, under the
// products. Real links with the sofa's own name, so it also gives each product
// page one more way in. Reads the catalogue; states no size that is not in it.

import Link from 'next/link'
import { createClient } from '@/utils/supabase/server'
import { canonicalProductPath } from '@/utils/productUrl'
import { buildSizeRows, SIZE_COLUMNS, type SizeShape } from '@/utils/sizeTable'

const pounds = (n: number) => `£${Math.round(n).toLocaleString('en-GB')}`

export default async function SizeTable({ shape, categoryId }: { shape: SizeShape; categoryId: string }) {
  const supabase = await createClient()
  const { data } = await supabase
    .from('products')
    .select(`
      title, slug, base_price, specifications,
      categories!products_category_id_fkey ( slug ),
      product_categories!inner ( category_id, categories ( slug ) )
    `)
    .eq('is_active', true)
    .eq('product_categories.category_id', categoryId)
    .order('title')

  const rows = buildSizeRows(shape, (data ?? []).map(p => {
    const specs = (p.specifications ?? {}) as Record<string, unknown>
    const dimensions = specs.Dimensions ?? specs.dimensions
    const price = Number(p.base_price)
    return {
      title: p.title,
      href: canonicalProductPath(p),
      price: Number.isFinite(price) && price > 0 ? price : null,
      dimensions: typeof dimensions === 'string' ? dimensions : null,
    }
  }))
  if (rows.length < 3) return null

  const { heading, lead, sizes } = SIZE_COLUMNS[shape]
  const th = 'whitespace-nowrap px-3 py-3 text-left text-caption font-semibold text-ink-700 sm:px-4'
  const num = 'whitespace-nowrap px-3 py-3 font-data text-body-sm tabular-nums text-ink-900 sm:px-4'

  return (
    <section aria-labelledby="sizes-compared" className="mt-16 lg:mt-20">
      <h2 id="sizes-compared" className="m-0 font-display text-h3 font-semibold text-ink-900">{heading}</h2>
      <p className="m-0 mt-2 max-w-[62ch] text-body-sm text-ink-600">
        {lead} Need it longer or shorter? Fabric sofas can be{' '}
        <Link href="/build" className="font-semibold text-ember-700 underline underline-offset-2">made to your own size</Link>, and the{' '}
        <Link href="/size-guide" className="font-semibold text-ember-700 underline underline-offset-2">size guide</Link> checks your doorway.
      </p>
      <div className="mt-5 overflow-x-auto rounded-md border border-calico-300 bg-white" role="region" aria-labelledby="sizes-compared" tabIndex={0}>
        <table className="w-full border-collapse">
          <thead className="bg-calico-100">
            <tr>
              <th scope="col" className={th}>Sofa</th>
              {sizes.map(s => <th key={s} scope="col" className={th}>{s}</th>)}
              <th scope="col" className={th}>From</th>
              <th scope="col" className={th}>Height</th>
              <th scope="col" className={th}>Depth</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.href} className="border-t border-calico-200">
                <th scope="row" className="min-w-[10.5rem] px-3 py-1 text-left text-body-sm font-semibold sm:px-4">
                  <Link href={row.href} className="flex min-h-11 items-center text-ink-900 underline decoration-calico-300 underline-offset-4 hover:decoration-ember-500">{row.title}</Link>
                </th>
                {row.sizes.map((s, i) => <td key={i} className={num}>{s}</td>)}
                <td className={num}>{row.price ? pounds(row.price) : '–'}</td>
                <td className={num}>{row.height ?? '–'}</td>
                <td className={num}>{row.depth ?? '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
