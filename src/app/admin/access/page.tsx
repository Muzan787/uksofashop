import type { Metadata } from 'next'
// src/app/admin/access/page.tsx
//
// Admin -> Website access: the switch that opens the shop in the UK and
// Ireland only, and the list of devices that can see all of it from anywhere
// else. src/proxy.ts does the turning away; the exceptions it makes are in
// src/utils/geo/siteAccess.ts.
import { cookies, headers } from 'next/headers'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import { createClient } from '@/utils/supabase/server'
import { PageHeader, Panel, Pill } from '@/components/Admin/ui/AdminUi'
import ConfirmSubmit from '@/components/Admin/ConfirmSubmit'
import { allowDevice, allowThisDevice, removeDevice, setUkIrelandOnly } from '@/app/actions/site-access'
import { dualTimeText } from '@/utils/adminTime'
import { DEVICE_COOKIE, DEVICE_NAME_MAX, deviceCode, guessDeviceName, isDeviceToken, showDeviceCode } from '@/utils/geo/siteAccess'
import { visitorWhereabouts } from '@/utils/geo/ukIe'

export const metadata: Metadata = { title: 'Website access' }
export const dynamic = 'force-dynamic'

const DONE: Record<string, string> = {
  on: 'On. The shop now opens in the UK and Ireland only. It can take half a minute.',
  off: 'Off. The shop opens everywhere. It can take half a minute.',
  allowed: 'Allowed. That device can see the whole website. It can take half a minute.',
  removed: 'Removed.',
}

const ERRORS: Record<string, string> = {
  code: "That isn't a device code. It is eight letters and numbers, like 7KQ4-M2XB.",
  name: 'Give the device a name.',
  failed: "That didn't work. Try again.",
}

const INPUT = 'min-h-12 w-full rounded-md border border-calico-300 bg-white px-3 text-base text-ink-900 placeholder:text-ink-500'
const LABEL = 'mb-1 block text-sm font-semibold text-ink-700'
const PRIMARY = 'min-h-12 w-full rounded-sm bg-ink-900 px-5 text-base font-bold text-white transition hover:bg-black disabled:opacity-60 sm:w-auto'
const SECONDARY = 'min-h-11 rounded-sm border border-calico-300 bg-white px-4 text-sm font-semibold text-ink-700 transition hover:border-ink-500 disabled:opacity-60'

type SearchParams = Promise<{ done?: string; error?: string }>

export default async function AdminAccessPage(props: { searchParams: SearchParams }) {
  const sp = await props.searchParams
  const supabase = await createClient()
  const [setting, list, store, requestHeaders] = await Promise.all([
    supabase.from('site_access').select('uk_ireland_only').maybeSingle(),
    supabase.from('allowed_devices').select('id, code, name, created_at').order('created_at', { ascending: false }),
    cookies(),
    headers(),
  ])

  const loadFailed = Boolean(setting.error || list.error || !setting.data)
  const on = setting.data?.uk_ireland_only === true
  const devices = list.data ?? []

  const token = store.get(DEVICE_COOKIE)?.value
  const myCode = isDeviceToken(token) ? deviceCode(token) : null
  const mine = devices.find(d => d.code === myCode)
  const abroad = visitorWhereabouts(requestHeaders) === 'outside'

  const done = sp.done ? DONE[sp.done] : undefined
  const problem = loadFailed
    ? "Couldn't load this page. The shop is open everywhere until this is fixed."
    : sp.error ? ERRORS[sp.error] ?? ERRORS.failed : undefined

  return (
    <div className="mx-auto max-w-3xl space-y-5 animate-in fade-in duration-500 lg:space-y-6">
      <PageHeader title="Website access" lead="Where the shop can be opened, and the devices that can see it from anywhere." />

      {done && !problem && (
        <p role="status" className="m-0 flex items-center gap-2 rounded-md border border-green-200 bg-green-50 p-3 text-sm font-semibold text-green-900">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" /> {done}
        </p>
      )}
      {problem && (
        <div role="alert" className="flex items-start gap-3 rounded-sm border border-red-200 bg-red-50 p-4 text-red-700">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <p className="m-0 text-sm font-semibold">{problem}</p>
        </div>
      )}

      {!loadFailed && (
        <>
          <Panel title="UK and Ireland only" aside={<Pill tone={on ? 'good' : 'quiet'}>{on ? 'On' : 'Off'}</Pill>}>
            <p className="m-0 text-sm leading-relaxed text-ink-700">
              {on
                ? 'Only people in the UK and Ireland can open the shop. Anyone else sees a page with a WhatsApp button. Admin and Careers still open everywhere.'
                : 'Anyone in the world can open the shop right now.'}
            </p>
            <form action={setUkIrelandOnly} className="mt-4">
              <input type="hidden" name="on" value={on ? 'no' : 'yes'} />
              <ConfirmSubmit
                className={on ? SECONDARY : PRIMARY}
                question={on
                  ? 'Open the shop to the whole world again?'
                  : mine || !abroad
                    ? 'Close the shop to everyone outside the UK and Ireland, apart from the devices on your list?'
                    : "Close the shop to everyone outside the UK and Ireland? This device isn't allowed yet, so you won't see the shop on it either. Admin will still open."}
              >
                {on ? 'Turn off' : 'Turn on'}
              </ConfirmSubmit>
            </form>
          </Panel>

          <Panel title="This device" id="this-device" aside={<Pill tone={mine ? 'good' : 'quiet'}>{mine ? 'Allowed' : 'Not allowed'}</Pill>}>
            <p className="m-0 text-sm leading-relaxed text-ink-700">
              {mine
                ? <>This one is on the list as <strong>{mine.name}</strong>. It can see the whole website from anywhere.</>
                : abroad
                  ? "You're outside the UK and Ireland. Allow this device to see the whole website on it."
                  : "You're in the UK or Ireland, so the shop opens here anyway. Allow this device if you'll use it abroad."}
            </p>
            {!mine && (
              <form action={allowThisDevice} className="mt-4 space-y-3">
                <div>
                  <label htmlFor="this-name" className={LABEL}>Name</label>
                  <input id="this-name" name="name" required maxLength={DEVICE_NAME_MAX} defaultValue={guessDeviceName(requestHeaders.get('user-agent'))} className={INPUT} />
                </div>
                <ConfirmSubmit className={PRIMARY}>Allow this device</ConfirmSubmit>
              </form>
            )}
          </Panel>

          <Panel title="Allow another device" id="another-device">
            <p className="m-0 text-sm leading-relaxed text-ink-700">
              Open the shop on that device. The page it shows has a device code at the bottom. Type the code here.
            </p>
            <form action={allowDevice} className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="device-code" className={LABEL}>Device code</label>
                  <input id="device-code" name="code" required maxLength={12} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="7KQ4-M2XB" className={`${INPUT} uppercase`} />
                </div>
                <div>
                  <label htmlFor="device-name" className={LABEL}>Whose is it?</label>
                  <input id="device-name" name="name" required maxLength={DEVICE_NAME_MAX} autoComplete="off" className={INPUT} />
                </div>
              </div>
              <ConfirmSubmit className={PRIMARY}>Allow device</ConfirmSubmit>
            </form>
          </Panel>

          <Panel title="Allowed devices" id="allowed-devices" aside={<span className="text-sm font-semibold tabular-nums text-ink-500">{devices.length}</span>}>
            {devices.length === 0 ? (
              <p className="m-0 text-sm text-ink-500">None yet.</p>
            ) : (
              <ul className="m-0 list-none divide-y divide-calico-300/70 p-0">
                {devices.map(d => (
                  <li key={d.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0 space-y-1">
                      <p className="m-0 flex flex-wrap items-center gap-2 text-base font-semibold text-ink-900">
                        <span className="break-words">{d.name}</span>
                        {d.code === myCode && <Pill tone="info">This device</Pill>}
                      </p>
                      <p className="m-0 text-xs text-ink-500">
                        {showDeviceCode(d.code)} · Added {dualTimeText(d.created_at)}
                      </p>
                    </div>
                    <form action={removeDevice} className="shrink-0">
                      <input type="hidden" name="id" value={d.id} />
                      <ConfirmSubmit className={SECONDARY} question={`Remove ${d.name}? It won't be able to see the shop outside the UK and Ireland.`}>Remove</ConfirmSubmit>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            <p className="m-0 mt-4 text-xs leading-relaxed text-ink-500">
              Each browser counts as its own device, so Chrome and Safari on one phone are two. Clearing a browser&apos;s cookies means allowing it again.
            </p>
          </Panel>
        </>
      )}
    </div>
  )
}
