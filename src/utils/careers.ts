// src/utils/careers.ts
//
// The job application form's rules, written once and run twice: in the
// browser, so a mistake is pointed at before anything is sent, and again in
// the server action, because anything the browser checks can be skipped.
// The table's CHECK constraints (migration 20261207151153_job_applications)
// repeat the same limits a third time, for posts that bypass both.
//
// Change a limit here and change it there too, or a valid form will be
// refused by the database with nothing on screen to say why.

import { z } from 'zod'

export const ENGLISH_LEVELS = [
  { value: 'basic', label: 'Basic' },
  { value: 'good', label: 'Good' },
  { value: 'fluent', label: 'Fluent' },
] as const

export const SHIFTS = [
  { value: 'uk_morning', label: 'UK Morning' },
  { value: 'uk_evening', label: 'UK Evening' },
  { value: 'uk_night', label: 'UK Night' },
  { value: 'weekends', label: 'Weekends' },
] as const

export const DEVICES = [
  { value: 'laptop', label: 'Laptop' },
  { value: 'phone', label: 'Phone' },
  { value: 'both', label: 'Both' },
] as const

export const INTERNET_TYPES = [
  { value: 'fibre', label: 'Fibre' },
  { value: 'broadband', label: 'DSL / cable' },
  { value: 'mobile_data', label: '4G / mobile data' },
  { value: 'other', label: 'Other' },
] as const

export const BACKUP_POWER = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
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
  salary: { min: 1_000, max: 5_000_000 },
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

  shifts: z.array(z.enum(values(SHIFTS)), { error: 'Please pick at least one shift.' })
    .min(1, 'Please pick at least one shift.')
    .transform(list => Array.from(new Set(list))),

  device: z.enum(values(DEVICES), { error: 'Please choose the device you will work on.' }),
  internetType: z.enum(values(INTERNET_TYPES), { error: 'Please choose your internet type.' }),
  backupPower: z.enum(values(BACKUP_POWER), { error: 'Please tell us whether you have a UPS or backup power.' }),

  writingTest: text('Please write your reply to the customer.')
    .min(LIMITS.writingTest.min, 'Please write your reply to the customer - a full answer, as you would send it.')
    .max(LIMITS.writingTest.max, `Please keep your reply under ${LIMITS.writingTest.max} characters.`),

  expectedSalary: text('Please enter your expected monthly salary in PKR.')
    .min(1, 'Please enter your expected monthly salary in PKR.')
    // '60,000', 'Rs. 60000', '60,000/-' and 'PKR 60000' all mean 60000.
    .transform(v => v.replace(/[,\s]/g, '').replace(/^(pkr|rs\.?)/i, '').replace(/(\/-|pkr)$/i, ''))
    .refine(v => /^\d+$/.test(v), 'Please enter the amount in numbers only, e.g. 60000.')
    .transform(Number)
    .refine(
      n => n >= LIMITS.salary.min && n <= LIMITS.salary.max,
      `Please enter a monthly amount between ${LIMITS.salary.min.toLocaleString('en-GB')} and ${LIMITS.salary.max.toLocaleString('en-GB')} PKR.`,
    ),

  startDate: text('Please choose your earliest start date.')
    .refine(isRealDate, 'Please choose your earliest start date.')
    .refine(v => v >= addDays(londonToday(), -LIMITS.startDate.back), 'That date has passed - please choose today or later.')
    .refine(v => v <= addDays(londonToday(), LIMITS.startDate.ahead), 'Please choose a date within the next year.'),
})

/** What the form holds: every value as the browser has it, before parsing. */
export interface ApplicationInput {
  fullName: string
  whatsapp: string
  city: string
  education: string
  englishLevel: string
  experience: string
  shifts: string[]
  device: string
  internetType: string
  backupPower: string
  writingTest: string
  expectedSalary: string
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
    whatsapp_number: data.whatsapp,
    city: data.city,
    education: data.education,
    english_level: data.englishLevel,
    experience: data.experience,
    shifts: data.shifts,
    device: data.device,
    internet_type: data.internetType,
    has_backup_power: data.backupPower === 'yes',
    writing_test_reply: data.writingTest,
    expected_salary_pkr: data.expectedSalary,
    earliest_start_date: data.startDate,
  }
}
