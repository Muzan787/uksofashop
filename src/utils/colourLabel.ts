// src/utils/colourLabel.ts
//
// Run 16. One variant in the catalogue (Bishop U-shaped, BU-T) carries an RGB
// triple in its colour field - "145, 122, 107" - where a colour name belongs.
// The storefront printed it as-is on the swatch, the caption, the basket line
// and the WhatsApp message. None of the 70 fabrics in the chooser is a Tokyo
// fabric, so there is no verified fabric name to map it to; the honest fallback
// is the variant's own material ("Tokyo fabric"). Display only: the catalogue
// row is not edited, and every other colour passes through unchanged.

const RGB_TRIPLE = /^\s*(?:rgb\s*\(\s*)?\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)?\s*$/i

/** True when a colour field holds numbers rather than a name. */
export function isRgbColourValue(color: string | null | undefined): boolean {
  return typeof color === 'string' && RGB_TRIPLE.test(color)
}

/** The colour as a customer should read it, for swatches and captions. */
export function colourName(color: string | null | undefined, material?: string | null): string {
  if (!color) return ''
  if (isRgbColourValue(color)) return material?.trim() || 'Fabric'
  return color.trim()
}

/** "Grey Fabric", or "Tokyo fabric" where the colour is an RGB triple. */
export function variantDisplayLabel(color: string | null | undefined, material?: string | null): string {
  if (isRgbColourValue(color)) return material?.trim() || 'Fabric'
  return `${color ?? ''} ${material ?? ''}`.trim()
}
