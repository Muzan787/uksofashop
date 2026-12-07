// src/utils/careers.ts
//
// The job application form's rules, written once and run twice: in the
// browser, so a mistake is pointed at before anything is sent, and again in
// the server action, because anything the browser checks can be skipped.
// The table's CHECK constraints (migrations 20261207151153_job_applications
// and 20261207161214_job_applications_gender) repeat the same limits a third
// time, for posts that bypass both.
//
// Change a limit here and change it there too, or a valid form will be
// refused by the database with nothing on screen to say why.
//
// 7 Dec: the form stopped asking about shifts, device, internet, backup power
// and salary, and started asking for gender - the two openings are one male
// and one female agent. The old questions' columns stay in the table, empty.

import { z } from 'zod'

export const GENDERS = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
] as const

export const ENGLISH_LEVELS = [
  { value: 'basic', label: 'Basic' },
  { value: 'good', label: 'Good' },
  { value: 'fluent', label: 'Fluent' },
] as const

/** The customer message the writing test asks them to answer. */
export const WRITING_TEST_MESSAGE =
  'Hi, is the corner sofa available in grey and how long is delivery?'

/** The honeypot. Hidden from people; anything in it came from a bot. */
export const HONEYPOT_FIELD = 'company_website'

export const LIMITS = {
  fullName: { min: 2, max: 100 },
  city: { min: 2, max: 80 },
  education: { max: 200 },
  experience: { min: 10, max: 1000 },
  writingTest: { min: 20, max: 1500 },
  /** Days either side of today (London) the start date may fall. */
  startDate: { back: 1, ahead: 365 },
} as const

const values = <T extends readonly { value: string }[]>(list: T) =>
  list.map(o => o.value) as [T[number]['value'], ...T[number]['value'][]]

/**
 * '+92 300-123 4567' -> '+923001234567'. A leading 00 is the same as a +,
 * and '92 300 1234567' (country code, no plus) gets its plus. A number that
 * starts with a single 0 is a local number with no country code, and is left
 * without a plus so the check below can say so. Anything else that is not a
 * digit is dropped, so what is stored is one shape however it was typed.
 */
export function normaliseWhatsApp(raw: string): string {
  const trimmed = raw.trim()
  const digits = trimmed.replace(/\D/g, '')
  if (trimmed.startsWith('+')) return `+${digits}`
  if (digits.startsWith('00')) return `+${digits.slice(2)}`
  if (/^[1-9]/.test(digits)) return `+${digits}`
  return digits
}

/** Today's date in London as YYYY-MM-DD - the shifts are on UK time. */
export function londonToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now)
}

/** A YYYY-MM-DD date moved by whole days. */
export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

function isRealDate(isoDate: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false
  const [y, m, d] = isoDate.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}

const text = (message: string) => z.string({ error: message }).trim()

export const applicationSchema = z.object({
  fullName: text('Please enter your full name.')
    .min(LIMITS.fullName.min, 'Please enter your full name.')
    .max(LIMITS.fullName.max, `Please keep your name under ${LIMITS.fullName.max} characters.`),

  gender: z.enum(values(GENDERS), { error: 'Please choose your gender.' }),

  whatsapp: text('Please enter your WhatsApp number.')
    .min(1, 'Please enter your WhatsApp number.')
    .transform(normaliseWhatsApp)
    .refine(v => v.startsWith('+'), 'Please start with your country code, e.g. +92 300 1234567.')
    .refine(v => /^\+[1-9]\d{7,14}$/.test(v), 'That does not look like a full WhatsApp number. Include the country code, e.g. +92 300 1234567.'),

  city: text('Please tell us your city.')
    .min(LIMITS.city.min, 'Please tell us your city.')
    .max(LIMITS.city.max, `Please keep the city under ${LIMITS.city.max} characters.`),

  education: z.string().trim()
    .max(LIMITS.education.max, `Please keep this under ${LIMITS.education.max} characters.`)
    .optional()
    .transform(v => (v ? v : null)),

  englishLevel: z.enum(values(ENGLISH_LEVELS), { error: 'Please choose your English level.' }),

  experience: text('Please tell us about your experience.')
    .min(LIMITS.experience.min, 'Please tell us a little more about your experience - a sentence or two is fine.')
    .max(LIMITS.experience.max, `Please keep this under ${LIMITS.experience.max} characters.`),

  writingTest: text('Please write your reply to the customer.')
    .min(LIMITS.writingTest.min, 'Please write your reply to the customer - a full answer, as you would send it.')
    .max(LIMITS.writingTest.max, `Please keep your reply under ${LIMITS.writingTest.max} characters.`),

  startDate: text('Please choose your earliest start date.')
    .refine(isRealDate, 'Please choose your earliest start date.')
    .refine(v => v >= addDays(londonToday(), -LIMITS.startDate.back), 'That date has passed - please choose today or later.')
    .refine(v => v <= addDays(londonToday(), LIMITS.startDate.ahead), 'Please choose a date within the next year.'),
})

/** What the form holds: every value as the browser has it, before parsing. */
export interface ApplicationInput {
  fullName: string
  gender: string
  whatsapp: string
  city: string
  education: string
  englishLevel: string
  experience: string
  writingTest: string
  startDate: string
  [HONEYPOT_FIELD]?: string
}

export type ApplicationField = Exclude<keyof ApplicationInput, typeof HONEYPOT_FIELD>
export type FieldErrors = Partial<Record<ApplicationField, string>>

export type ParsedApplication = z.output<typeof applicationSchema>

/** The first message for each field that failed, keyed by field. */
export function validateApplication(input: unknown):
  | { ok: true; data: ParsedApplication }
  | { ok: false; errors: FieldErrors } {
  const parsed = applicationSchema.safeParse(input)
  if (parsed.success) return { ok: true, data: parsed.data }
  const errors: FieldErrors = {}
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] as ApplicationField | undefined
    if (field && !errors[field]) errors[field] = issue.message
  }
  return { ok: false, errors }
}

/** The row for public.job_applications. */
export function toRow(data: ParsedApplication) {
  return {
    full_name: data.fullName,
    gender: data.gender,
    whatsapp_number: data.whatsapp,
    city: data.city,
    education: data.education,
    english_level: data.englishLevel,
    experience: data.experience,
    writing_test_reply: data.writingTest,
    earliest_start_date: data.startDate,
  }
}
