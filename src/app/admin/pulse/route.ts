// src/app/admin/pulse/route.ts
//
// The numbers beside the admin's menu: what is waiting on each page, and the
// newest order. Read by the shell every minute and a half, so the open-job
// count (the same one the Workstation shows) is worked out at most every 20
// seconds however many tabs are open. Admins only; no phone, email or address.
import { NextResponse } from 'next/server'
import { isAdmin } from '@/utils/auth'
import { newApplicationsSince } from '@/utils/careersAdmin'
import { shortCode } from '@/app/admin/orders/OrderBits'
import { createClient } from '@/utils/supabase/server'
import { loadWorkstation } from '@/utils/workstation'

export const dynamic = 'force-dynamic'

let jobs: { at: number; open: number | null; review: number } | null = null

async function openJobs() {
  if (jobs && Date.now() - jobs.at < 20_000) return jobs
  try {
    const { items } = await loadWorkstation()
    jobs = { at: Date.now(), open: items.filter(i => i.group !== 'completed').length, review: items.filter(i => i.type === 'source_review' && i.group !== 'completed').length }
  } catch {
    jobs = { at: Date.now(), open: null, review: 0 }
  }
  return jobs
}

export async function GET() {
  if (!await isAdmin()) return new NextResponse(null, { status: 403 })
  const db = await createClient()
  const head = { count: 'exact' as const, head: true }
  const [waiting, samples, messages, reminders, reviews, applications, latest, open] = await Promise.all([
    db.from('orders').select('id', head).eq('is_test', false).eq('status', 'pending_cod'),
    db.from('swatch_requests').select('id', head).eq('status', 'pending'),
    db.from('contact_messages').select('id', head).eq('status', 'new'),
    db.from('checkout_recovery_leads').select('id', head).eq('status', 'active').eq('data_class', 'production_real'),
    db.from('reviews').select('id', head).eq('is_approved', false),
    db.from('job_applications').select('id', head).gte('created_at', newApplicationsSince()),
    db.from('orders').select('id, customer_name').eq('is_test', false).order('created_at', { ascending: false }).limit(1).maybeSingle(),
    openJobs(),
  ])
  return NextResponse.json({
    counts: {
      '/admin/orders': waiting.count ?? 0,
      '/admin/leads': (samples.count ?? 0) + (messages.count ?? 0) + (reminders.count ?? 0),
      '/admin/reviews': reviews.count ?? 0,
      '/admin/careers': applications.count ?? 0,
      '/admin/workstation': open.open ?? 0,
      '/admin/source-review': open.review,
    },
    todo: open.open,
    latest: latest.data ? { id: latest.data.id, code: `#${shortCode(latest.data.id)}`, name: latest.data.customer_name.trim().split(/\s+/)[0] ?? 'a customer' } : null,
  }, { headers: { 'Cache-Control': 'private, no-store' } })
}
