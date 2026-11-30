// src/components/Product/HowItWorks.tsx

'use client';

import { useState } from 'react';
import { ChevronDown, MessageCircle, ShoppingBag, Truck } from 'lucide-react';
import { useParams } from 'next/navigation';
import { PROMISES } from '@/constants/promises';
import { isRomaProduct, ROMA_DELIVERY_NOTICE } from '@/constants/romaAvailability';
import type { DeliveryWindow } from '@/utils/delivery';

/**
 * What happens after "Add to cart", in three steps, directly under the price.
 *
 * WHY THREE STEPS AND NOT TWO BOXES. This used to be a delivery box and a
 * payment box. Between them and the cash-on-delivery pill and the trust row,
 * the page said "free delivery" and "cash on delivery" three times each - and
 * never said the two things that decide a made-to-order sofa: that someone
 * confirms the order with you, and that a person rings to go through the
 * fabric before anything is made. Those surfaced only at the checkout, where
 * a surprise costs the sale. Here they are part of the plan the customer
 * reads before they commit, framed as what they are - reassurance.
 *
 * The facts are the site's, not new ones: the WhatsApp confirmation link and
 * the call are what happens to every website order today (see the admin's
 * "Ask Customer to Confirm Order" button and the checkout's made-to-order
 * notice), and step three is PROMISES.delivery and PROMISES.payment word for
 * word, so this block cannot drift from the footer, checkout or delivery page.
 *
 * The delivery dates are worked out on the server - `deliveryWindow()` turns
 * the 2–4 day window for most of the UK into two calendar dates (never a
 * Monday), qualified by the 5–7 days the charged areas take; the postcode
 * check below gives that area's own dates. Roma models carry their own longer
 * notice instead.
 */
export default function HowItWorks({ estimate, madeToOrder }: {
  estimate: DeliveryWindow;
  madeToOrder: boolean;
}) {
  const params = useParams<{ slug?: string }>();
  const isRoma = isRomaProduct((params.slug ?? '').replace(/-/g, ' '));
  const [from, to] = estimate.label.split(' – ');
  // Run 11 (owner): closed until tapped, below the Add button, so the buying
  // choices come first. Every word is still here.
  const [open, setOpen] = useState(false);

  return (
    <section
      aria-labelledby="how-it-works-heading"
      className="rounded-md border border-[var(--pdp-accent-line)] bg-[var(--pdp-accent-tint)] transition-colors duration-settle ease-out-expo"
    >
      <h2 id="how-it-works-heading" className="m-0">
        <button
          type="button"
          onClick={() => setOpen(o => !o)}
          aria-expanded={open}
          aria-controls="how-it-works-steps"
          className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left"
        >
          <span className="text-body-sm font-semibold text-ink-900">How ordering works</span>
          <span className="flex items-center gap-2 text-caption text-ink-500">
            3 steps, nothing to pay now
            <ChevronDown aria-hidden="true" className={`h-4 w-4 transition-transform duration-base ease-out-expo ${open ? 'rotate-180' : ''}`} />
          </span>
        </button>
      </h2>

      <div id="how-it-works-steps" className={`grid transition-[grid-template-rows] duration-base ease-out-expo ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
      <div className={`overflow-hidden ${open ? 'visible' : 'invisible'}`}>
      <ol className="m-0 flex list-none flex-col gap-3.5 px-4 pb-4 p-0">
        <Step n={1} Icon={ShoppingBag} title="Order online — nothing to pay now">
          Takes about two minutes.
        </Step>

        <Step n={2} Icon={MessageCircle} title="We confirm it with you">
          {madeToOrder
            ? 'A WhatsApp message to confirm your order, and a call to go through your colour or fabric before anything is made.'
            : 'A WhatsApp message to confirm your order, and a call to agree your delivery day.'}
        </Step>

        <Step n={3} Icon={Truck} title="Free delivery to most of the UK — pay when it arrives">
          {isRoma ? (
            <span className="block text-ink-900">{ROMA_DELIVERY_NOTICE}</span>
          ) : (
            <span className="block font-semibold text-ink-900">
              Most of the UK: arrives{' '}
              <time dateTime={estimate.fromISO} className="font-data tabular-nums">{from}</time>
              {' – '}
              <time dateTime={estimate.toISO} className="font-data tabular-nums">{to}</time>
            </span>
          )}
          <span className="mt-1 block">{PROMISES.delivery.long} {PROMISES.payment.long}</span>
          {!isRoma && (
            <span className="mt-1 block text-caption">{PROMISES.delivery.timingException} {PROMISES.delivery.deliveryDays}</span>
          )}
          {/* The exception to "free", said where the promise is made. The
              exact figure for a postcode is in the check further down. */}
          <span className="mt-1 block text-caption">
            Devon, Cornwall and the north of Scotland pay £40–£100 - check your postcode below.
          </span>
        </Step>
      </ol>
      </div>
      </div>
    </section>
  );
}

/**
 * Run 11: the delivery promise in one line, right under the Add button, where
 * the decision is made (Loaf / Castlery pattern). The dates are the same
 * server-worked window as the steps above.
 */
export function DeliveryLine({ estimate }: { estimate: DeliveryWindow }) {
  const params = useParams<{ slug?: string }>();
  const isRoma = isRomaProduct((params.slug ?? '').replace(/-/g, ' '));
  const [from, to] = estimate.label.split(' – ');
  return (
    <p className="m-0 flex items-start gap-2 text-body-sm leading-snug text-ink-700">
      <Truck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--pdp-accent-text)]" />
      {isRoma ? (
        <span>{ROMA_DELIVERY_NOTICE}</span>
      ) : (
        <span>
          <strong className="font-semibold text-ink-900">
            Arrives <time dateTime={estimate.fromISO} className="font-data tabular-nums">{from}</time> – <time dateTime={estimate.toISO} className="font-data tabular-nums">{to}</time>
          </strong>{' '}
          to most of the UK. Free delivery, pay when it arrives.
        </span>
      )}
    </p>
  );
}

function Step({ n, Icon, title, children }: {
  n: number;
  Icon: typeof Truck;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex gap-3">
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-calico-50">
        <Icon aria-hidden="true" className="h-4 w-4 text-[var(--pdp-accent-text)]" />
        <span
          aria-hidden="true"
          className="absolute -right-1.5 -top-1.5 grid h-4 w-4 place-items-center rounded-pill bg-ink-900 font-data text-[10px] font-bold leading-none text-calico-50"
        >
          {n}
        </span>
      </span>
      <div className="min-w-0">
        <p className="m-0 text-body-sm font-semibold leading-snug text-ink-900">{title}</p>
        <p className="m-0 mt-1 text-body-sm leading-relaxed text-ink-500">{children}</p>
      </div>
    </li>
  );
}
