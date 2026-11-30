'use client';
import RollingPrice from './RollingPrice';
// src/components/Checkout/CheckoutBar.tsx
//
// Run 11: the pinned bar on the phone basket and checkout (owner rule: "no
// need to scroll to find the button").
//
//   [ total, with the list price struck when an offer is taken off ] [ WhatsApp ] [ Checkout / Place order ]
//
// Full width, always on screen, including over the footer. It sits on top of
// the cookie banner rather than under it (--consent-h, published by
// CookieConsent), so the main action is never covered. Tapping the total opens
// the order summary over the page, as the old total bar did. Laptops keep the
// buttons in the page instead (lg:hidden), where WhatsApp also stays.

import { useEffect, useState } from 'react';
import { ChevronUp } from 'lucide-react';

interface Props {
  total: number;
  /** What the same basket costs at list price; struck through when higher than total. */
  listTotal?: number;
  itemCount: number;
  quoteRequired?: boolean;
  /** The round WhatsApp button (OrderOnWhatsApp variant="disc"). */
  whatsapp: React.ReactNode;
  /** The main action: Checkout on the basket, Place order on the form. */
  action: React.ReactNode;
  /** The order summary, shown in the drawer. */
  children: React.ReactNode;
}

const money = (n: number) =>
  `£${n.toLocaleString('en-GB', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;

export default function CheckoutBar({ total, listTotal, itemCount, quoteRequired = false, whatsapp, action, children }: Props) {
  const [open, setOpen] = useState(false);
  const saving = listTotal !== undefined && listTotal - total >= 1 ? listTotal - total : 0;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="lg:hidden">
      {open && (
        <button
          type="button"
          aria-label="Close order summary"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-sticky-bar animate-[fadeIn_var(--dur-base)_var(--ease-out-expo)] bg-ink-900/40"
        />
      )}

      <div
        // Tells the floating WhatsApp button to stand down (WhatsAppFab and
        // the html:has([data-bar-whatsapp]) rule in globals.css).
        data-bottom-bar=""
        data-buy-bar="checkout"
        className="checkout-bar fixed inset-x-0 z-sticky-bar border-t border-calico-300 bg-calico-50 shadow-e2"
      >
        <div
          id="checkout-bar-summary"
          className={`grid transition-[grid-template-rows] duration-base ease-out-expo ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
        >
          <div className={`overflow-hidden ${open ? 'visible' : 'invisible'}`}>
            <div data-lenis-prevent className="max-h-[60vh] overflow-y-auto p-4">{children}</div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 px-3 py-2.5">
          <button
            type="button"
            onClick={() => setOpen(o => !o)}
            aria-expanded={open}
            aria-controls="checkout-bar-summary"
            className="flex min-h-12 min-w-0 flex-1 flex-col items-start justify-center rounded-sm text-left"
          >
            <span className="flex max-w-full items-baseline gap-1.5">
              <span className="font-data text-body font-bold tabular-nums text-ink-900">
                {/* Run 12: the offer rolls the total down once (RollingPrice). */}
                <RollingPrice value={total} from={listTotal} format={money} />{quoteRequired ? '+' : ''}
              </span>
              {saving > 0 && (
                <s className="font-data text-caption tabular-nums text-ink-500" aria-label={`list price ${money(listTotal!)}`}>
                  {money(listTotal!)}
                </s>
              )}
            </span>
            <span className="flex max-w-full items-center gap-1 truncate text-caption text-ember-700">
              {saving > 0
                ? <span className="truncate font-semibold text-sage-700">You save {money(saving)}</span>
                : <span className="truncate text-ink-500">{itemCount} {itemCount === 1 ? 'item' : 'items'} · pay on delivery</span>}
              <ChevronUp aria-hidden="true" className={`h-3.5 w-3.5 shrink-0 transition-transform duration-base ease-out-expo ${open ? '' : 'rotate-180'}`} />
              <span className="sr-only">{open ? 'Hide order summary' : 'Show order summary'}</span>
            </span>
          </button>

          {whatsapp}

          <div className="shrink-0">{action}</div>
        </div>
      </div>

      {/* Keeps the end of the page clear of the fixed bar. */}
      <div aria-hidden="true" className="h-[72px]" />
    </div>
  );
}

/** The ember pill used as the bar's main action. */
export const BAR_ACTION =
  'hover-btn btn-ember sheen metal metal-thin shadow-ember flex h-12 items-center justify-center gap-2 rounded-pill bg-ember-500 px-5 font-data text-caption font-bold uppercase tracking-[0.08em] text-ink-900 disabled:cursor-wait disabled:bg-ink-500 disabled:text-calico-50';
