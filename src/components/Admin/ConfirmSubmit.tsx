'use client'
// src/components/Admin/ConfirmSubmit.tsx
//
// A submit button that asks first when `question` is set, and shows
// "Working…" while its form is being sent. Without JavaScript it is an
// ordinary submit button, so the form still works.
import { useRef } from 'react'
import { useFormStatus } from 'react-dom'
import { askFirst } from '@/components/Admin/kit/confirm'

export default function ConfirmSubmit({
  children,
  question,
  className,
  name,
  value,
}: {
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
      onClick={async e => {
        if (!question || agreed.current) { agreed.current = false; return }
        e.preventDefault()
        const button = e.currentTarget
        if (!await askFirst(question)) return
        agreed.current = true
        button.click()
      }}
      className={className}
    >
      {pending ? 'Working…' : children}
    </button>
  )
}
