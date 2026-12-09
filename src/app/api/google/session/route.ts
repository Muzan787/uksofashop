import { NextResponse } from 'next/server'
import { cookies, headers } from 'next/headers'
import { z } from 'zod'
import { createUntypedAdminClient } from '@/utils/supabase/admin'
import { callerKey, rateLimit } from '@/utils/rateLimit'
import { isProductionRequestHost, isServerTrackingEnabled } from '@/utils/trackingEnv'
import { isExcludedRequest } from '@/utils/trackingExclusion'
import { GOOGLE_GTM_ENABLED } from '@/utils/googleMeasurement'
import { GA_ID } from '@/utils/consentMode'
import { googleSessionId, sessionCaptureDecision } from '@/utils/googleSession'
import { clientIdFromGaCookie } from '@/utils/ga4Server'

/**
 * Run 16: fill the GA4 session on the visitor's latest consent receipt.
 * Same guards as /api/google/consent. Body carries only the reason; every
 * identifier is read from first-party cookies here. Idempotent: the update is
 * conditional on ga_session_id IS NULL.
 */
const schema = z.object({ reason: z.enum(['retry_4s', 'retry_10s', 'checkout', 'order']) }).strict()

export async function POST(req: Request) {
  const done = (status = 204) => new NextResponse(null, { status })
  const json = (captured: boolean) => NextResponse.json({ captured })
  if (!GOOGLE_GTM_ENABLED || !isServerTrackingEnabled()) return done()
  const h = await headers()
  const originHost = (() => { const o = h.get('origin'); if (!o) return null; try { return new URL(o).host } catch { return null } })()
  if (!isProductionRequestHost(h.get('host')) || !isProductionRequestHost(originHost)) return done(403)
  if (await isExcludedRequest()) return done()
  if (!rateLimit(callerKey(h, 'google-session'), 20, 60_000).ok) return done(429)
  if (Number(h.get('content-length') || 0) > 256) return done(413)
  let raw: unknown
  try { raw = await req.json() } catch { return done(400) }
  if (!schema.safeParse(raw).success) return done(400)

  const jar = await cookies()
  const receiptId = z.string().uuid().safeParse(jar.get('ukss_google_consent_receipt')?.value)
  if (!receiptId.success) return json(false)
  const db = createUntypedAdminClient()
  const { data: receipt, error } = await db.from('google_consent_receipts')
    .select('analytics_storage,ad_user_data,reason,ga_session_id').eq('id', receiptId.data).maybeSingle()
  if (error) return done(503)
  const gaSession = googleSessionId(jar.get('_ga_' + GA_ID.slice(2))?.value)
  const gaClient = clientIdFromGaCookie(jar.get('_ga')?.value)
  const outcome = sessionCaptureDecision(receipt, gaSession, gaClient)
  if (outcome === 'already') return json(true)
  if (outcome !== 'store') return json(false)
  const { error: upd } = await db.from('google_consent_receipts')
    .update({ ga_session_id: gaSession, ga_session_client_id: gaClient })
    .eq('id', receiptId.data).is('ga_session_id', null)
  if (upd) return done(503)
  return json(true)
}
