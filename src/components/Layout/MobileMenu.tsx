'use client';
// src/components/Layout/MobileMenu.tsx
//
// Run 11: the phone menu as two panes, in the shop's own ink, ember and calico
// (the structure owners liked on Castlery; never its look). A narrow rail of
// groups on the left - Sofas, Ranges, Beds, Offers, Help - and that group's
// links on the right, so a shopper reaches any shape or range in two taps
// without scrolling a long list. Every link the old list had is still here.

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Sofa, BedDouble, LayoutGrid, Gift, LifeBuoy, Phone, ShoppingBag, X, ArrowRight, House,
  Hammer, Palette, type LucideIcon,
} from 'lucide-react';
import { PHONE_HREF, PHONE_DISPLAY } from '@/constants/contact';
import { usePhoneClick } from '@/utils/attribution/usePhoneClick';
import { getMegaMenuData } from '@/app/actions/navigation';
import { useSeasonPhase } from '@/components/Season/useSeasonPhase';
import { MADE_TO_ORDER_HREF, seasonHref } from '@/utils/seasonal';

interface Category { id: string; name: string; slug: string; image_url?: string | null; department?: string }

interface Props {
  open: boolean;
  onClose: () => void;
  categories: Category[];
  itemCount: number;
  /** Restored focus goes here on close. */
  triggerRef: React.RefObject<HTMLElement | null>;
}

type PaneId = 'sofas' | 'ranges' | 'beds' | 'offers' | 'help';
const PANES: { id: PaneId; label: string; icon: LucideIcon }[] = [
  { id: 'sofas', label: 'Sofas', icon: Sofa },
  { id: 'ranges', label: 'Ranges', icon: LayoutGrid },
  { id: 'beds', label: 'Beds', icon: BedDouble },
  { id: 'offers', label: 'Offers', icon: Gift },
  { id: 'help', label: 'Help', icon: LifeBuoy },
];

interface Row { href: string; label: string; note?: string; image?: string | null; icon?: LucideIcon }

const FOCUSABLE = 'a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])';
const money = (n: number) => `£${Math.round(n).toLocaleString('en-GB')}`;

export default function MobileMenu({ open, onClose, categories, itemCount, triggerRef }: Props) {
  const pathname = usePathname();
  const sheet = useRef<HTMLDivElement>(null);
  const onPhoneClick = usePhoneClick();
  const phase = useSeasonPhase();
  const [pane, setPane] = useState<PaneId>('sofas');
  const [ranges, setRanges] = useState<{ id: string; name: string; slug: string }[]>([]);
  const [prices, setPrices] = useState<Record<string, { min: number; max: number }>>({});
  const loaded = useRef(false);

  // Ranges and "from" prices are fetched the first time the menu opens.
  useEffect(() => {
    if (!open || loaded.current) return;
    loaded.current = true;
    getMegaMenuData(40)
      .then(({ collections, prices }) => { setRanges(collections); setPrices(prices); })
      .catch(() => { loaded.current = false; });
  }, [open]);

  /** Focus moves in on open, cycles inside, Escape closes and returns focus. */
  useEffect(() => {
    if (!open) return;
    const node = sheet.current;
    node?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        triggerRef.current?.focus();
        return;
      }
      if (e.key !== 'Tab' || !node) return;
      const items = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(el => el.offsetParent !== null);
      if (items.length === 0) return;
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      if (!node.contains(document.activeElement)) { e.preventDefault(); firstEl.focus(); return; }
      if (e.shiftKey && document.activeElement === firstEl) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); firstEl.focus(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, triggerRef]);

  /** Up and down move between the rail's tabs, as a vertical tablist should. */
  function onRailKey(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const i = PANES.findIndex(p => p.id === pane);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? PANES.length - 1
      : (i + (e.key === 'ArrowDown' ? 1 : -1) + PANES.length) % PANES.length;
    setPane(PANES[next].id);
    sheet.current?.querySelector<HTMLElement>(`#menu-tab-${PANES[next].id}`)?.focus();
  }

  const sofaCats = categories.filter(c => (c.department ?? 'sofas') !== 'beds');
  const bedCats = categories.filter(c => c.department === 'beds');
  const priceNote = (id: string) => (prices[id] ? `from ${money(prices[id].min)}` : undefined);
  const seasonal = seasonHref(phase);

  const rows: Record<PaneId, { title: string; lead?: Row; rows: Row[] }> = {
    sofas: {
      title: 'Sofas',
      lead: { href: '/shop/all', label: 'All sofas' },
      rows: [
        ...sofaCats.map(c => ({ href: `/shop/${c.slug}`, label: c.name, note: priceNote(c.id), image: c.image_url })),
        { href: '/build', label: 'Build your own sofa', icon: Hammer },
        { href: '/swatches', label: 'Fabric samples', icon: Palette },
      ],
    },
    ranges: {
      title: 'Ranges',
      lead: { href: '/collection', label: 'All collections' },
      rows: [
        { href: MADE_TO_ORDER_HREF, label: 'Made-to-order sofas', note: 'Built to your size' },
        { href: '/collection/imported-sofas', label: 'Imported sofas' },
        ...ranges.map(r => ({ href: `/collection/${r.slug}`, label: r.name })),
      ],
    },
    beds: {
      title: 'Beds',
      rows: bedCats.length
        ? bedCats.map(c => ({ href: `/shop/${c.slug}`, label: c.name, note: priceNote(c.id), image: c.image_url }))
        : [{ href: '/shop/beds', label: 'Beds' }, { href: '/shop/mattresses', label: 'Mattresses' }],
    },
    offers: {
      title: 'Offers',
      rows: [
        ...(phase === 'new_year'
          ? [{ href: '/new-year', label: 'New Year offer', note: '£50 off made-to-order sofas' }]
          : seasonal ? [{ href: '/christmas', label: 'Christmas offer', note: '£50 off made-to-order sofas' }] : []),
        { href: MADE_TO_ORDER_HREF, label: 'Made-to-order sofas' },
        ...(phase === 'christmas' ? [{ href: '/christmas', label: 'Christmas delivery dates' }] : []),
        { href: '/delivery-returns', label: 'Free delivery to most of the UK' },
      ],
    },
    help: {
      title: 'Help',
      rows: [
        { href: '/track-order', label: 'Track your order' },
        { href: '/reviews', label: 'Customer reviews' },
        { href: '/showroom', label: 'Blackburn showroom' },
        { href: '/delivery-returns', label: 'Delivery and returns' },
        { href: '/faq', label: 'Questions' },
        { href: '/contact', label: 'Contact us' },
        { href: '/account', label: 'Your account' },
        { href: '/careers', label: 'Careers', note: "We're hiring" },
      ],
    },
  };
  const current = rows[pane];

  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 z-drawer bg-ink-900/60 backdrop-blur-sm transition-opacity duration-base ease-in-out-quart lg:hidden ${
          open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />

      <div
        ref={sheet}
        id="mobile-menu"
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        data-ground="dark"
        className={`grad-ink grain fixed inset-y-0 left-0 z-drawer isolate flex w-[min(92vw,400px)] flex-col overflow-hidden bg-ink-900 shadow-e3 transition-transform duration-base ease-in-out-quart lg:hidden ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div aria-hidden="true" className="aurora">
          <span className="aurora__warm" />
          <span className="aurora__deep" />
        </div>
        <span aria-hidden="true" className="relative block h-0.5 shrink-0" style={{ backgroundImage: 'var(--grad-rule)' }} />

        <div className="relative flex shrink-0 items-center justify-between border-b border-calico-50/10 px-4 py-3">
          <Link href="/" onClick={onClose} className="flex items-center gap-2 no-underline">
            <House aria-hidden="true" className="h-4 w-4 text-ember-300" />
            <span className="font-display text-h4 font-semibold text-calico-50">
              UK Sofa<span className="text-ember-300">Shop</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="hover-icon-dark glass-dark-panel grid h-11 w-11 place-items-center rounded-pill text-calico-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="relative flex min-h-0 flex-1">
          {/* The rail */}
          <div
            role="tablist"
            aria-orientation="vertical"
            aria-label="Menu sections"
            onKeyDown={onRailKey}
            className="flex w-[92px] shrink-0 flex-col border-r border-calico-50/10 py-2"
          >
            {PANES.map(({ id, label, icon: Icon }) => {
              const selected = id === pane;
              return (
                <button
                  key={id}
                  id={`menu-tab-${id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls="menu-pane"
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setPane(id)}
                  className={`relative flex min-h-[68px] flex-col items-center justify-center gap-1.5 px-1 text-caption font-semibold transition-colors duration-swift ease-out-expo focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ember-300 ${
                    selected ? 'text-ember-300' : 'text-calico-300 hover:text-calico-50'
                  }`}
                >
                  {selected && <span aria-hidden="true" className="absolute inset-y-3 left-0 w-0.5 rounded-pill bg-ember-500" />}
                  <span aria-hidden="true" className={`grid h-9 w-9 place-items-center rounded-pill ${selected ? 'bg-ember-500/15' : 'glass-dark-panel'}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  {label}
                </button>
              );
            })}
          </div>

          {/* The pane */}
          <nav
            id="menu-pane"
            role="tabpanel"
            aria-labelledby={`menu-tab-${pane}`}
            data-lenis-prevent
            className="min-w-0 flex-1 overflow-y-auto px-4 py-3"
          >
            <p className="eyebrow m-0 mb-2 flex items-center gap-2.5 text-ember-300">
              <span aria-hidden="true" className="block h-px w-5 bg-ember-500" />
              {current.title}
            </p>

            {current.lead && (
              <Link
                href={current.lead.href}
                onClick={onClose}
                aria-current={pathname === current.lead.href ? 'page' : undefined}
                className="group mb-1 flex min-h-12 items-center justify-between gap-2 font-display text-h3 font-semibold leading-tight text-calico-50 no-underline"
              >
                {current.lead.label}
                <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-ember-300 transition-transform duration-swift ease-out-expo group-hover:translate-x-1" />
              </Link>
            )}

            <ul className="m-0 list-none p-0">
              {current.rows.map(row => {
                const here = pathname === row.href;
                const Icon = row.icon;
                return (
                  <li key={row.href + row.label} className="border-t border-calico-50/10">
                    <Link
                      href={row.href}
                      onClick={onClose}
                      aria-current={here ? 'page' : undefined}
                      className="group flex min-h-14 items-center gap-3 py-1.5 no-underline"
                    >
                      {row.image ? (
                        <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-sm bg-ink-700">
                          <Image src={row.image} alt="" fill sizes="44px" className="object-cover" />
                        </span>
                      ) : Icon ? (
                        <span aria-hidden="true" className="glass-dark-panel grid h-11 w-11 shrink-0 place-items-center rounded-sm">
                          <Icon className="h-4 w-4 text-calico-300" />
                        </span>
                      ) : null}
                      <span className="min-w-0 flex-1">
                        <span className={`block text-body-sm font-semibold leading-snug ${here ? 'text-ember-300' : 'text-calico-50'}`}>{row.label}</span>
                        {row.note && <span className="block font-data text-caption tabular-nums text-calico-300">{row.note}</span>}
                      </span>
                      <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-calico-300/50 transition-transform duration-swift ease-out-expo group-hover:translate-x-1" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>

        <div className="relative flex shrink-0 flex-wrap items-center gap-3 border-t border-calico-50/10 px-4 pt-4 pb-safe">
          <a
            href={PHONE_HREF}
            onClick={onPhoneClick}
            className="glass-dark-panel hover-btn hover-btn-dark flex min-h-11 items-center gap-2 rounded-pill px-3.5 font-data text-caption tabular-nums text-calico-300 no-underline"
          >
            <Phone aria-hidden="true" className="h-3.5 w-3.5 text-ember-300" />
            {PHONE_DISPLAY}
          </a>
          <Link
            href="/checkout"
            onClick={onClose}
            className="hover-btn btn-ember sheen shadow-ember ml-auto flex min-h-11 items-center gap-2 rounded-pill bg-ember-500 px-5 text-caption font-semibold text-ink-900 no-underline"
          >
            <ShoppingBag aria-hidden="true" className="h-3.5 w-3.5" />
            Basket {itemCount > 0 && `(${itemCount})`}
          </Link>
        </div>
      </div>
    </>
  );
}
