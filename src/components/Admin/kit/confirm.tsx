'use client'
// One confirmation box for the whole admin, in the admin's own design. Ask with
// `if (!(await askFirst('Delete this photo?'))) return`. The question names what
// will happen; the safe answer has the focus, so Enter by habit changes nothing.
import { useEffect, useRef, useState } from 'react'

interface Question { title: string; body?: string; action?: string; cancel?: string; danger?: boolean }
type Asked = Question & { answer: (yes: boolean) => void }

let show: ((q: Asked) => void) | null = null

export function askFirst(question: string | Question): Promise<boolean> {
  const q: Question = typeof question === 'string' ? split(question) : question
  // Without the host (a page outside the admin shell) the browser's own box still asks.
  if (!show) return Promise.resolve(window.confirm([q.title, q.body].filter(Boolean).join('\n\n')))
  return new Promise((answer) => show!({ ...q, answer }))
}

/** "Delete X? It can't be undone." becomes a heading and a line under it. */
function split(text: string): Question {
  const i = text.indexOf('?')
  const title = i > 0 ? text.slice(0, i + 1) : text
  const body = i > 0 ? text.slice(i + 1).trim() : ''
  const danger = /^(delete|remove|take|never|cancel|reset)/i.test(title)
  const verb = title.match(/^(Delete|Remove|Cancel|Send|Switch|Reset|Leave|Count|Give|Take)\b/)?.[1]
  return { title, body, danger, action: verb === 'Take' ? 'Take off' : verb === 'Cancel' ? 'Yes, cancel it' : verb ?? 'Yes, continue' }
}

export function ConfirmHost() {
  const [asked, setAsked] = useState<Asked | null>(null)
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    show = setAsked
    return () => { show = null }
  }, [])
  useEffect(() => {
    if (asked && !box.current?.open) box.current?.showModal()
  }, [asked])
  const done = (yes: boolean) => {
    asked?.answer(yes)
    box.current?.close()
    setAsked(null)
  }
  return (
    <dialog ref={box} className="adm-dialog" aria-labelledby="ask-title" onCancel={(e) => { e.preventDefault(); done(false) }}>
      {asked && (
        <form method="dialog" onSubmit={(e) => { e.preventDefault(); done(true) }}>
          <h2 id="ask-title">{asked.title}</h2>
          {asked.body && <p>{asked.body}</p>}
          <div className="adm-actions">
            <button type="button" className="adm-btn" autoFocus onClick={() => done(false)}>{asked.cancel ?? 'Go back'}</button>
            <button type="submit" className="adm-btn" data-kind={asked.danger ? 'danger-solid' : 'primary'}>{asked.action ?? 'Yes, continue'}</button>
          </div>
        </form>
      )}
    </dialog>
  )
}
