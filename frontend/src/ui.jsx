// Small building blocks shared by every page.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'

const buttonStyles = {
  primary: 'bg-board text-white hover:bg-board-light',
  plain: 'border border-line bg-white hover:bg-chalk',
  danger: 'text-red-700 hover:bg-red-50',
}

export function Button({ look = 'primary', className = '', ...props }) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 rounded-md px-3.5 py-2 text-sm font-semibold whitespace-nowrap disabled:opacity-60 ${buttonStyles[look]} ${className}`}
      {...props}
    />
  )
}

export function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-sm text-muted">{hint}</span>}
    </label>
  )
}

export function ErrorNote({ children }) {
  if (!children) return null
  return (
    <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
      {children}
    </p>
  )
}

export function Empty({ children }) {
  return <p className="rounded-lg border border-dashed border-line px-4 py-10 text-center text-muted">{children}</p>
}

// Shows an error, a loading line, an empty message, or the content.
export function Loaded({ data, error, empty, children }) {
  if (error) return <ErrorNote>{error}</ErrorNote>
  if (!data) return <p className="py-6 text-muted">Loading…</p>
  if (Array.isArray(data) && data.length === 0) return <Empty>{empty}</Empty>
  return children
}

export function Modal({ title, onClose, wide, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    if (!dialog.open) dialog.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        // Only react to this dialog: a file picker's cancel event bubbles up here too.
        if (e.target !== ref.current) return
        e.preventDefault()
        onClose()
      }}
      aria-label={title}
      className={`m-auto max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-lg bg-white p-5 text-ink backdrop:bg-black/45 sm:p-6 ${wide ? 'max-w-2xl' : 'max-w-md'}`}
    >
      <div className="mb-4 flex items-start justify-between gap-4">
        <h2 className="text-xl font-bold">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 text-muted hover:bg-chalk">
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  )
}

// Handles saving and showing errors, so each form only describes its fields.
export function Form({ onSubmit, submitLabel, children }) {
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    setError(null)
    setSaving(true)
    try {
      await onSubmit(values)
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {children}
      <ErrorNote>{error}</ErrorNote>
      <Button type="submit" disabled={saving} className="w-full">
        {saving ? 'Please wait…' : submitLabel}
      </Button>
    </form>
  )
}

export function Confirm({ title, message, action, onConfirm, onClose }) {
  return (
    <Modal title={title} onClose={onClose}>
      <p className="mb-5 text-muted">{message}</p>
      <Form
        submitLabel={action}
        onSubmit={async () => {
          await onConfirm()
          onClose()
        }}
      />
    </Modal>
  )
}

export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
export const showPercent = (value) => (value === null || value === undefined ? 'No data' : `${value}%`)
export const showDate = (iso) =>
  new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })

const badgeStyles = {
  good: 'bg-emerald-100 text-emerald-900',
  bad: 'bg-red-100 text-red-900',
  wait: 'bg-amber-100 text-amber-900',
  plain: 'bg-black/5 text-muted',
}
export function Badge({ look = 'plain', children }) {
  return <span className={`inline-block rounded px-2 py-0.5 text-sm font-semibold whitespace-nowrap ${badgeStyles[look]}`}>{children}</span>
}
export const Outcome = ({ passed }) => <Badge look={passed ? 'good' : 'bad'}>{passed ? 'Pass' : 'Fail'}</Badge>

// A link that looks like a button.
export function ButtonLink({ look = 'primary', ...props }) {
  return <Link className={`inline-flex items-center justify-center gap-2 rounded-md px-3.5 py-2 text-sm font-semibold whitespace-nowrap ${buttonStyles[look]}`} {...props} />
}

export function Section({ title, note, children }) {
  return (
    <section className="mt-10">
      <h2 className="text-xl font-bold">{title}</h2>
      {note && <p className="mt-0.5 text-sm text-muted">{note}</p>}
      <div className="mt-3">{children}</div>
    </section>
  )
}

// A row of key figures: <Figures items={[['Average score', '72%'], ...]} />
export function Figures({ items }) {
  return (
    <dl className="flex flex-wrap gap-x-10 gap-y-4 border-y border-line py-4">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt className="text-sm text-muted">{label}</dt>
          <dd className="text-2xl font-bold">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

// One bar for each topic, with a line at 50%, where recommendations begin.
export function TopicBars({ topics, showCourse }) {
  if (topics.length === 0) return <Empty>Topic scores appear after the first graded test.</Empty>
  return (
    <ul className="space-y-3 rounded-lg border border-line bg-white p-4 sm:p-5">
      {topics.map((t) => (
        <li key={t.topic_id} className="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[13rem_1fr_9rem]">
          <span className="font-semibold">
            {t.topic} {showCourse && <span className="font-normal text-muted">{t.course_code}</span>}
          </span>
          <span className="relative block h-3.5 rounded-sm bg-black/7" aria-hidden="true">
            <span className={`block h-full rounded-sm ${t.weak ? 'bg-red-600' : 'bg-board-light'}`} style={{ width: `${t.percent}%` }} />
            <span className="absolute -inset-y-1 left-1/2 border-l-2 border-dotted border-ink/50" />
          </span>
          <span className="text-sm sm:text-right">
            <strong>{t.percent}%</strong> <span className="text-muted">({t.correct} of {t.total})</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

// A table that scrolls sideways on a phone instead of breaking the page.
export function Table({ head, children }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-white">
      <table className="w-full text-left text-sm [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-2.5">
        <thead className="border-b border-line text-muted">
          <tr>{head.map((h) => <th key={h} className="font-semibold whitespace-nowrap">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  )
}
