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

export default function HomeRecentlyViewed() {
  const trail = useSyncExternalStore(subscribeRecentlyViewed, recentlyViewedSnapshot, recentlyViewedServerSnapshot);
  if (trail.length === 0) return null;
  return (
    <ProductRow
      eyebrow="Welcome back"
      title="Pick up where you left off."
      emphasise="left off."
      items={trail.slice(0, trail.length >= 8 ? 8 : trail.length >= 4 ? 4 : trail.length).map(p => ({ id: p.id, title: p.title, href: p.href, image: p.image, price: p.price }))}
      transition={false}
      tight
    />
  );
}
