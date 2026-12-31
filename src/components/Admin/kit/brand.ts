// What makes the shared admin this shop's: its name, colours (admin-brand.css)
// and its own list of pages, read from utils/adminNav.ts so the sidebar, phone
// tabs, More page and search all come from one list.
import { ADMIN_GROUPS, ADMIN_SECTIONS, MORE_HREF, PHONE_TABS, activePhoneTab, sectionActive, type AdminSection } from '@/utils/adminNav'
import type { IconName } from './icons'

export interface Page { href: string; label: string; note: string; icon: IconName; words?: string; urgent?: boolean }

export const BRAND = { key: 'uk', name: 'UK Sofa Shop', mark: 'UK', shopHref: '/' }

const ICON: Record<AdminSection['key'], IconName> = {
  home: 'home', workstation: 'tasks', orders: 'orders', leads: 'leads', careers: 'careers', sourcereview: 'source',
  website: 'website', business: 'business', journeys: 'journeys', meta: 'conversions', google: 'google', adlinks: 'links',
  catalogue: 'layers', inventory: 'products', categories: 'categories', reviews: 'reviews', videos: 'videos',
  status: 'status', settings: 'settings', access: 'access',
}
const page = (s: AdminSection): Page => ({ href: s.href, label: s.label, note: s.note, words: s.words, icon: ICON[s.key], urgent: s.key === 'orders' || s.key === 'workstation' })
const byKey = new Map(ADMIN_SECTIONS.map((s) => [s.key, s]))

export const GROUPS: { label: string; items: Page[] }[] = ADMIN_GROUPS.map((g) => ({ label: g.label, items: g.keys.map((k) => page(byKey.get(k)!)) }))
export const TABS: { href: string; label: string; icon: IconName }[] = PHONE_TABS.map((t) => ({ href: t.href, label: t.label, icon: t.key === 'more' ? 'more' : t.key === 'catalogue' ? 'products' : (t.key as IconName) }))

/** Jobs that are a filter or a form rather than a page of their own. */
const JOBS: Page[] = [
  { href: '/admin/orders/new', label: 'Take a WhatsApp or phone order', note: 'Add an order for a customer', icon: 'plus', words: 'new order manual assisted create' },
  { href: '/admin/orders?filter=hold', label: 'Orders on hold', note: 'Paused, to rebook', icon: 'orders', words: 'held paused' },
  { href: '/admin/orders?filter=deposits', label: 'Orders with a deposit', note: 'What has been paid and what is left', icon: 'orders', words: 'deposit balance money paid' },
  { href: '/admin/orders?filter=unscheduled', label: 'Orders with no delivery day', note: 'Confirmed, still to book in', icon: 'orders', words: 'delivery schedule follow up date' },
  { href: '/admin/inventory/new', label: 'Add a product', note: 'New sofa, bed or mattress', icon: 'plus', words: 'create product' },
  { href: '/admin/catalogue/fabrics', label: 'Fabrics', note: 'Colours, codes and swatch photos', icon: 'layers', words: 'material colour swatch' },
  { href: '/admin/catalogue/ranges', label: 'Ranges', note: 'Families of the same sofa', icon: 'layers', words: 'range family group' },
  { href: '/admin/leads?tab=samples', label: 'Fabric samples to post', note: 'Requests waiting', icon: 'leads', words: 'swatch sample post' },
  { href: '/admin/journeys/explorer', label: 'Event explorer', note: 'Every recorded step, with a CSV export', icon: 'journeys', words: 'events technical export' },
]
export const ALL_PAGES: Page[] = [...GROUPS.flatMap((g) => g.items), ...JOBS]

export function currentPage(pathname: string): Page | null {
  if (pathname === MORE_HREF) return { href: MORE_HREF, label: 'More', note: '', icon: 'more' }
  const hits = GROUPS.flatMap((g) => g.items).filter((i) => sectionActive(pathname, i.href))
  return hits.sort((a, b) => b.href.length - a.href.length)[0] ?? null
}
export function currentTab(pathname: string): string | null {
  const key = activePhoneTab(pathname)
  return PHONE_TABS.find((t) => t.key === key)?.href ?? null
}
