'use server'
// src/app/actions/careers.ts
//
// Receives a job application from /careers and stores it in
// public.job_applications.
//
// Written with the PUBLIC anon key, not the service role: the table's RLS
// policy lets anon insert an application and nothing else, so this action
// holds no more power than any visitor already has. The checks here (honeypot,
// rate limit, validation) are for the form; the table's own CHECK constraints
// are what stop a post that skips the form.

import { headers } from 'next/headers'
import { rateLimit, callerKey } from '@/utils/rateLimit'
import { createPublicClient } from '@/utils/supabase/public'
import { HONEYPOT_FIELD, toRow, validateApplication, type FieldErrors } from '@/utils/careers'

export type ApplicationResult =
  | { ok: true }
  | { ok: false; error: string; fieldErrors?: FieldErrors }

export async function submitJobApplication(input: unknown): Promise<ApplicationResult> {
  // Filled in = a bot. Told it worked, because telling it otherwise only
  // teaches it to leave the field alone next time.
  const trap = (input as Record<string, unknown> | null)?.[HONEYPOT_FIELD]
  if (typeof trap === 'string' && trap.trim()) return { ok: true }

  const result = validateApplication(input)
  if (!result.ok) {
    return {
      ok: false,
      error: 'Some answers need another look - they are marked below.',
      fieldErrors: result.errors,
    }
  }

  // After validation, so a typo the server catches does not use up a try.
  // Three a quarter of an hour per connection: plenty for someone correcting
  // an application, little use to a loop.
  const limit = rateLimit(callerKey(await headers(), 'careers'), 3, 15 * 60 * 1000)
  if (!limit.ok) {
    const minutes = Math.max(1, Math.ceil(limit.retryAfter / 60))
    return {
      ok: false,
      error: `We have already received applications from you. Please wait about ${minutes} minute${minutes === 1 ? '' : 's'} before sending another.`,
    }
  }

  // No .select() after the insert: anon has no SELECT on this table, and
  // asking for the row back would turn a successful insert into an error.
  const { error } = await createPublicClient().from('job_applications').insert(toRow(result.data))
  if (error) {
    console.error('Job application not stored:', error.code, error.message)
    return {
      ok: false,
      error: 'Sorry, your application did not go through. Please try again in a minute.',
    }
  }

  return { ok: true }
}
