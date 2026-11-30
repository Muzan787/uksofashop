'use client'
// src/components/Offer/RangeOfferPrice.tsx
//
// Run 11: the price line on a range card (the dark collage cards). Without an
// open offer it prints the listed range exactly as before. With one, it prints
// the range the visitor pays, the listed range struck, and "−£50 each" when the
// saving is the same on every piece (the Made-To-Order flat £50).

import { useContext } from 'react'
import { useOffer } from './OfferProvider'
import { useShopSettings } from '@/components/ShopSettingsProvider'
import { offerAmountFor } from '@/utils/offers/amount'
import { EligibilityContext } from './CardOffer'
import { useSeasonPhase } from '@/components/Season/useSeasonPhase'
import { seasonOfferName } from '@/utils/seasonal'

const money = (n: number) => `£${Math.round(n).toLocaleString('en-GB')}`

export default function RangeOfferPrice({ pieces, fallback }: { pieces?: { id: string; price: number }[]; fallback: string }) {
  const map = useContext(EligibilityContext)
  const { active } = useOffer()
  const { tierAmounts, offerMinPrice } = useShopSettings()
  const name = seasonOfferName(useSeasonPhase()) ?? 'Online offer'
  const plain = <p className="m-0 mt-1.5 font-data text-data tabular-nums text-ember-300">{fallback}</p>
  if (!active || !pieces?.length) return plain

  const rows = pieces.map(p => {
    const off = offerAmountFor(map[p.id] ?? null, p.price, tierAmounts, offerMinPrice)
    return { price: p.price, off: off > 0 && off < p.price ? off : 0 }
  })
  if (!rows.some(r => r.off > 0)) return plain

  const pays = rows.map(r => r.price - r.off)
  const lo = Math.min(...pays), hi = Math.max(...pays)
  const listLo = Math.min(...rows.map(r => r.price)), listHi = Math.max(...rows.map(r => r.price))
  const same = rows.every(r => r.off === rows[0].off)
  return (
    <div className="mt-1.5">
      <p className="m-0 flex flex-wrap items-baseline gap-x-2 font-data tabular-nums">
        <span className="text-data font-semibold text-ember-300">{lo === hi ? money(lo) : `${money(lo)} – ${money(hi)}`}</span>
        <s className="text-caption text-calico-300">
          <span className="sr-only">Listed </span>{listLo === listHi ? money(listLo) : `${money(listLo)} – ${money(listHi)}`}
        </s>
      </p>
      <p className="m-0 mt-0.5 text-caption font-semibold text-sage-300">
        {name} −{money(rows.find(r => r.off > 0)!.off)}{same ? ' each' : ' on eligible pieces'}
      </p>
    </div>
  )
}
