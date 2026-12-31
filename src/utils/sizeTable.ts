// src/utils/sizeTable.ts
//
// Run 28: the "sizes compared" table on the shape pages (U-shaped, corner and
// 3+2). Search Console, December 2026: people search for these shapes with
// sizes in mind ("corner sofa size in cm", "sofa dimensions in cm") and the
// shape pages never listed one, although every sofa has its size recorded.
//
// It reads the same free-text "Dimensions" the product page prints. Nothing is
// worked out or guessed: a sofa whose size cannot be read is left out.

export interface SizeSource {
  title: string
  href: string
  price: number | null
  dimensions: string | null | undefined
}

export interface SizeRow {
  title: string
  href: string
  price: number | null
  /** Floor size, in centimetres: "240 × 240", or one length per sofa in a set. */
  sizes: string[]
  height: number | null
  depth: number | null
}

export type SizeShape = 'u-shaped-sofa' | 'corner-sofa' | '3-2-seater'

/** The column headings each shape needs. */
export const SIZE_COLUMNS: Record<SizeShape, { heading: string; lead: string; sizes: string[] }> = {
  'u-shaped-sofa': {
    heading: 'U-shaped sofa sizes compared',
    lead: 'Side, back and side of each U-shape as we normally build it, in centimetres.',
    sizes: ['Side × back × side'],
  },
  'corner-sofa': {
    heading: 'Corner sofa sizes in cm',
    lead: 'Both walls of each corner sofa as we normally build it, in centimetres.',
    sizes: ['Wall × wall'],
  },
  '3-2-seater': {
    heading: '3 and 2 seater sofa sizes in cm',
    lead: 'The length of each sofa in the set, in centimetres.',
    sizes: ['3 seater', '2 seater'],
  },
}

export function isSizeShape(slug: string): slug is SizeShape {
  return Object.prototype.hasOwnProperty.call(SIZE_COLUMNS, slug)
}

const N = String.raw`(\d{2,3}(?:\.\d+)?)\s*(?:cm)?`
const labelled = (text: string, label: string): number | null => {
  const m = text.match(new RegExp(String.raw`(?<![A-Za-z])${label}\s*:?\s*${N}`, 'i'))
  return m ? Number(m[1]) : null
}

/** One sofa's recorded size as table cells, or null when it cannot be read. */
export function readSize(shape: SizeShape, raw: string | null | undefined): Pick<SizeRow, 'sizes' | 'height' | 'depth'> | null {
  const text = (raw ?? '').replace(/\s+/g, ' ').trim()
  if (!text) return null
  const height = labelled(text, 'H')
  const depth = labelled(text, 'D')

  if (shape === '3-2-seater') {
    const three = text.match(new RegExp(String.raw`3[\s-]*seater\s*:?\s*(?:L\s*:?\s*)?${N}`, 'i'))
    const two = text.match(new RegExp(String.raw`2[\s-]*seater\s*:?\s*(?:L\s*:?\s*)?${N}`, 'i'))
    return three && two ? { sizes: [three[1], two[1]], height, depth } : null
  }

  const run = text.match(new RegExp(String.raw`${N}\s*[x×]\s*${N}(?:\s*[x×]\s*${N})?`, 'i'))
  if (!run) return null
  const sides = [run[1], run[2], run[3]].filter(Boolean)
  // A U-shape needs its three runs and a corner its two; anything else in the
  // category (an L-shape under U-shapes, say) would be misread, so it is left out.
  if (sides.length !== (shape === 'u-shaped-sofa' ? 3 : 2)) return null
  return { sizes: [sides.join(' × ')], height, depth }
}

/** Every sofa with a readable size, cheapest first, then by name. */
export function buildSizeRows(shape: SizeShape, items: readonly SizeSource[]): SizeRow[] {
  return items
    .flatMap(item => {
      const size = readSize(shape, item.dimensions)
      return size ? [{ title: item.title, href: item.href, price: item.price, ...size }] : []
    })
    .sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity) || a.title.localeCompare(b.title))
}
