// src/utils/adminNav.ts
//
// The admin's sections, and which one is "current" for a given address.
// One list drives the desktop sidebar, the phone's bottom bar and the More
// page, so a section added here appears in all three.
//
// Phones get five tabs (plan decision 1): Home, Orders, Leads, Catalogue and
// More. Everything else lives behind More, and More stays highlighted while
// you are on any of those sections - otherwise the bar would show nothing
// selected and you would lose your place.

export type AdminSectionKey =
  | 'home' | 'orders' | 'meta' | 'google' | 'leads' | 'journeys'
  | 'catalogue' | 'inventory' | 'categories' | 'reviews' | 'videos' | 'status' | 'settings' | 'adlinks'
  | 'website' | 'business' | 'sourcereview' | 'workstation' | 'careers' | 'access'

export interface AdminSection {
  key: AdminSectionKey
  href: string
  label: string
  /** One line on the More page and in the search. */
  note: string
  /** Other words someone might type to find it. */
  words?: string
}

/**
 * Every section, in the desktop sidebar's order. No URL here ever moves.
 * Swatches became the Samples tab on Leads (admin upgrade I1); its address
 * still works and opens that tab.
 */
export const ADMIN_SECTIONS: AdminSection[] = [
  { key: 'home',       href: '/admin',            label: 'Home', note: 'What needs doing, and today’s figures', words: 'today overview dashboard' },
  { key: 'workstation', href: '/admin/workstation', label: 'Workstation', note: 'Every open job, grouped and filterable', words: 'tasks to do queue deadline' },
  { key: 'orders',     href: '/admin/orders',     label: 'Orders', note: 'Every order, with search, filters and a CSV', words: 'sales customers delivery export' },
  { key: 'sourcereview', href: '/admin/source-review', label: 'Source review', note: 'Orders with no known source', words: 'advert attribution where from' },
  { key: 'website',    href: '/admin/website',    label: 'Website', note: 'Visits, baskets, WhatsApp and orders', words: 'traffic analytics visitors' },
  { key: 'business',   href: '/admin/business',   label: 'Business', note: 'Orders and value by status and source', words: 'revenue sales report' },
  { key: 'meta',       href: '/admin/meta',       label: 'Conversions', note: 'Purchases and deliveries ready for Meta, and why others wait', words: 'meta facebook purchase delivered send signals' },
  { key: 'google',     href: '/admin/google',     label: 'Google', note: 'GA4, Google Ads imports and what is held', words: 'ga4 analytics google ads offline' },
  { key: 'leads',      href: '/admin/leads',      label: 'Leads', note: 'WhatsApp, samples, basket reminders and messages', words: 'enquiries whatsapp swatches messages reminders' },
  { key: 'careers',    href: '/admin/careers',    label: 'Job applications', note: 'From the careers page', words: 'jobs hiring recruitment' },
  { key: 'journeys',   href: '/admin/journeys',   label: 'Journeys', note: 'Where visits go, and where they stop', words: 'funnel checkout drop off events' },
  { key: 'catalogue',  href: '/admin/catalogue',  label: 'Ranges & fabrics', note: 'Ranges, fabric library and catalogue checks', words: 'catalogue materials colours swatches' },
  { key: 'inventory',  href: '/admin/inventory',  label: 'Products', note: 'Prices, photos, sizes and colours', words: 'inventory stock sofas prices' },
  { key: 'categories', href: '/admin/categories', label: 'Categories', note: 'The shop’s sections and their order', words: 'menus collections' },
  { key: 'reviews',    href: '/admin/reviews',    label: 'Reviews', note: 'Waiting for approval, and on the site', words: 'feedback stars' },
  { key: 'videos',     href: '/admin/videos',     label: 'Videos', note: 'On the site and product pages', words: 'media film' },
  { key: 'status',     href: '/admin/status',     label: 'Status', note: 'Is everything working?', words: 'health email jobs errors' },
  { key: 'settings',   href: '/admin/settings',   label: 'Settings', note: 'Figures, offers and connections', words: 'delivery offer discount season' },
  { key: 'access',     href: '/admin/access',     label: 'Website access', note: 'UK and Ireland only, and allowed devices', words: 'country block device' },
  { key: 'adlinks',    href: '/admin/ad-links',   label: 'Advertising links', note: 'The catalogue feed, a link for every ad, and tests', words: 'advertising utm feed diagnostics' },
]

export type PhoneTabKey = 'home' | 'orders' | 'leads' | 'catalogue' | 'more'

export interface PhoneTab {
  key: PhoneTabKey
  href: string
  label: string
}

/**
 * The phone's bottom bar. Catalogue opens the catalogue hub (admin upgrade
 * Phase 9), and stays lit on products and categories too.
 */
export const PHONE_TABS: PhoneTab[] = [
  { key: 'home',      href: '/admin',           label: 'Home' },
  { key: 'orders',    href: '/admin/orders',    label: 'Orders' },
  { key: 'leads',     href: '/admin/leads',     label: 'Leads' },
  { key: 'catalogue', href: '/admin/catalogue', label: 'Catalogue' },
  { key: 'more',      href: '/admin/more',      label: 'More' },
]

export const MORE_HREF = '/admin/more'

/** The sections reached through More on a phone, in the More page's order. */
export const MORE_SECTION_KEYS: AdminSectionKey[] = [
  'workstation', 'sourcereview', 'careers', 'website', 'business', 'journeys', 'meta', 'google', 'adlinks', 'reviews', 'videos', 'status', 'settings', 'access',
]

/** The sections the phone's Catalogue tab covers: the hub, products and categories. */
export const CATALOGUE_SECTION_KEYS: AdminSectionKey[] = ['catalogue', 'inventory', 'categories']

/** True when `pathname` is `href` or somewhere beneath it. Home matches only itself. */
export function sectionActive(pathname: string, href: string): boolean {
  if (href === '/admin') return pathname === '/admin'
  return pathname === href || pathname.startsWith(`${href}/`)
}

/** Which bottom-bar tab is current for this address, if any. */
export function activePhoneTab(pathname: string): PhoneTabKey | null {
  if (sectionActive(pathname, MORE_HREF)) return 'more'
  const moreHrefs = ADMIN_SECTIONS.filter(s => MORE_SECTION_KEYS.includes(s.key)).map(s => s.href)
  if (moreHrefs.some(href => sectionActive(pathname, href))) return 'more'
  const catalogueHrefs = ADMIN_SECTIONS.filter(s => CATALOGUE_SECTION_KEYS.includes(s.key)).map(s => s.href)
  if (catalogueHrefs.some(href => sectionActive(pathname, href))) return 'catalogue'
  const tab = PHONE_TABS.find(t => t.key !== 'more' && sectionActive(pathname, t.href))
  return tab?.key ?? null
}

/**
 * How the desktop sidebar groups the sections (admin redesign, 14 Nov 2026).
 * Grouping is presentation only: ADMIN_SECTIONS stays the one list of
 * sections and no address moves. A section missing from every group would
 * disappear from the sidebar, so the tests check each is placed exactly once.
 */
export interface AdminGroup {
  label: string
  keys: AdminSectionKey[]
}

export const ADMIN_GROUPS: AdminGroup[] = [
  // Run 4 (14 Nov 2026): grouped by the job a member of staff is doing, not
  // by system. Meta and Google sit under Marketing as the conversion tools
  // they are; every original address still works.
  { label: 'Daily work',         keys: ['home', 'workstation', 'orders', 'leads', 'careers', 'sourcereview'] },
  { label: 'Website & business', keys: ['website', 'business', 'journeys'] },
  { label: 'Marketing',          keys: ['meta', 'google', 'adlinks'] },
  { label: 'Shop',               keys: ['inventory', 'categories', 'catalogue', 'reviews', 'videos'] },
  { label: 'System',             keys: ['status', 'settings', 'access'] },
]
