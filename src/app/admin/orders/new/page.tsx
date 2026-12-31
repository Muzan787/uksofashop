import type { Metadata } from 'next'
// src/app/admin/orders/new/page.tsx
//
// An order that came in on WhatsApp or by phone (Run 28: its own page, so it
// can be linked, bookmarked and opened from anywhere in the admin; it used to
// unfold on top of the orders list). ?ref= fills in a WhatsApp enquiry's reference.
import NewWhatsAppOrder from '../NewWhatsAppOrder'
import { loadPickers } from '../orderData'
import { PageHeader } from '@/components/Admin/kit/ui'
import { createClient } from '@/utils/supabase/server'

export const metadata: Metadata = { title: 'New order' }
export const dynamic = 'force-dynamic'

export default async function NewOrderPage({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const [{ variants, fabrics }, { ref }] = await Promise.all([loadPickers(await createClient()), searchParams])
  return (
    <div className="adm-stack mx-auto max-w-3xl">
      <PageHeader title="WhatsApp or phone order" crumbs={[{ href: '/admin/orders', label: 'Orders' }]} />
      <NewWhatsAppOrder variants={variants} fabrics={fabrics} initialReference={(ref ?? '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 40)} />
    </div>
  )
}
