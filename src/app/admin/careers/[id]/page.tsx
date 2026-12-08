import type { Metadata } from 'next'
// src/app/admin/careers/[id]/page.tsx
//
// One application: everything the applicant sent, a button to message them
// on WhatsApp, a private note, and Delete. "Next application" walks the list
// in its own order (newest first) without going back to it each time.
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, Trash2 } from 'lucide-react'
import { createClient } from '@/utils/supabase/server'
import { Panel } from '@/components/Admin/ui/AdminUi'
import ConfirmSubmit from '@/components/Admin/ConfirmSubmit'
import CopyTextButton from '@/components/Admin/CopyTextButton'
import { WhatsAppMark } from '@/app/admin/orders/OrderBits'
import { deleteApplication, saveApplicationNote } from '@/app/actions/careers-admin'
import { WRITING_TEST_MESSAGE } from '@/utils/careers'
import { dualTimeText } from '@/utils/adminTime'
import {
  NOTE_MAX, applicantChatLink, applicationAsText, englishLabel, formatDay, formatWhatsAppNumber, genderLabel,
} from '@/utils/careersAdmin'

export const metadata: Metadata = { title: 'Job application' }
export const dynamic = 'force-dynamic'

type Params = Promise<{ id: string }>
type SearchParams = Promise<{ done?: string; error?: string }>

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function AdminApplicationPage(props: { params: Params; searchParams: SearchParams }) {
  const { id } = await props.params
  const sp = await props.searchParams
  if (!UUID.test(id)) notFound()

  const supabase = await createClient()
  const { data: a } = await supabase
    .from('job_applications')
    .select('id, created_at, full_name, gender, whatsapp_number, city, education, english_level, experience, writing_test_reply, earliest_start_date, admin_note')
    .eq('id', id)
    .maybeSingle()
  if (!a) notFound()

  // The one below this in the list (newest first): the next older application.
  const { data: older } = await supabase
    .from('job_applications')
    .select('id')
    .lt('created_at', a.created_at)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  const chat = applicantChatLink(a.whatsapp_number, a.full_name)
  const firstName = a.full_name.trim().split(/\s+/)[0]
  const replyLength = a.writing_test_reply.trim().length

  const facts: { label: string; value: string }[] = [
    { label: 'Gender', value: genderLabel(a.gender) },
    { label: 'WhatsApp', value: formatWhatsAppNumber(a.whatsapp_number) },
    { label: 'City', value: a.city },
    { label: 'Education', value: a.education || 'Not given' },
    { label: 'English', value: englishLabel(a.english_level) },
    { label: 'Can start', value: formatDay(a.earliest_start_date) },
  ]

  return (
    <div className="mx-auto max-w-3xl space-y-5 animate-in fade-in duration-500 lg:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/admin/careers" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-ink-700 no-underline hover:text-ink-900">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Job applications
        </Link>
        {older && (
          <Link href={`/admin/careers/${older.id}`} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-ink-700 no-underline hover:text-ink-900">
            Next application <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      </div>

      <header className="space-y-1">
        <h1 className="m-0 text-2xl font-bold tracking-tight text-ink-900 lg:text-3xl">{a.full_name}</h1>
        <p className="m-0 text-sm text-ink-500">
          {genderLabel(a.gender)} · {a.city} · Applied {dualTimeText(a.created_at)}
        </p>
      </header>

      {sp.done === 'note' && (
        <p role="status" className="m-0 flex items-center gap-2 rounded-md border border-green-200 bg-green-50 p-3 text-sm font-semibold text-green-900">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" /> Note saved.
        </p>
      )}
      {sp.error && (
        <div role="alert" className="flex items-start gap-3 rounded-sm border border-red-200 bg-red-50 p-4 text-red-700">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <p className="m-0 text-sm font-semibold">
            {sp.error === 'note' ? `The note is too long. Keep it under ${NOTE_MAX} characters.` : "That didn't save. Try again."}
          </p>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {chat && (
          <a
            href={chat}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-sm bg-[#25D366]/10 px-4 text-sm font-bold text-[#128C7E] no-underline transition hover:bg-[#25D366]/20 sm:w-auto"
          >
            <WhatsAppMark /> Message on WhatsApp
          </a>
        )}
        <CopyTextButton text={formatWhatsAppNumber(a.whatsapp_number)} label="Copy number" />
        <CopyTextButton text={applicationAsText(a)} label="Copy application" />
      </div>

      <Panel title="About them">
        <dl className="m-0 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          {facts.map(f => (
            <div key={f.label} className="min-w-0">
              <dt className="text-[11px] font-bold uppercase tracking-wider text-ink-500">{f.label}</dt>
              <dd className="m-0 mt-0.5 break-words text-base text-ink-900">{f.value}</dd>
            </div>
          ))}
        </dl>
      </Panel>

      <Panel title="Experience">
        <p className="m-0 whitespace-pre-line break-words text-base leading-relaxed text-ink-700">{a.experience}</p>
      </Panel>

      <Panel title="Writing test" aside={<span className="text-xs tabular-nums text-ink-500">{replyLength} characters</span>}>
        <div className="space-y-3">
          <div>
            <p className="m-0 mb-1 text-xs font-semibold text-ink-500">The customer wrote</p>
            <p className="m-0 max-w-[85%] rounded-md rounded-tl-none bg-calico-100 px-4 py-3 text-base text-ink-900">{WRITING_TEST_MESSAGE}</p>
          </div>
          <div className="flex flex-col items-end">
            <p className="m-0 mb-1 text-xs font-semibold text-ink-500">{firstName} replied</p>
            <p className="m-0 max-w-[85%] whitespace-pre-line break-words rounded-md rounded-tr-none bg-[#dcf8c6] px-4 py-3 text-base text-ink-900">{a.writing_test_reply}</p>
          </div>
        </div>
      </Panel>

      <Panel title="Your note">
        <form action={saveApplicationNote} className="space-y-3">
          <input type="hidden" name="id" value={a.id} />
          <label htmlFor="note" className="block text-sm text-ink-500">
            Only admins see this. What you thought, what was agreed, when you called.
          </label>
          <textarea
            id="note"
            name="note"
            rows={4}
            maxLength={NOTE_MAX}
            defaultValue={a.admin_note ?? ''}
            className="block w-full rounded-sm border border-calico-300 bg-white px-3 py-2.5 text-base text-ink-900 focus:border-ink-500 focus:outline-none"
          />
          <ConfirmSubmit className="inline-flex min-h-11 items-center justify-center rounded-sm bg-ink-900 px-5 text-sm font-bold text-white transition hover:bg-ink-700 active:scale-95 disabled:opacity-60">
            Save note
          </ConfirmSubmit>
        </form>
      </Panel>

      <form action={deleteApplication} className="border-t border-calico-300 pt-5">
        <input type="hidden" name="id" value={a.id} />
        <ConfirmSubmit
          question={`Delete ${a.full_name}'s application for good? This cannot be undone.`}
          className="inline-flex min-h-11 items-center gap-2 rounded-sm bg-red-50 px-4 text-sm font-bold text-red-700 transition hover:bg-red-100 disabled:opacity-60"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete application
        </ConfirmSubmit>
      </form>
    </div>
  )
}
