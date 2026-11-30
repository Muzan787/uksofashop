'use client'
// src/components/Product/ProductQuestions.tsx
//
// Run 12 (owner: compare UKSS with Heartwell and take the good points;
// Heartwell's product page answers the buyer's doubts as questions about that
// sofa). The questions people actually ask before buying a sofa they cannot
// sit on, answered for THIS sofa - and only from facts the site already
// states (constants/promises, the product's own specification). Nothing new
// is promised here. Closed by default (owner rule: no panel opens by itself).

import Link from 'next/link'
import { Accordion } from './Details'
import { CANCELLATION, DELIVERY_CHARGE_NOTE, PROMISES } from '@/constants/promises'

export default function ProductQuestions({ title, dimensions, covering, madeToOrder }: {
  title: string
  /** The specification's dimensions line, as written in Admin. */
  dimensions?: string
  /** "Tan Faux Leather", "Plush velvet", etc. - what this one is covered in. */
  covering?: string
  madeToOrder: boolean
}) {
  const qa: { q: string; a: React.ReactNode }[] = [
    {
      q: `How big is the ${title}?`,
      a: (
        <>
          {dimensions ? <>It measures {dimensions}. </> : null}
          Before you order, measure the narrowest door, hallway and stair turn it has to pass.{' '}
          <Link href="/size-guide" className="hover-link font-semibold text-ember-700">The doorway guide</Link> shows how.
        </>
      ),
    },
    {
      q: 'What is it covered in, and what colours does it come in?',
      a: madeToOrder
        ? <>{covering ? <>As pictured, {covering}. </> : null}It is made to order, so you can also have it in any of 70 fabrics at the same price. Samples are £5, refunded when you order.</>
        : <>{covering ? <>{covering}, </> : null}in the colours shown above the size choice.</>,
    },
    {
      q: 'How long does delivery take, and what does it cost?',
      a: <>{PROMISES.delivery.long} {PROMISES.delivery.timingLong} {DELIVERY_CHARGE_NOTE}{madeToOrder ? ' Made-to-order sofas are built after you order; your date is confirmed when we call you.' : ''}</>,
    },
    {
      q: 'When do I pay?',
      a: <>{PROMISES.payment.long} No card and no deposit online: you pay the driver once the sofa is in your room.</>,
    },
    {
      q: 'Can I return it if I change my mind?',
      a: <>{madeToOrder ? CANCELLATION.ifPersonalised : PROMISES.returns.long}</>,
    },
    {
      q: 'Can you carry it upstairs, put it together or take my old sofa away?',
      a: <>Yes. Delivery to the ground floor is included; upstairs delivery, assembly and old-sofa removal can be added at checkout, priced there before you place the order.</>,
    },
    {
      q: 'Is it guaranteed?',
      a: <>{PROMISES.guarantee.long}</>,
    },
  ]
  return (
    <section aria-labelledby="product-questions" className="mt-8">
      <h2 id="product-questions" className="m-0 mb-3 font-display text-h3 font-semibold text-ink-900">
        Questions about the {title}
      </h2>
      <div className="flex flex-col gap-2">
        {qa.map(({ q, a }) => (
          <Accordion key={q} title={q}>
            <p className="m-0 text-body text-ink-700">{a}</p>
          </Accordion>
        ))}
      </div>
    </section>
  )
}
