'use client';
// src/components/Checkout/CartDeliveryCheck.tsx
//
// Run 23: the delivery question, answered on the basket before any personal
// details are asked for. Uses the same server check as the delivery form
// (checkDeliveryPostcode), and the same postcode: what is typed here is
// already filled in on the next step, where the address lookup carries on
// from it. Optional - leaving it blank simply moves on, as before.

import { Check, Loader2, MapPin, RotateCcw, Truck } from 'lucide-react';
import type { DeliveryCheckResult } from '@/app/actions/checkout';
import type { CartLookupState } from '@/utils/cartDeliveryLookup';
import { normalisePostcode } from '@/utils/postcode';

// Run 23.1: only shows what the lookup controller (utils/cartDeliveryLookup,
// owned by CheckoutClient) says about the postcode typed right now.
export default function CartDeliveryCheck({
  postcode, onPostcode, state, issue, onRetry, onContinueUnchecked, error, hideDates = false,
}: {
  postcode: string;
  onPostcode: (value: string) => void;
  state: CartLookupState<DeliveryCheckResult>;
  /** Set after a continue press: the check failed, or a quote is needed. */
  issue: 'unconfirmed' | 'quote' | null;
  onRetry: () => void;
  onContinueUnchecked: () => void;
  /** Shown only after the shopper presses continue with a postcode that will not do. */
  error: string;
  /** Roma has its own 10-14 days, which the dates here would contradict. */
  hideDates?: boolean;
}) {
  const typed = normalisePostcode(postcode.trim());
  const checking = state.kind === 'checking' && state.postcode === typed;
  const answer = !error && state.kind === 'done' && state.postcode === typed ? state.result : null;
  const failed = !error && ((state.kind === 'failed' && state.postcode === typed) || answer?.status === 'unavailable');

  return (
    <section aria-labelledby="cart-delivery-heading" className="mt-4 rounded-md border border-calico-300 bg-calico-50 px-3.5 py-3">
      <label id="cart-delivery-heading" htmlFor="cart-postcode" className="flex items-center gap-1.5 text-body-sm font-bold text-ink-900">
        <MapPin aria-hidden="true" className="h-4 w-4 shrink-0 text-ember-700" />
        Check delivery to your postcode (optional)
      </label>
      <p id="cart-postcode-hint" className="m-0 mt-0.5 text-caption leading-snug text-ink-500">
        Enter a full postcode to see the charge and dates, or leave it blank and continue to delivery.
      </p>
      <input
        id="cart-postcode"
        name="cartPostcode"
        placeholder="e.g. SW1A 1AA"
        autoCorrect="off"
        type="text"
        autoComplete="postal-code"
        autoCapitalize="characters"
        spellCheck={false}
        enterKeyHint="go"
        maxLength={10}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error ? 'cart-postcode-hint cart-postcode-error' : 'cart-postcode-hint'}
        value={postcode}
        onChange={e => onPostcode(e.target.value.toUpperCase())}
        className={`mt-2 h-12 w-full rounded-sm border-[1.5px] bg-white px-3.5 font-body text-[16px] uppercase text-ink-900 outline-none transition-colors focus:border-ember-500 ${error ? 'border-rust-700' : 'border-calico-300'}`}
      />
      <div id="cart-delivery-answer" tabIndex={-1} aria-live="polite" className="outline-none empty:hidden">
        {error && <p id="cart-postcode-error" className="m-0 mt-1.5 text-caption font-semibold text-rust-700">{error}</p>}
        {checking && !error && (
          <p className="m-0 mt-2 flex items-center gap-2 text-caption text-ink-500">
            <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" /> Checking delivery area…
          </p>
        )}
        {answer?.status === 'mainland' && (
          <div className="mt-2">
            <p className="m-0 flex items-center gap-2 text-body-sm font-semibold text-sage-700">
              <Check aria-hidden="true" className="h-4 w-4 shrink-0" />
              {answer.fee > 0
                ? <>Delivery to {answer.postcode}{answer.region ? ` (${answer.region})` : ''}: £{answer.fee.toFixed(0)}, added to your total</>
                : <>Free delivery to {answer.postcode}</>}
            </p>
            {!hideDates && (
              <p className="m-0 mt-0.5 pl-6 text-caption text-ink-700">
                As soon as possible: <span className="font-semibold text-ink-900">{answer.window.label}</span>. No deliveries on Mondays.
              </p>
            )}
          </div>
        )}
        {answer?.status === 'custom_quote' && (
          <p className={`m-0 mt-2 flex items-start gap-2 text-caption leading-relaxed text-ink-700 ${issue === 'quote' ? 'rounded-sm border border-ember-300 bg-white p-2' : ''}`}>
            <Truck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-ember-700" />
            <span>
              <strong className="text-ink-900">{answer.postcode} needs a delivery quote before you order.</strong> Website orders are for UK mainland; for the islands,
              Northern Ireland and off the mainland, message us on WhatsApp with this basket and we agree the delivery charge first.
            </span>
          </p>
        )}
        {failed && (
          <div className="mt-2 text-caption leading-relaxed text-rust-700">
            <p className="m-0">
              {answer?.status === 'unavailable' ? answer.message : 'We couldn’t check delivery just now.'}{' '}
              {issue === 'unconfirmed' && 'You can try again, or carry on: we check delivery again before you place the order.'}
            </p>
            <div className="mt-1 flex flex-wrap gap-x-4">
              <button type="button" onClick={onRetry} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-ink-900 underline underline-offset-4">
                <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" /> Try again
              </button>
              {issue === 'unconfirmed' && (
                <button type="button" onClick={onContinueUnchecked} className="inline-flex min-h-11 items-center font-semibold text-ink-900 underline underline-offset-4">
                  Continue without the check
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
