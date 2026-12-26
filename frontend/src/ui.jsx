// Small building blocks shared by every page.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'

const buttonStyles = {
  primary: 'bg-board text-white hover:bg-board-light',
  plain: 'border border-line bg-white hover:bg-chalk',
  marker: 'bg-marker text-ink hover:bg-amber-300',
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

// Grey shapes where the content will appear. If it takes long, it says why.
export function Loading() {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 2500)
    return () => clearTimeout(timer)
  }, [])
  return (
    <div role="status">
      <span className="sr-only">Loading</span>
      <p className="mb-3 text-muted">{slow && 'Waking up the server. This happens only when nobody has used the site for a while.'}</p>
      <div className="animate-pulse space-y-3 motion-reduce:animate-none" aria-hidden="true">
        <div className="h-28 rounded-lg bg-black/7" />
        <div className="h-14 rounded-lg bg-black/7" />
        <div className="h-14 rounded-lg bg-black/7" />
      </div>
    </div>
  )
}

// Shows an error, a loading line, an empty message, or the content.
export function Loaded({ data, error, empty, children }) {
  if (error) return <ErrorNote>{error}</ErrorNote>
  if (!data) return <Loading />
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
          <dd className="font-display text-2xl font-bold">{value}</dd>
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

// Each course keeps one colour everywhere, like the cover of a notebook.
const COVERS = ['#f4b73b', '#7cc4dd', '#f08a76', '#a99be0', '#7ccba2']
export const courseColor = (id) => COVERS[id % COVERS.length]

// ------------------------------------------------------------------ the chalkboard

// The dark panel at the top of dashboards and results.
export function Board({ children }) {
  return <section className="rounded-xl bg-board p-5 text-white sm:p-7">{children}</section>
}

export function BoardFigures({ items }) {
  return (
    <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-4">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt className="text-sm text-white/75">{label}</dt>
          <dd className="font-display text-2xl font-bold">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

const chalk = (weak) => (weak ? 'bg-coral' : 'bg-mint')
// Weak topics also get a hollow dot, so the chart does not rely on colour alone.
const dot = (weak) => `absolute size-4 rounded-full ${weak ? 'border-4 border-coral bg-board' : 'bg-mint'}`

// Every topic is a line drawn from 50%: up for strong topics, down for weak ones.
export function SkillBoard({ topics, showCourse, decorative }) {
  const tall = topics.length <= 9 // with more topics the columns would be too narrow
  return (
    <div aria-hidden={decorative || undefined}>
      {tall && (
        <div className={decorative ? 'relative' : 'relative hidden md:block'}>
          <div className="absolute inset-x-0 top-7 h-40">
            <div className="absolute inset-x-0 top-1/2 border-t-2 border-dashed border-marker/80" />
            <span className="absolute top-1/2 left-0 -translate-y-full text-sm font-semibold text-marker">50%</span>
          </div>
          <ul className="flex pl-9">
            {topics.map((t) => (
              <li key={t.topic_id} className="min-w-0 flex-1 text-center">
                <div className="relative mx-auto my-7 h-40 w-4">
                  <span className={`absolute left-1.5 w-1 ${chalk(t.weak)}`}
                    style={{ bottom: `${Math.min(t.percent, 50)}%`, height: `${Math.abs(t.percent - 50)}%` }} />
                  <span className={dot(t.weak)} style={{ left: 0, bottom: `calc(${t.percent}% - 8px)` }} />
                  {!decorative && (
                    <strong className="absolute left-1/2 -translate-x-1/2 text-sm"
                      style={{ bottom: t.weak ? `calc(${t.percent}% - 30px)` : `calc(${t.percent}% + 9px)` }}>
                      {t.percent}%
                    </strong>
                  )}
                </div>
                <p className="px-1 text-sm leading-snug font-semibold break-words">{t.topic}</p>
                {!decorative && (
                  <p className="text-sm text-white/70">{showCourse ? t.course_code : `${t.correct} of ${t.total}`}</p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {!decorative && (
        <ul className={tall ? 'space-y-3 md:hidden' : 'grid gap-x-12 gap-y-3 md:grid-cols-2'}>
          {topics.map((t) => (
            <li key={t.topic_id}>
              <p className="flex justify-between gap-3 text-sm">
                <span className="font-semibold">{t.topic} {showCourse && <span className="font-normal text-white/70">{t.course_code}</span>}</span>
                <strong>{t.percent}%</strong>
              </p>
              <div className="relative mx-2 mt-1 h-5" aria-hidden="true">
                <span className="absolute inset-y-0 left-1/2 border-l-2 border-dashed border-marker/80" />
                <span className={`absolute top-2 h-1 ${chalk(t.weak)}`}
                  style={{ left: `${Math.min(t.percent, 50)}%`, width: `${Math.abs(t.percent - 50)}%` }} />
                <span className={dot(t.weak)} style={{ top: 2, left: `calc(${t.percent}% - 8px)` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// "Loops and Functions need more work."
export function weakSummary(topics) {
  const weak = [...new Set(topics.filter((t) => t.weak).sort((a, b) => a.percent - b.percent).map((t) => t.topic))]
  if (topics.length === 0) return 'Your topic scores will appear here after your first results.'
  if (weak.length === 0) return 'Every topic is at 50% or above.'
  if (weak.length > 3) return `${weak.length} topics need more work.`
  const names = weak.length === 1 ? weak[0] : `${weak.slice(0, -1).join(', ')} and ${weak.at(-1)}`
  return `${names} ${weak.length === 1 ? 'needs' : 'need'} more work.`
}
