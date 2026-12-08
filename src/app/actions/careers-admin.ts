// src/app/actions/careers-admin.ts
'use server'

// Admin -> Job applications: keep a private note on an application, or
// delete it. Each one checks the caller is an admin, then writes through the
// admin's own session, so the table's policies
// (20261208173612_job_applications_admin.sql) check it again. Only the note
// can be changed - what the applicant sent is never edited.
//
// Each redirects back with ?done= or ?error=, the way Reviews does: these are
// plain form posts, and the page says what happened.

import { z } from 'zod'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { requireAdmin } from '@/utils/auth'
import { NOTE_MAX } from '@/utils/careersAdmin'

const id = z.string().uuid()
const note = z.string().max(NOTE_MAX)

function refresh(applicationId?: string) {
  revalidatePath('/admin/careers')
  if (applicationId) revalidatePath(`/admin/careers/${applicationId}`)
  // Home's "Waiting for you" and the More page count recent applications.
  revalidatePath('/admin')
  revalidatePath('/admin/more')
}

/** Saves the private note. An empty box clears it. */
export async function saveApplicationNote(formData: FormData) {
  await requireAdmin()
  const appId = id.safeParse(formData.get('id'))
  if (!appId.success) redirect('/admin/careers?error=failed')
  const text = note.safeParse(String(formData.get('note') ?? '').trim())
  if (!text.success) redirect(`/admin/careers/${appId.data}?error=note`)

  const supabase = await createClient()
  const { error } = await supabase
    .from('job_applications')
    .update({ admin_note: text.data || null })
    .eq('id', appId.data)
  if (error) redirect(`/admin/careers/${appId.data}?error=failed`)

  refresh(appId.data)
  redirect(`/admin/careers/${appId.data}?done=note`)
}

/** Deletes an application for good. The page asks first. */
export async function deleteApplication(formData: FormData) {
  await requireAdmin()
  const appId = id.safeParse(formData.get('id'))
  if (!appId.success) redirect('/admin/careers?error=failed')

  const supabase = await createClient()
  const { error } = await supabase.from('job_applications').delete().eq('id', appId.data)
  if (error) redirect(`/admin/careers/${appId.data}?error=failed`)

  refresh()
  redirect('/admin/careers?done=deleted')
}
