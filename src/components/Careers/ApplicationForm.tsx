'use client'
// src/components/Careers/ApplicationForm.tsx
//
// The application form on /careers. Checks every answer in the browser with
// the same rules the server runs (src/utils/careers.ts), so mistakes are
// pointed at before anything is sent, then posts to submitJobApplication.

import { useRef, useState, useSyncExternalStore } from 'react'
import { AlertCircle, CheckCircle } from 'lucide-react'
import Field, { SubmitButton } from '@/components/UI/Field'
import { submitJobApplication } from '@/app/actions/careers'
import {
  BACKUP_POWER,
  DEVICES,
  ENGLISH_LEVELS,
  HONEYPOT_FIELD,
  INTERNET_TYPES,
  LIMITS,
  SHIFTS,
  WRITING_TEST_MESSAGE,
  addDays,
  londonToday,
  validateApplication,
  type ApplicationField,
  type ApplicationInput,
  type FieldErrors,
} from '@/utils/careers'

const EMPTY: ApplicationInput = {
  fullName: '',
  whatsapp: '',
  city: '',
  education: '',
  englishLevel: '',
  experience: '',
  shifts: [],
  device: '',
  internetType: '',
  backupPower: '',
  writingTest: '',
  expectedSalary: '',
  startDate: '',
}

/** Page order, so the first mistake focused is the highest one on screen. */
const ORDER: ApplicationField[] = [
  'fullName', 'whatsapp', 'city', 'education', 'englishLevel', 'experience', 'shifts',
  'device', 'internetType', 'backupPower', 'writingTest', 'expectedSalary', 'startDate',
]

const noSubscribe = () => () => {}

export default function ApplicationForm() {
  const [values, setValues] = useState<ApplicationInput>(EMPTY)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [banner, setBanner] = useState('')
  const [pending, setPending] = useState(false)
  const [sent, setSent] = useState<{ name: string; whatsapp: string } | null>(null)
  const form = useRef<HTMLFormElement>(null)
  const thanks = useRef<HTMLHeadingElement>(null)
  const trap = useRef<HTMLInputElement>(null)

  // Today in London, read in the browser only. The page is built ahead of
  // time, so a date worked out on the server would be the build date.
  const today = useSyncExternalStore(noSubscribe, () => londonToday(), () => undefined)

  function set<K extends ApplicationField>(field: K, value: ApplicationInput[K]) {
    setValues(v => ({ ...v, [field]: value }))
    if (errors[field]) setErrors(e => ({ ...e, [field]: undefined }))
  }

  function toggleShift(shift: string) {
    set('shifts', values.shifts.includes(shift)
      ? values.shifts.filter(s => s !== shift)
      : [...values.shifts, shift])
  }

  function focusFirst(found: FieldErrors) {
    const first = ORDER.find(f => found[f])
    if (!first) return
    // After the errors have rendered: a Field remounts its input when its
    // error changes, so focusing straight away would focus an input that is
    // about to be replaced.
    requestAnimationFrame(() => {
      const el = form.current?.querySelector<HTMLElement>(`[name="${first}"]`)
      el?.focus({ preventScroll: true })
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (pending) return
    setBanner('')

    const payload = { ...values, [HONEYPOT_FIELD]: trap.current?.value ?? '' }
    const checked = validateApplication(payload)
    if (!checked.ok) {
      setErrors(checked.errors)
      setBanner('Some answers need another look - they are marked below.')
      focusFirst(checked.errors)
      return
    }

    setPending(true)
    try {
      const res = await submitJobApplication(payload)
      if (res.ok) {
        setSent({ name: values.fullName.trim().split(/\s+/)[0], whatsapp: checked.data.whatsapp })
        requestAnimationFrame(() => {
          thanks.current?.focus({ preventScroll: true })
          thanks.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        })
        return
      }
      setBanner(res.error)
      if (res.fieldErrors) {
        setErrors(res.fieldErrors)
        focusFirst(res.fieldErrors)
      }
    } catch {
      setBanner('Sorry, your application did not go through. Please check your connection and try again.')
    } finally {
      setPending(false)
    }
  }

  if (sent) {
    return (
      <div className="px-2 py-10 text-center sm:py-14">
        <span className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-pill bg-ember-500/12">
          <CheckCircle aria-hidden="true" className="h-7 w-7 text-ember-700" />
        </span>
        <h3 ref={thanks} tabIndex={-1} className="m-0 font-display text-h3 font-semibold text-ink-900 outline-none">
          Thank you{sent.name ? `, ${sent.name}` : ''}!
        </h3>
        <p className="mx-auto mb-0 mt-3 max-w-[44ch] text-body-sm leading-relaxed text-ink-500">
          Your application has reached us. We read every one, and if you are shortlisted we will
          message you on WhatsApp at <span className="font-data font-semibold text-ink-900">{sent.whatsapp}</span>.
        </p>
        <p className="mx-auto mb-0 mt-3 max-w-[44ch] text-body-sm leading-relaxed text-ink-500">
          Please keep that number on WhatsApp so we can reach you.
        </p>
      </div>
    )
  }

  return (
    <form ref={form} onSubmit={onSubmit} noValidate className="flex flex-col gap-8">
      {/* Honeypot. Off-screen rather than display:none, which some bots
          check for; out of the tab order and hidden from screen readers. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor={HONEYPOT_FIELD}>Leave this empty</label>
        <input ref={trap} id={HONEYPOT_FIELD} name={HONEYPOT_FIELD} type="text" tabIndex={-1} autoComplete="off" />
      </div>

      {banner && (
        <div role="alert" className="flex items-start gap-2 rounded-sm border border-rust-200 bg-rust-50 px-4 py-3 text-caption text-rust-700">
          <AlertCircle aria-hidden="true" className="mt-px h-4 w-4 shrink-0" />
          {banner}
        </div>
      )}

      <Group title="About you">
        <Field label="Full name" name="fullName" required autoComplete="name"
          value={values.fullName} onChange={v => set('fullName', v)} error={errors.fullName}
          maxLength={LIMITS.fullName.max} />
        <Field label="WhatsApp number" name="whatsapp" type="tel" required autoComplete="tel" inputMode="tel"
          hint="With country code, e.g. +92 300 1234567"
          value={values.whatsapp} onChange={v => set('whatsapp', v)} error={errors.whatsapp} maxLength={24} />
        <Field label="City" name="city" required autoComplete="address-level2"
          value={values.city} onChange={v => set('city', v)} error={errors.city} maxLength={LIMITS.city.max} />
        <Field label="Education" name="education"
          hint="Optional - your highest qualification, e.g. BA English"
          value={values.education} onChange={v => set('education', v)} error={errors.education}
          maxLength={LIMITS.education.max} />
      </Group>

      <Group title="Your experience">
        <Choices legend="English level" name="englishLevel" type="radio" options={ENGLISH_LEVELS}
          selected={[values.englishLevel]} onPick={v => set('englishLevel', v)} error={errors.englishLevel}
          columns="grid-cols-3" />
        <Field label="Customer service or sales experience" name="experience" type="textarea" rows={3} required
          hint="Where, for how long, and what you did. A few lines is plenty."
          value={values.experience} onChange={v => set('experience', v)} error={errors.experience}
          maxLength={LIMITS.experience.max} />
      </Group>

      <Group title="Availability and setup">
        <Choices legend="Shifts available" hint="Pick every one you can work. All times are UK time."
          name="shifts" type="checkbox" options={SHIFTS}
          selected={values.shifts} onPick={toggleShift} error={errors.shifts} columns="grid-cols-2 sm:grid-cols-4" />

        <div className="flex flex-col gap-5 rounded-md border border-calico-300 bg-calico-100 p-4">
          <p className="m-0 text-body-sm font-semibold text-ink-900">
            Device and internet setup<span aria-hidden="true"> *</span>
          </p>
          <Choices legend="Device you will work on" name="device" type="radio" options={DEVICES}
            selected={[values.device]} onPick={v => set('device', v)} error={errors.device}
            columns="grid-cols-3" small />
          <Choices legend="Internet type" name="internetType" type="radio" options={INTERNET_TYPES}
            selected={[values.internetType]} onPick={v => set('internetType', v)} error={errors.internetType}
            columns="grid-cols-2 sm:grid-cols-4" small />
          <Choices legend="Do you have a UPS or backup power?" name="backupPower" type="radio" options={BACKUP_POWER}
            selected={[values.backupPower]} onPick={v => set('backupPower', v)} error={errors.backupPower}
            columns="grid-cols-2" small />
        </div>
      </Group>

      <Group title="Writing test">
        <p className="m-0 text-body-sm leading-relaxed text-ink-700">
          A customer sends this on WhatsApp. Type the reply you would send them, exactly as you
          would write it.
        </p>
        <figure className="m-0 rounded-md border border-calico-300 bg-calico-200/60 p-3 sm:p-4">
          <figcaption className="mb-2 font-data text-caption uppercase tracking-[0.12em] text-ink-500">
            Customer message
          </figcaption>
          <blockquote className="relative m-0 max-w-[85%] rounded-md rounded-tl-none bg-calico-50 px-4 py-3 text-body-sm leading-relaxed text-ink-900 shadow-e1">
            {WRITING_TEST_MESSAGE}
          </blockquote>
        </figure>
        <Field label="Your reply" name="writingTest" type="textarea" rows={5} required
          value={values.writingTest} onChange={v => set('writingTest', v)} error={errors.writingTest}
          maxLength={LIMITS.writingTest.max} />
      </Group>

      <Group title="Pay and start date">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Expected monthly salary (PKR)" name="expectedSalary" required inputMode="numeric"
            hint="Per month, in rupees, e.g. 60,000"
            value={values.expectedSalary} onChange={v => set('expectedSalary', v)} error={errors.expectedSalary}
            maxLength={16} />
          <Field label="Earliest start date" name="startDate" type="date" required
            min={today} max={today ? addDays(today, LIMITS.startDate.ahead) : undefined}
            value={values.startDate} onChange={v => set('startDate', v)} error={errors.startDate} />
        </div>
      </Group>

      <div className="flex flex-col gap-3">
        <SubmitButton idle="Send application" pending="Sending" state={pending ? 'pending' : 'idle'} />
        <p className="m-0 text-center text-caption text-ink-500">
          Fields marked * are required. We only use your answers to consider you for this role.
        </p>
      </div>
    </form>
  )
}

/** A titled run of questions. */
function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-5">
      <h3 className="m-0 flex items-center gap-2.5 font-data text-eyebrow font-bold uppercase tracking-[0.16em] text-ember-700">
        <span aria-hidden="true" className="block h-px w-5 bg-ember-500" />
        {title}
      </h3>
      {children}
    </section>
  )
}

/**
 * Tap-sized choices: radios for one answer, checkboxes for several. Each
 * option is its whole box, so the target is the box and not a 16px circle.
 */
function Choices({
  legend, hint, name, type, options, selected, onPick, error, columns, small = false,
}: {
  legend: string
  hint?: string
  name: ApplicationField
  type: 'radio' | 'checkbox'
  options: readonly { value: string; label: string }[]
  selected: string[]
  onPick: (value: string) => void
  error?: string
  columns: string
  /** A sub-question inside a group, so its legend is a step quieter. */
  small?: boolean
}) {
  const errorId = `${name}-error`
  const hintId = `${name}-hint`
  return (
    <fieldset
      className="m-0 min-w-0 border-0 p-0"
      aria-invalid={Boolean(error)}
      aria-describedby={error ? errorId : hint ? hintId : undefined}
    >
      <legend className={`mb-2 p-0 ${small ? 'text-caption font-semibold text-ink-700' : 'text-body-sm font-semibold text-ink-900'}`}>
        {legend}
        {!small && <span aria-hidden="true"> *</span>}
      </legend>
      <div className={`grid gap-2 ${columns}`}>
        {options.map(o => {
          const on = selected.includes(o.value)
          return (
            <label
              key={o.value}
              className={`flex min-h-12 cursor-pointer items-center gap-2.5 rounded-sm border px-3 py-2 text-body-sm transition-colors duration-swift ease-out-expo has-[:focus-visible]:shadow-[0_0_0_2px_var(--color-ember-700)] ${
                on
                  ? 'border-ember-700 bg-ember-50 font-semibold text-ink-900'
                  : error
                    ? 'border-rust-700 bg-calico-50 text-ink-700'
                    : 'border-calico-300 bg-calico-50 text-ink-700 hover:border-ink-400'
              }`}
            >
              <input
                type={type}
                // The field's own name, which is also how a mistake finds
                // its way back here to be focused.
                name={name}
                value={o.value}
                checked={on}
                onChange={() => onPick(o.value)}
                className="h-5 w-5 shrink-0 cursor-pointer accent-ember-500"
              />
              <span className="min-w-0">{o.label}</span>
            </label>
          )
        })}
      </div>
      {error ? (
        <p id={errorId} role="alert" className="m-0 mt-1.5 flex items-start gap-1.5 text-caption text-rust-700">
          <AlertCircle aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0" />
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="m-0 mt-1.5 text-caption text-ink-500">{hint}</p>
      ) : null}
    </fieldset>
  )
}
