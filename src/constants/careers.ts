// src/constants/careers.ts
//
// Everything /careers says about the job, in one place to edit.
// The form's options and rules live in src/utils/careers.ts.

export const JOB = {
  title: 'WhatsApp Customer Support Agent',
  /** The line under the title in the hero. */
  terms: 'Remote · Shift-based (UK hours)',
  /**
   * How many people, said in the hero, in The role and beside the gender
   * question. Kept out of the JobPosting structured data on purpose, so what
   * Google's job search shows is the role itself.
   */
  openings: 'We are hiring two agents: one male and one female.',
  /** For the JobPosting structured data. Update when the advert is renewed. */
  posted: '2026-12-07',
} as const

export const DUTIES = [
  'Reply to customers on WhatsApp — quickly, politely and in clear English.',
  'Answer questions about our sofas, beds and mattresses: sizes, fabrics, colours and prices.',
  'Explain delivery: where we deliver, how long it takes and what it costs.',
  'Take orders on WhatsApp and pass them on with every detail right — name, address, product, colour and delivery date.',
]

export const REQUIREMENTS = [
  'Good written English: clear, friendly and correct.',
  'Experience in customer service or sales — chat support, a call centre, a shop or online selling.',
  'A laptop or smartphone, a reliable internet connection, and ideally a UPS or backup power.',
  'Available for shifts on UK time, which can include evenings, nights and weekends.',
  'Fast, careful typing, and the patience to answer the same question kindly for the tenth time.',
]
