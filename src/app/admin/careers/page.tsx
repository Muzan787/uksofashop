import type { Metadata } from 'next'
// src/app/admin/careers/page.tsx
//
// Admin -> Job applications: everything sent from /careers, one card each,
// newest first, with a Male / Female filter because the two openings are one
// of each. A card opens the application (./[id]/page.tsx). No hiring stages
// (his call, 8 Dec): read, message, note, delete.
//
// Reads through the admin's own session: the "admin can read job
// applications" policy lets admins see every row, and nobody else any.
import Link from 'next/link'
import { AlertCircle, Briefcase, CheckCircle2, ChevronRight, ExternalLink, StickyNote } from 'lucide-react'
import { createClient } from '@/utils/supabase/server'
import { PageHeader, Pill } from '@/components/Admin/ui/AdminUi'
import { JOB } from '@/constants/careers'
import { dualTimeText } from '@/utils/adminTime'
import {
  englishLabel, formatDay, genderLabel, listHref, newApplicationsSince, readGender, type GenderFilter,
} from '@/utils/careersAdmin'

export const metadata: Metadata = { title: 'Job applications' }
export const dynamic = 'force-dynamic'

type SearchParams = Promise<{ gender?: string; done?: string; error?: string }>

const GENDER_FILTERS: { value: GenderFilter; label: string }[] = [
  { value: 'all', label: 'Everyone' },
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
]

export default async function AdminCareersPage(props: { searchParams: SearchParams }) {
  const sp = await props.searchParams
  const gender = readGender(sp.gender)
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('job_applications')
    .select('id, created_at, full_name, gender, city, english_level, experience, earliest_start_date, admin_note')
    .order('created_at', { ascending: false })
    .limit(1000)
  const rows = data ?? []

  const counts: Record<GenderFilter, number> = {
    all: rows.length,
    male: rows.filter(r => r.gender === 'male').length,
    female: rows.filter(r => r.gender === 'female').length,
  }
  const shown = gender === 'all' ? rows : rows.filter(r => r.gender === gender)
  const since = Date.parse(newApplicationsSince())

  return (
    <div className="mx-auto max-w-4xl space-y-5 animate-in fade-in duration-500 lg:space-y-6">
      <PageHeader
        title="Job applications"
        lead={<>For the {JOB.title} role. {JOB.openings}</>}
        actions={
          <a href="/careers" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-sm border border-calico-300 bg-white px-3 text-sm font-semibold text-ink-700 no-underline transition hover:border-ink-500">
            Careers page <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        }
      />

      {sp.done === 'deleted' && (
        <p role="status" className="m-0 flex items-center gap-2 rounded-md border border-green-200 bg-green-50 p-3 text-sm font-semibold text-green-900">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" /> Deleted.
        </p>
      )}
      {(sp.error || error) && (
        <div role="alert" className="flex items-start gap-3 rounded-sm border border-red-200 bg-red-50 p-4 text-red-700">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <p className="m-0 text-sm font-semibold">{error ? `Could not load applications: ${error.message}` : "That didn't work. Try again."}</p>
        </div>
      )}

      <nav aria-label="Filter applications">
        <div role="group" aria-label="Gender" className="inline-flex overflow-hidden rounded-sm border border-calico-300 bg-white">
          {GENDER_FILTERS.map(g => {
            const active = gender === g.value
            return (
              <Link
                key={g.value}
                href={listHref(g.value)}
                aria-current={active ? 'true' : undefined}
                className={`inline-flex min-h-11 items-center gap-1.5 border-r border-calico-300 px-3 text-sm font-semibold no-underline last:border-r-0 sm:px-4 ${
                  active ? 'bg-ink-900 text-white' : 'text-ink-700 hover:bg-calico-50'
                }`}
              >
                {g.label} <span className={`tabular-nums ${active ? 'text-calico-300' : 'text-ink-500'}`}>{counts[g.value]}</span>
              </Link>
            )
          })}
        </div>
      </nav>

      {shown.length > 0 ? (
        <ul className="m-0 grid list-none gap-3 p-0">
          {shown.map(a => (
            <li key={a.id}>
              <Link
                href={`/admin/careers/${a.id}`}
                className="flex items-center gap-3 rounded-md border border-calico-300 bg-white p-4 text-ink-900 no-underline shadow-sm transition hover:border-ink-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ember-700 sm:p-5"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="text-base font-bold">{a.full_name}</span>
                    {Date.parse(a.created_at) >= since && <Pill tone="attention">New</Pill>}
                    {a.admin_note && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink-500">
                        <StickyNote className="h-3.5 w-3.5" aria-hidden="true" /> Note
                      </span>
                    )}
                  </div>
                  <p className="m-0 text-sm text-ink-700">
                    {genderLabel(a.gender)} · {a.city} · English: {englishLabel(a.english_level)}
                  </p>
                  <p className="m-0 line-clamp-2 text-sm text-ink-500">{a.experience}</p>
                  <p className="m-0 text-xs text-ink-500">
                    Applied {dualTimeText(a.created_at)}
                    <span className="block sm:inline"><span className="hidden sm:inline"> · </span>Can start {formatDay(a.earliest_start_date)}</span>
                  </p>
                </div>
                <ChevronRight className="h-5 w-5 shrink-0 text-ink-500" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      ) : !error && (
        <div className="flex flex-col items-center justify-center rounded-lg border border-calico-300 bg-white px-4 py-14 text-center shadow-sm">
          <Briefcase className="mb-3 h-10 w-10 text-calico-300" aria-hidden="true" />
          <p className="m-0 max-w-sm text-ink-500">
            {gender === 'all' ? 'No applications yet. They arrive here from the careers page.' : `No ${gender} applicants yet.`}
          </p>
        </div>
      )}
    </div>
  )
}
