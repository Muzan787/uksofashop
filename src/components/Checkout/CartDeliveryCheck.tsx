'use client';
// src/components/Checkout/CartDeliveryCheck.tsx
//
// Run 23: the delivery question, answered on the basket before any personal
// details are asked for. Uses the same server check as the delivery form
// (checkDeliveryPostcode), and the same postcode: what is typed here is
// already filled in on the next step, where the address lookup carries on
// from it. Optional - leaving it blank simply moves on, as before.

import { useEffect } from 'react';
import { Check, Loader2, MapPin, Truck } from 'lucide-react';
import { checkDeliveryPostcode, type DeliveryCheckResult } from '@/app/actions/checkout';
import { isValidUkPostcode } from '@/utils/postcode';
import { useShopSettings } from '@/components/ShopSettingsProvider';

export default function CartDeliveryCheck({
  postcode, onPostcode, check, onCheck, checking, onChecking, error, hideDates = false,
}: {
  postcode: string;
  onPostcode: (value: string) => void;
  check: DeliveryCheckResult | null;
  onCheck: (result: DeliveryCheckResult | null) => void;
  checking: boolean;
  onChecking: (busy: boolean) => void;
  /** Shown only after the shopper presses continue with a postcode that will not do. */
  error: string;
  /** Roma has its own 10-14 days, which the dates here would contradict. */
  hideDates?: boolean;
}) {
  const shop = useShopSettings();

  // Checked as soon as it looks like a full postcode, as on the delivery form.
  useEffect(() => {
    const raw = postcode.trim();
    if (!isValidUkPostcode(raw)) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      onChecking(true);
      checkDeliveryPostcode(raw)
        .then(result => { if (!cancelled) onCheck(result); })
        .catch(() => { if (!cancelled) onCheck(null); })
        .finally(() => { if (!cancelled) onChecking(false); });
    }, 250);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [postcode, onCheck, onChecking]);

  const answer = !checking && check && check.postcode && !error ? check : null;

  return (
    <section aria-labelledby="cart-delivery-heading" className="mt-4 rounded-md border border-calico-300 bg-calico-50 px-3.5 py-3">
      <label id="cart-delivery-heading" htmlFor="cart-postcode" className="flex items-center gap-1.5 text-body-sm font-bold text-ink-900">
        <MapPin aria-hidden="true" className="h-4 w-4 shrink-0 text-ember-700" />
        Check delivery to your postcode
      </label>
      <p id="cart-postcode-hint" className="m-0 mt-0.5 text-caption leading-snug text-ink-500">
        See the charge and dates now. No other details needed yet.
      </p>
      <input
        id="cart-postcode"
        name="cartPostcode"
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
      <div aria-live="polite" className="empty:hidden">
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
                As soon as possible: {answer.fee > 0 ? `${shop.farWindowFromDays}–${shop.farWindowToDays}` : `${shop.deliveryWindowFromDays}–${shop.deliveryWindowToDays}`} days,{' '}
                <span className="font-semibold text-ink-900">{answer.window.label}</span>. No deliveries on Mondays.
              </p>
            )}
          </div>
        )}
        {answer?.status === 'custom_quote' && (
          <p className="m-0 mt-2 flex items-start gap-2 text-caption leading-relaxed text-ink-700">
            <Truck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-ember-700" />
            <span>
              <strong className="text-ink-900">{answer.postcode} needs a delivery quote.</strong> Website orders are for UK mainland; for the islands,
              Northern Ireland and off the mainland we agree the charge on WhatsApp first.
            </span>
          </p>
        )}
        {answer?.status === 'unavailable' && <p className="m-0 mt-2 text-caption text-rust-700">{answer.message}</p>}
      </div>
    </section>
  );
}
