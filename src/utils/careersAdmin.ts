// src/utils/careersAdmin.ts
//
// Admin -> Job applications: the list's filter, what counts as new, and the
// small bits of wording the list and the application page share. The form's
// own rules stay in src/utils/careers.ts.
//
// No hiring stages on purpose (8 Dec, his call): the screen is for reading
// applications, messaging the applicant, keeping a note and deleting.

import { ENGLISH_LEVELS, GENDERS } from '@/utils/careers'

/** The private note's limit, the same as the table's CHECK. */
export const NOTE_MAX = 2000

/** An application this recent counts as new on Home and the More page. */
export const NEW_APPLICATION_HOURS = 24

export function newApplicationsSince(now: Date = new Date()): string {
  return new Date(now.getTime() - NEW_APPLICATION_HOURS * 60 * 60 * 1000).toISOString()
}

export const genderLabel = (value: string | null | undefined) =>
  GENDERS.find(g => g.value === value)?.label ?? 'Not given'

export const englishLabel = (value: string | null | undefined) =>
  ENGLISH_LEVELS.find(l => l.value === value)?.label ?? 'Not given'

// ── The list's filter ───────────────────────────────────────────────────────

/** Everyone, or one of the two openings (one male and one female agent). */
export type GenderFilter = 'all' | 'male' | 'female'

/** What the address asks for; anything unrecognised shows everyone. */
export function readGender(value: string | undefined): GenderFilter {
  return value === 'male' || value === 'female' ? value : 'all'
}

/** The list's address for a filter, leaving the default out. */
export function listHref(gender: GenderFilter): string {
  return gender === 'all' ? '/admin/careers' : `/admin/careers?gender=${gender}`
}

const DAY = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

/** '2026-12-15' -> 'Tue 15 Dec 2026'. A calendar date, so no time zone moves it. */
export function formatDay(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate)
  if (!m) return isoDate
  return DAY.format(new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))).replace(',', '')
}

// ── Talking to an applicant ─────────────────────────────────────────────────

/** "+923001234567" -> "+92 300 1234567" for Pakistan; other countries as stored. */
export function formatWhatsAppNumber(stored: string): string {
  const pk = /^\+92(\d{3})(\d{7})$/.exec(stored)
  if (pk) return `+92 ${pk[1]} ${pk[2]}`
  return stored
}

/**
 * A wa.me link that opens a chat with the applicant, the first line written.
 * The number is stored as '+' and digits, which is what wa.me wants without
 * the '+'. Null if the stored number is not that shape, so the page shows no
 * button rather than one that opens nothing.
 */
export function applicantChatLink(stored: string, fullName: string): string | null {
  if (!/^\+[1-9]\d{7,14}$/.test(stored)) return null
  const firstName = fullName.trim().split(/\s+/)[0] ?? ''
  const message = `Hi ${firstName}, this is UK Sofa Shop about your application for the WhatsApp Customer Support Agent role.`
  return `https://wa.me/${stored.slice(1)}?text=${encodeURIComponent(message)}`
}

/** The whole application as plain text, for pasting into a chat or a note. */
export function applicationAsText(a: {
  full_name: string
  gender: string | null
  whatsapp_number: string
  city: string
  education: string | null
  english_level: string
  experience: string
  writing_test_reply: string
  earliest_start_date: string
}): string {
  return [
    `${a.full_name} - ${genderLabel(a.gender)}, ${a.city}`,
    `WhatsApp: ${formatWhatsAppNumber(a.whatsapp_number)}`,
    `English: ${englishLabel(a.english_level)}`,
    `Education: ${a.education || 'Not given'}`,
    `Can start: ${formatDay(a.earliest_start_date)}`,
    '',
    'Experience:',
    a.experience,
    '',
    'Writing test reply:',
    a.writing_test_reply,
  ].join('\n')
}
