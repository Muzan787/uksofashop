'use client';
// src/components/Checkout/CartStep.tsx

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, Clock, Minus, Plus, ShoppingBag, Trash2, Truck } from 'lucide-react';
import EmptyState from '@/components/UI/EmptyState';
import toast from 'react-hot-toast';
import { PROMISES } from '@/constants/promises';
import { DEPOSIT, hasDepositLine } from '@/constants/deposit';
import { isRomaProduct, ROMA_CART_NOTICE } from '@/constants/romaAvailability';
import { useCart, lineKey, type DisplayCartItem } from '@/context/CartContext';
import { blurDataURL } from '@/utils/cloudinary';
import { describeBuild } from '@/types/build';
import { describeOptions } from '@/utils/productOptions';
import { useReducedMotionSafe } from '@/components/Motion/useReducedMotionSafe';
import OfferEndsIn from '@/components/Offer/OfferEndsIn';
import OrderOnWhatsApp from './OrderOnWhatsApp';
import {emitGoogleEvent,googleBasket} from '@/utils/googleMeasurement';
import { trackJourney } from '@/utils/journey';


/** How long the row takes to collapse, and how long undo stays up. */
const COLLAPSE = 380;
const UNDO_MS = 5000;

export default function CartStep({ onNext, discount = 0, lineDiscounts = null, seasonLabel = 'Christmas offer', deliveryCheck = null, deliveryFee = 0, deliveryState = 'unknown', continueLabel = 'Continue to delivery', continuing = false }: {
  onNext: () => void;
  /** Run 23: the postcode check, placed under the items and above the button. */
  deliveryCheck?: React.ReactNode;
  /** Run 23: the distance charge for the postcode checked here (0 = free or not checked). */
  deliveryFee?: number;
  /** Run 23.1: whether delivery for the typed postcode is known yet. Until it
   *  is, the figure is the total before delivery, never an all-in total. */
  deliveryState?: 'unknown' | 'confirmed' | 'quote';
  /** Run 23: "Check delivery & continue" once a postcode is typed. */
  continueLabel?: string;
  /** Run 23: the postcode is being checked before moving on. */
  continuing?: boolean;
  /** Any online offer already taken off the basket, so the WhatsApp message quotes the price on screen. */
  discount?: number;
  /** Run 11: the database's saving on each line, in cart order (null when it cannot be split exactly). */
  lineDiscounts?: number[] | null;
  /** What the saving is called on each line ("Christmas offer", "New Year offer"). */
  seasonLabel?: string;
}) {
  const { cartItems, totalAmount, addToCart, removeFromCart, updateQuantity } = useCart();
  const [collapsing, setCollapsing] = useState<string | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const googleView=useRef(false);
  useEffect(()=>{
    if(googleView.current || !cartItems.length) return;
    googleView.current=true;
    trackJourney('cart_viewed',{surface:'checkout',step:'cart',quantity:Math.min(100,cartItems.reduce((n,i)=>n+i.quantity,0))});
    emitGoogleEvent('view_cart',googleBasket(cartItems.map(i=>({item_id:i.variant_id,item_name:i.title,price:i.price,quantity:i.quantity})),discount));
  },[cartItems,totalAmount,discount]);

  useEffect(() => {
    const pending = timers.current;
    return () => { pending.forEach(clearTimeout); };
  }, []);

  /**
   * Removing collapses the row, then offers it back.
   *
   * It used to disappear on a 350ms fade with nothing to say so — and a cart
   * is the one screen where an accidental tap costs the shop the sale. The row
   * closes, and for five seconds the item is one tap from returning.
   */
  function remove(item: DisplayCartItem) {
    setCollapsing(lineKey(item));

    timers.current.push(setTimeout(() => {
      removeFromCart(lineKey(item));
      setCollapsing(null);

      const id = toast.custom(() => (
        <div data-ground="dark" className="grad-ink flex items-center gap-4 rounded-md bg-ink-900 py-3 pl-4 pr-3 shadow-e3">
          <span className="text-body-sm text-calico-50">
            Removed <span className="font-semibold">{item.title}</span>
          </span>
          <button
            type="button"
            onClick={() => { addToCart(item); toast.dismiss(id); }}
            className="hover-btn hover-btn-dark shrink-0 rounded-sm px-3 py-1.5 font-data text-eyebrow font-bold uppercase tracking-[0.1em] text-ember-300"
          >
            Undo
          </button>
        </div>
      ), { duration: UNDO_MS });
    }, COLLAPSE));
  }

  if (cartItems.length === 0) return <EmptyCart />;
  const payable = Math.max(0, totalAmount - discount) + deliveryFee;

  return (
    <div>
      <p className="eyebrow mb-4 text-ember-700">
        {cartItems.length} {cartItems.length === 1 ? 'item' : 'items'} in your cart
      </p>

      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {cartItems.map((item, index) => (
          <li
            key={lineKey(item)}
            // The collapse is a grid row going to zero, which is the only way
            // CSS can animate to "as tall as the content" and back. A measured
            // height animation that never gets a frame leaves the row stuck.
            className={`grid transition-[grid-template-rows,opacity,margin] duration-base ease-out-expo ${
              collapsing === lineKey(item) ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100'
            }`}
          >
            <div className="overflow-hidden">
              <Row
                item={item}
                saving={lineDiscounts?.[index] ?? 0}
                savingLabel={seasonLabel}
                onRemove={() => remove(item)}
                onQuantity={q => updateQuantity(lineKey(item), q)}
              />
            </div>
          </li>
        ))}
      </ul>

      {/* Run 28: under the sofa it is about, not above everything. */}
      {cartItems.some(item => isRomaProduct(item.title)) && (
        <p className="m-0 mt-3 flex items-start gap-2 text-caption leading-relaxed text-ink-600">
          <Clock aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ember-700" />
          {ROMA_CART_NOTICE}
        </p>
      )}

      {/* The online offer and the time it has left, where the shopper decides
          whether to carry on. Only when a discount is actually applied. */}
      {discount > 0 && (
        <p className="m-0 mt-4 flex items-center justify-between gap-3 rounded-sm border border-sage-300 bg-sage-50 px-3.5 py-2.5 text-body-sm text-sage-800">
          <span className="font-semibold">
            £{discount.toFixed(0)} online offer applied
            <OfferEndsIn className="font-normal" />
          </span>
          <Check aria-hidden="true" className="h-4 w-4 shrink-0" />
        </p>
      )}

      {/* Run 23: what is paid, and when, before any details are asked for.
          The same figure as the pinned bar and the order summary. Run 23.1:
          labelled for what is actually known - delivery checked or not, and a
          deposit basket's total is the order total (the deposit is agreed on
          the call and comes off it), not "to pay on delivery". */}
      <p className="m-0 mt-4 flex items-baseline justify-between gap-3 border-t border-calico-300 pt-3 text-body-sm text-ink-900">
        <span>
          <span className="font-semibold">
            {deliveryState === 'confirmed'
              ? hasDepositLine(cartItems) ? 'Order total' : 'To pay on delivery'
              : deliveryState === 'quote' ? 'Total before the delivery quote' : 'Total before delivery'}
          </span>
          {deliveryState === 'confirmed' && (
            <span className="text-caption text-ink-500">
              {deliveryFee > 0 ? ` (incl. £${deliveryFee.toFixed(0)} delivery)` : ' (free delivery)'}
            </span>
          )}
          {deliveryState === 'unknown' && <span className="block text-caption text-ink-500">Check your postcode below to see the delivery charge.</span>}
          {deliveryState === 'confirmed' && hasDepositLine(cartItems) && <span className="block text-caption text-ink-500">Small deposit on the confirmation call, the rest on delivery.</span>}
        </span>
        <span className="font-data text-body font-bold tabular-nums">£{payable.toFixed(Number.isInteger(payable) ? 0 : 2)}</span>
      </p>

      {deliveryCheck}

      {/* On phones the pinned bar carries the same action and WhatsApp
          (CheckoutBar); laptops keep both here. */}
      <button
        type="button"
        disabled={continuing}
        onClick={onNext}
        className="hover-btn btn-ember sheen metal metal-thin shadow-ember mt-6 hidden h-14 w-full items-center justify-center gap-3 rounded-pill bg-ember-500 font-data text-eyebrow font-bold uppercase tracking-[0.1em] text-ink-900 shadow-ember disabled:cursor-wait lg:flex"
      >
        {continueLabel}
        <ArrowRight aria-hidden="true" className="h-4 w-4" />
      </button>
      <p className="m-0 mt-2 text-center text-caption leading-relaxed text-ink-600">
        {hasDepositLine(cartItems)
          ? <>Next: your delivery details. {DEPOSIT.checkout}</>
          : 'Next: your delivery details. No card and no payment today.'}
      </p>

      {/* The same door at the same weight. Most of this shop's orders are
          agreed in a chat, so the chat is not a footnote under the form —
          it is the other way to do the same thing. */}
      <div
        aria-hidden="true"
        className="my-4 hidden items-center gap-3 lg:flex font-data text-caption font-semibold uppercase tracking-[0.1em] text-ink-500"
      >
        <span className="h-px flex-1 bg-calico-300" />
        or
        <span className="h-px flex-1 bg-calico-300" />
      </div>

      <div className="hidden lg:block">
        <OrderOnWhatsApp
          variant="button"
          items={cartItems}
          total={Math.max(0, totalAmount - discount)}
          discounted={discount > 0}
          pageContext="checkout_cart_whatsapp_order"
        />
      </div>
      <p className="m-0 mt-3 text-center text-caption leading-relaxed text-ink-500">
        <span className="lg:hidden">Rather talk it through? Tap the green WhatsApp button below. </span>
        Your basket goes in the first message. We confirm everything in the chat — {hasDepositLine(cartItems) ? 'a small deposit on the specially ordered fabric, and the rest when it arrives.' : 'nothing to pay until it arrives.'}
      </p>

      <div className="mt-4 text-center">
        <Link href="/shop/all" className="hover-link inline-flex items-center gap-1.5 text-caption text-ink-500 no-underline">
          <ArrowLeft aria-hidden="true" className="h-3 w-3" />
          Continue shopping
        </Link>
      </div>
    </div>
  );
}

// ─── One line ────────────────────────────────────────────────────────────────
/**
 * A compact adaptive cart line. Product identity gets the upper grid row,
 * while quantity, price and remove controls use the full width below it.
 * That preserves 44px touch targets without squeezing the chosen specification
 * into the narrow strip beside the image on a 320px phone.
 */
function Row({ item, saving = 0, savingLabel, onRemove, onQuantity }: {
  item: DisplayCartItem;
  /** This line's share of the database's offer, in pounds (0 = none). */
  saving?: number;
  savingLabel: string;
  onRemove: () => void;
  onQuantity: (q: number) => void;
}) {
  const specification = item.fabric_label?.trim() || item.color?.trim() || '';
  // Only ever a page of this shop, whatever an old basket may hold.
  const page = item.href?.startsWith('/shop/') ? item.href : null;
  const picture = (
    <Image src={item.image_url || '/placeholder.svg'} alt="" fill sizes="72px" placeholder={item.image_url ? 'blur' : undefined} blurDataURL={item.image_url ? blurDataURL(item.image_url) : undefined} className="object-cover" />
  );
  return (
    <article className="grid grid-cols-[64px_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-md border border-calico-300 bg-calico-50 p-2 shadow-e1 sm:grid-cols-[72px_minmax(0,1fr)]">
      {page ? (
        <Link href={page} tabIndex={-1} aria-hidden="true" className="relative h-16 w-16 shrink-0 overflow-hidden rounded-sm bg-calico-200 sm:h-[72px] sm:w-[72px]">
          {picture}
        </Link>
      ) : (
        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-sm bg-calico-200 sm:h-[72px] sm:w-[72px]">{picture}</div>
      )}
      <div className="min-w-0 self-start py-0.5">
        <h3 className="m-0 break-words font-body text-body-sm font-semibold leading-snug text-ink-900">
          {page ? <Link href={page} className="text-ink-900 no-underline hover:underline">{item.title}</Link> : item.title}
        </h3>
        {(specification || item.fabric_code) && <p className="m-0 mt-1 break-words font-data text-caption leading-snug text-ink-500">{specification}{item.fabric_code && <span className="text-ember-700">{specification ? ' · ' : ''}{item.fabric_code}</span>}</p>}
        {/* A line from /build carries the rest of the specification. Shown in
            full: it is the one place before the order where the customer can
            check that what they built is what they are about to buy. */}
        {item.build && (
          <ul className="m-0 mt-1.5 flex list-none flex-col gap-0.5 p-0 text-caption leading-snug text-ink-700">
            {describeBuild(item.build).map(line => (
              <li key={line.label} className="break-words">
                <span className="font-semibold text-ink-900">{line.label}:</span> {line.value}
              </li>
            ))}
            <li className="text-ink-500">Guide price — we ring you to confirm the final quotation.</li>
          </ul>
        )}
        {/* A bed or mattress: its size, frame or set, mattress and extras,
            each with what it adds - the price on the right is all of them. */}
        {item.selections && (
          <ul className="m-0 mt-1.5 flex list-none flex-col gap-0.5 p-0 text-caption leading-snug text-ink-700">
            {describeOptions(item.selections).map(line => (
              <li key={line.label} className="break-words">
                <span className="font-semibold text-ink-900">{line.label}:</span> {line.value}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="col-span-2 flex min-w-0 items-center gap-1 pt-1">
        <Stepper quantity={item.quantity} title={item.title} onChange={onQuantity} />
        <LinePrice list={item.price * item.quantity} saving={saving} label={savingLabel} />
        <button type="button" onClick={onRemove} aria-label={`Remove ${item.title} from your cart`} className="hover-icon flex h-11 w-11 shrink-0 items-center justify-center rounded-sm text-ink-400 hover:text-rust-700"><Trash2 aria-hidden="true" className="h-4 w-4" /></button>
      </div>
    </article>
  );
}

// ─── Line price ──────────────────────────────────────────────────────────────
/**
 * Run 11 (owner rule 28): every line shows the list price, what is paid and
 * the saving, not only the summary. The list price here is the shop's real
 * current price for the line; the saving is the database's own figure for it
 * (lineDiscounts), so the strike-through is never a made-up reference price.
 */
function LinePrice({ list, saving, label }: { list: number; saving: number; label: string }) {
  const paid = Math.max(0, list - saving);
  if (saving < 1) {
    return <span className="ml-auto shrink-0 font-data text-body font-semibold tabular-nums text-ink-900">£{list.toFixed(0)}</span>;
  }
  return (
    <span className="ml-auto flex shrink-0 flex-col items-end leading-tight">
      <span className="flex items-baseline gap-1.5">
        <s className="font-data text-caption tabular-nums text-ink-500" aria-label={`list price £${list.toFixed(0)}`}>£{list.toFixed(0)}</s>
        <span className="font-data text-body font-bold tabular-nums text-ink-900">£{paid.toFixed(0)}</span>
      </span>
      <span className="text-caption font-semibold text-sage-700">{label} −£{saving.toFixed(0)}</span>
    </span>
  );
}

// ─── Quantity ────────────────────────────────────────────────────────────────
/**
 * 44×44 targets, and the number travels.
 *
 * The old stepper was 28×26 — under half the area a finger needs, on the one
 * control in the cart somebody is most likely to press twice. The digit slides
 * up when it rises and down when it falls, which is what tells you the tap
 * registered without having to read the number.
 */
function Stepper({ quantity, title, onChange }: {
  quantity: number;
  title: string;
  onChange: (q: number) => void;
}) {
  const reduced = useReducedMotionSafe();
  // Which way the last change went, so the digit knows where to come from.
  const [direction, setDirection] = useState(1);

  function step(next: number) {
    setDirection(next > quantity ? 1 : -1);
    onChange(next);
  }

  const button =
    'flex h-11 w-11 shrink-0 items-center justify-center rounded-sm text-ink-700 ' +
    'transition-colors duration-swift ease-out-expo hover:bg-calico-200 disabled:text-ink-400';

  return (
    <div className="flex h-11 items-center rounded-pill bg-calico-100">
      <button
        type="button"
        onClick={() => step(quantity - 1)}
        aria-label={quantity === 1 ? `Remove ${title}` : `One fewer ${title}`}
        className={button}
      >
        <Minus aria-hidden="true" className="h-4 w-4" />
      </button>

      <span className="relative h-11 w-8 overflow-hidden" aria-live="polite">
        <span className="sr-only">{quantity} in your cart</span>
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span
            key={quantity}
            aria-hidden="true"
            initial={reduced ? false : { y: direction * 18, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={reduced ? { opacity: 0 } : { y: direction * -18, opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0 flex items-center justify-center font-data text-body-sm font-semibold tabular-nums text-ink-900"
          >
            {quantity}
          </motion.span>
        </AnimatePresence>
      </span>

      <button
        type="button"
        onClick={() => step(quantity + 1)}
        aria-label={`One more ${title}`}
        className={button}
      >
        <Plus aria-hidden="true" className="h-4 w-4" />
      </button>
    </div>
  );
}

// ─── Nothing in it ───────────────────────────────────────────────────────────
/**
 * An empty cart is not an error, and it used to read like one: an icon in a
 * grey circle and a button labelled "Browse Collection". This says what the
 * shop offers and points at something specific.
 */
function EmptyCart() {
  return (
    <EmptyState
      icon={ShoppingBag}
      illustration={<EmptyBag />}
      heading="Nothing in your cart yet"
      line="When there is, you will not pay for any of it until it is in the room."
      action={{ label: 'See what is new', href: '/shop/all?sort=newest' }}
      secondary={{ label: 'Or browse everything', href: '/shop/all' }}
      className="border-0 bg-transparent px-4 py-10"
    >
      <p className="m-0 mx-auto mt-4 inline-flex items-center gap-2 rounded-pill border border-sage-300 bg-sage-50 px-4 py-2 text-caption font-semibold text-sage-700">
        <Truck aria-hidden="true" className="h-3.5 w-3.5" />
        {PROMISES.delivery.short}
      </p>
    </EmptyState>
  );
}

/** A canvas tote, open and empty, with one ember stitch. */
function EmptyBag() {
  return (
    <svg
      viewBox="0 0 200 150"
      role="img"
      aria-label="An empty canvas shopping bag"
      className="mx-auto w-full max-w-[180px]"
    >
      {/* Handles, behind the bag */}
      <path
        d="M78 44V33a22 22 0 0 1 44 0v11"
        className="fill-none stroke-ink-400"
        strokeWidth="4"
        strokeLinecap="round"
      />

      {/* The bag */}
      <path
        d="M52 44h96l10 84a10 10 0 0 1-10 11H52a10 10 0 0 1-10-11Z"
        className="fill-calico-200 stroke-ink-900"
        strokeWidth="3"
        strokeLinejoin="round"
      />

      {/* The open mouth, so it reads as empty rather than as a closed box */}
      <ellipse cx="100" cy="44" rx="48" ry="9" className="fill-calico-100 stroke-ink-900" strokeWidth="3" />

      {/* One stitch, in the brand colour */}
      <path
        d="M64 118h72"
        className="stroke-ember-500"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="2 9"
      />
    </svg>
  );
}
