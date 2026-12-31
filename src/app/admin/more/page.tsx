import type { Metadata } from 'next'
// src/app/admin/more/page.tsx
//
// The phone's "More" tab: every section that isn't one of the four on the
// bottom bar, each with one line saying what is waiting there, then Sign out.
// On a desktop the sidebar already lists everything, but the page works there
// too.
import { MorePage } from '@/components/Admin/kit/MorePage'
import { createClient } from '@/utils/supabase/server'
import { logout } from '@/app/actions/auth'
import { ADMIN_SECTIONS, type AdminSectionKey } from '@/utils/adminNav'
import { META_SIGNAL_COLUMNS, deliveredPending, purchasePending, type MetaSignalOrder } from '@/utils/metaSignals'
import { newApplicationsSince } from '@/utils/careersAdmin'

export const metadata: Metadata = { title: 'More' }
export const dynamic = 'force-dynamic'

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

interface Note {
  text: string
  /** True when something there is waiting for you. */
  waiting: boolean
}

export default async function AdminMorePage() {
  const supabase = await createClient()

  const [reviews, videos, orders, applications] = await Promise.all([
    supabase.from('reviews').select('id', { count: 'exact', head: true }).eq('is_approved', false),
    supabase.from('videos').select('id', { count: 'exact', head: true }).eq('is_active', true),
    supabase.from('orders').select(META_SIGNAL_COLUMNS).limit(5000),
    supabase.from('job_applications').select('created_at').limit(1000),
  ])
  const since = Date.parse(newApplicationsSince())
  const allApplications = applications.data ?? []
  const newApplications = allApplications.filter(a => Date.parse(a.created_at) >= since).length

  // The same rules as Admin → Meta, so this count and that page agree.
  const metaRows = (orders.data ?? []) as unknown as MetaSignalOrder[]
  const purchases = metaRows.filter(purchasePending).length
  const deliveries = metaRows.filter(deliveredPending).length

  const reviewCount = reviews.count ?? 0

  const notes: Partial<Record<AdminSectionKey, Note>> = {
    careers: newApplications > 0
      ? { text: `${plural(newApplications, 'new application', 'new applications')} in the last day`, waiting: true }
      : { text: plural(allApplications.length, 'application', 'applications'), waiting: false },
    meta: orders.error
      ? { text: 'Ad conversions', waiting: false }
      : purchases + deliveries === 0
        ? { text: 'Nothing to send', waiting: false }
        : {
            text: [
              purchases && plural(purchases, 'Purchase', 'Purchases'),
              deliveries && plural(deliveries, 'delivery', 'deliveries'),
            ].filter(Boolean).join(' and ') + ' to send',
            waiting: true,
          },
    journeys: { text: 'What visitors do on the site', waiting: false },
    google: { text: 'Purchase reporting, offline queue and conversion holds', waiting: false },
    reviews: reviewCount > 0
      ? { text: `${reviewCount} waiting`, waiting: true }
      : { text: 'Nothing waiting', waiting: false },
    videos: { text: `${plural(videos.count ?? 0, 'video', 'videos')} on the site`, waiting: false },
    status: { text: 'Is everything working?', waiting: false },
    settings: { text: 'Figures, the visitor offer and OrderFlow', waiting: false },
    access: { text: 'UK and Ireland only, and allowed devices', waiting: false },
    adlinks: { text: 'The catalogue feed and a link for every ad', waiting: false },
  }

  return <MorePage signOut={logout} shopHref="/" notes={Object.fromEntries(ADMIN_SECTIONS.filter(x => notes[x.key]).map(x => [x.href, notes[x.key]!]))} />
}
