'use client'
// A submit button that asks first when `question` is set, and says "Working…"
// while its form is being sent, so a second press can't send it twice. Without
// JavaScript it is an ordinary submit button and the form still works.
// "{choice}" in the question becomes what the form's own list has selected.
import { useRef } from 'react'
import { useFormStatus } from 'react-dom'
import { askFirst } from './confirm'

export default function ConfirmSubmit({ children, question, className, name, value }: {
  children: React.ReactNode
  /** Asked before submitting; leave out to submit straight away. */
  question?: string
  className?: string
  name?: string
  value?: string
}) {
  const { pending } = useFormStatus()
  /** Set for the one click that follows a yes, so the form is sent as usual. */
  const agreed = useRef(false)
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={pending}
      aria-busy={pending}
      onClick={async (e) => {
        if (!question || agreed.current) { agreed.current = false; return }
        e.preventDefault()
        const button = e.currentTarget
        const choice = button.form?.querySelector('select')?.selectedOptions[0]?.text ?? ''
        if (!(await askFirst(question.replace('{choice}', choice)))) return
        agreed.current = true
        button.click()
      }}
      className={className}
    >
      {pending ? 'Working…' : children}
    </button>
  )
}
