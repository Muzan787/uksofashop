// src/constants/productSeo.ts
//
// Run 28. Search titles for the few sofas whose own name is not what people
// type. Search Console, 1-29 December 2026: "corner sofa and cuddle chair",
// "corner cuddle chair", "high back corner sofa", "verona corner sofa" and
// "bishop u shape sofa" already show these pages on the first page of Google,
// and hardly anyone presses them, because the title said "2c2" instead.
//
// The search title and description written in Admin -> Catalogue always win.
// These only fill the gap while those boxes are empty. Every fact here is in
// the product's own description: sizes, what the set includes, the back style.

export const PRODUCT_SEO: Record<string, { title: string; description: string }> = {
  'verona-scattered-back-family-set': {
    title: 'Verona Corner Sofa, Cuddle Chair & Footstool',
    description: 'One order for the whole living room: the Verona 5 seater corner sofa (240 x 240 cm), a round swivel cuddle chair and a matching footstool. Pay on delivery.',
  },
  'verona-high-back-5-seater-corner-2c2': {
    title: 'Verona High Back Corner Sofa, 5 Seater',
    description: 'A 5 seater corner sofa with tall backs for head and neck support. 240 x 240 cm, 90 cm high, in woven fabric. Free delivery to most of the UK, pay on arrival.',
  },
  'verona-scattered-back-5-seater-corner-2c2': {
    title: 'Verona Corner Sofa, 5 Seater Scattered Back',
    description: 'The Verona 5 seater corner sofa with loose scatter cushions, 240 x 240 cm, in durable woven fabric. Free delivery to most of the UK, and you pay on arrival.',
  },
  'bishop-u-shaped-scattered-back-sofa': {
    title: 'Bishop U-Shape Sofa with Scatter Back',
    description: 'The Bishop U-shape sofa seats a large family: 190 x 320 x 190 cm, or made to your own size, in the colour you choose from the fabric library. Pay on delivery.',
  },
  'lily-high-back-5-seater-corner-2c2': {
    title: 'Lily Velvet Corner Sofa, 5 Seater High Back',
    description: 'The Lily corner sofa in plush velvet, with tall backs, rounded arms and channel stitching. 240 x 240 cm, seats five. Free delivery to most of the UK.',
  },
}
