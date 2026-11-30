'use client';
// src/components/Home/HomeRecentlyViewed.tsx
//
// Run 11 (owner: "get them looped inside the store"). A returning visitor sees
// the sofas they looked at last time, high on the homepage, with today's offer
// prices, one tap from where they left off. Read from the trail the product
// page already keeps in this browser (utils/recentlyViewed, localStorage, no
// account). First-time visitors have no trail and see nothing.

import { useSyncExternalStore } from 'react';
import ProductRow from '@/components/Product/ProductRow';
import { recentlyViewedServerSnapshot, recentlyViewedSnapshot, subscribeRecentlyViewed } from '@/utils/recentlyViewed';

type Item = { id: string; title: string; href: string; image?: string | null; price: number };

export default function HomeRecentlyViewed({ fill = [] }: { fill?: Item[] }) {
  const trail = useSyncExternalStore(subscribeRecentlyViewed, recentlyViewedSnapshot, recentlyViewedServerSnapshot);
  if (trail.length === 0) return null;
  // Run 12 (owner: "3 products - shouldn't it show at least 4?"). Whole rows
  // only: what they viewed, topped up with best sellers they have not seen,
  // and the heading says so when it is topped up.
  const seen = trail.slice(0, 8).map(p => ({ id: p.id, title: p.title, href: p.href, image: p.image, price: p.price }));
  const want = seen.length > 4 ? 8 : 4;
  const extra = fill.filter(f => !seen.some(s => s.id === f.id)).slice(0, Math.max(0, want - seen.length));
  const items = [...seen, ...extra].map(i => ({ ...i, image: i.image ?? null }));
  const shown = items.length >= 8 ? items.slice(0, 8) : items.length >= 4 ? items.slice(0, 4) : items;
  const toppedUp = extra.length > 0 && shown.length > seen.length;
  return (
    <ProductRow
      eyebrow="Welcome back"
      title={toppedUp ? 'Pick up where you left off, or try a best seller.' : 'Pick up where you left off.'}
      emphasise="left off"
      items={shown}
      transition={false}
      tight
    />
  );
}
