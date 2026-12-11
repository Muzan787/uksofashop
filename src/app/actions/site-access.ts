// src/app/actions/site-access.ts
'use server'

// Admin -> Website access: the UK and Ireland switch, and the devices let in
// from anywhere else. Each checks the caller is an admin, then writes through
// the admin's own session, so the tables' policies
// (20261211163648_site_access.sql) check it again. Each redirects back with
// ?done= or ?error= and the page says what happened.

import { z } from 'zod'
import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { requireAdmin } from '@/utils/auth'
import {
  DEVICE_COOKIE, DEVICE_COOKIE_OPTIONS, DEVICE_NAME_MAX, deviceCode, isDeviceToken, newDeviceToken, readDeviceCode,
} from '@/utils/geo/siteAccess'

const PAGE = '/admin/access'
const deviceName = z.string().trim().min(1).max(DEVICE_NAME_MAX)

function back(result: string): never {
  revalidatePath(PAGE)
  redirect(`${PAGE}?${result}`)
}

/** Adds a device, or renames it if it is already on the list. */
async function saveDevice(code: string, name: string): Promise<boolean> {
  const supabase = await createClient()
  const { error } = await supabase.from('allowed_devices').insert({ code, name })
  if (error?.code !== '23505') return !error
  const renamed = await supabase.from('allowed_devices').update({ name }).eq('code', code)
  return !renamed.error
}

/** Turns the UK and Ireland restriction on or off. */
export async function setUkIrelandOnly(formData: FormData) {
  await requireAdmin()
  const on = formData.get('on') === 'yes'
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('site_access')
    .update({ uk_ireland_only: on, updated_at: new Date().toISOString() })
    .eq('id', true)
    .select('id')
  if (error || !data?.length) back('error=failed')
  back(on ? 'done=on' : 'done=off')
}

/** Lets the browser this was pressed in see the whole website. */
export async function allowThisDevice(formData: FormData) {
  await requireAdmin()
  const name = deviceName.safeParse(formData.get('name'))
  if (!name.success) back('error=name')

  const store = await cookies()
  const existing = store.get(DEVICE_COOKIE)?.value
  const token = isDeviceToken(existing) ? existing : newDeviceToken()
  store.set(DEVICE_COOKIE, token, DEVICE_COOKIE_OPTIONS)
  if (!(await saveDevice(deviceCode(token), name.data))) back('error=failed')
  back('done=allowed')
}

/** Lets another device in, by the code its blocked page shows. */
export async function allowDevice(formData: FormData) {
  await requireAdmin()
  const code = readDeviceCode(formData.get('code'))
  if (!code) back('error=code')
  const name = deviceName.safeParse(formData.get('name'))
  if (!name.success) back('error=name')
  if (!(await saveDevice(code, name.data))) back('error=failed')
  back('done=allowed')
}

/** Takes a device off the list. */
export async function removeDevice(formData: FormData) {
  await requireAdmin()
  const id = z.string().uuid().safeParse(formData.get('id'))
  if (!id.success) back('error=failed')
  const supabase = await createClient()
  const { error } = await supabase.from('allowed_devices').delete().eq('id', id.data)
  if (error) back('error=failed')
  back('done=removed')
}
