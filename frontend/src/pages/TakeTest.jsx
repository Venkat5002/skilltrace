// A student taking a test. The server owns the clock and the answers; this page shows them.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Clock } from 'lucide-react'
import { api, useData } from '../api'
import { Button, Confirm, ErrorNote, Loaded, plural } from '../ui'

const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

function Paper({ paper }) {
  const navigate = useNavigate()
  const base = `/attempts/${paper.id}`
  const [answers, setAnswers] = useState(paper.answers)
  const [secondsLeft, setSecondsLeft] = useState(Math.ceil(paper.seconds_left))
  const [saveError, setSaveError] = useState(null)
  const [submitError, setSubmitError] = useState(null)
  const [confirming, setConfirming] = useState(false)

  const latest = useRef(answers) // always the newest answers, even inside the timer
  const saving = useRef(Promise.resolve()) // saves run one after another, in click order
  const sent = useRef(false)

  const submit = useCallback(async () => {
    if (sent.current) return
    sent.current = true
    setSubmitError(null)
    // Send everything again, in case an earlier save failed.
    const list = Object.entries(latest.current).map(([question_id, selected_index]) => ({
      question_id: Number(question_id), selected_index,
    }))
    try {
      await api(`${base}/submit`, { method: 'POST', body: { answers: list } })
    } catch (e) {
      if (e.status !== 409) { // 409 means it is already submitted, which is fine
        sent.current = false
        throw e
      }
    }
    navigate(`${base}/result`, { replace: true })
  }, [base, navigate])

  useEffect(() => {
    // Count down to a fixed moment, so a slow or sleeping tab does not drift.
    const end = Date.now() + paper.seconds_left * 1000
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000))
      setSecondsLeft(left)
      if (left === 0) {
        clearInterval(timer)
        submit().catch((e) => setSubmitError(e.message))
      }
    }, 500)
    return () => clearInterval(timer)
  }, [paper, submit])

  function choose(questionId, index) {
    latest.current = { ...latest.current, [questionId]: index }
    setAnswers(latest.current)
    saving.current = saving.current
      .then(() => api(`${base}/answers`, { method: 'PUT', body: { question_id: questionId, selected_index: index } }))
      .then(() => setSaveError(null))
      .catch((e) => !sent.current && setSaveError(`Your last answer is not saved yet. ${e.message}`))
  }

  const total = paper.questions.length
  const answered = Object.keys(answers).length
  const timeUp = secondsLeft === 0

  return (
    <div>
      <h1 className="text-3xl font-bold text-balance">{paper.title}</h1>
      <p className="mt-2 text-muted">{paper.instructions} You need {paper.passing_percent}% to pass.</p>

      <div className="mt-6 lg:grid lg:grid-cols-[1fr_16rem] lg:gap-8">
      {/* A bar that stays at the top on a phone, and a side panel on a laptop. */}
      <aside className="sticky top-0 z-10 -mx-4 bg-board px-4 py-3 text-white lg:top-8 lg:col-start-2 lg:row-start-1 lg:mx-0 lg:self-start lg:rounded-xl lg:p-5">
        <div className="flex items-center justify-between gap-4 lg:block">
          <span role="timer" className={`flex items-center gap-2 font-display text-2xl font-bold tabular-nums lg:text-4xl ${secondsLeft <= 60 ? 'text-coral' : ''}`}>
            <Clock size={22} aria-hidden="true" /> {clock(secondsLeft)}
          </span>
          <span className="text-sm text-white/80 lg:mt-4 lg:block">{answered} of {total} answered</span>
        </div>
        <div className="mt-2 h-1.5 rounded-full bg-white/15" aria-hidden="true">
          <div className="h-full rounded-full bg-marker" style={{ width: `${(100 * answered) / total}%` }} />
        </div>
        <ol className="mt-5 hidden grid-cols-5 gap-2 lg:grid">
          {paper.questions.map((q, i) => (
            <li key={q.id}>
              <button type="button" onClick={() => document.getElementById(`q${q.id}`).scrollIntoView({ block: 'center' })}
                aria-label={`Go to question ${i + 1}, ${q.id in answers ? 'answered' : 'not answered'}`}
                className={`h-9 w-full rounded-md text-sm font-bold ${q.id in answers ? 'bg-mint text-ink' : 'border border-white/40 hover:bg-board-light'}`}>
                {i + 1}
              </button>
            </li>
          ))}
        </ol>
      </aside>
      <div className="mt-5 min-w-0 lg:col-start-1 lg:row-start-1 lg:mt-0">
      <div className="mb-3 empty:hidden"><ErrorNote>{submitError || saveError}</ErrorNote></div>

      <ol className="space-y-5">
        {paper.questions.map((q, i) => (
          <li key={q.id} id={`q${q.id}`}>
            <fieldset disabled={timeUp} className="rounded-lg border border-line bg-white p-4 sm:p-5">
              <legend className="sr-only">Question {i + 1}</legend>
              <p className="mb-3 font-semibold break-words whitespace-pre-wrap">{i + 1}. {q.text}</p>
              <div className="space-y-2">
                {q.options.map((option, n) => (
                  <label key={n} className={`flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2.5 ${answers[q.id] === n ? 'border-board bg-board/5' : 'border-line hover:bg-chalk'}`}>
                    <input type="radio" name={`q${q.id}`} checked={answers[q.id] === n} onChange={() => choose(q.id, n)} className="mt-1 size-4 shrink-0 accent-board" />
                    <span className="font-bold text-muted" aria-hidden="true">{String.fromCharCode(65 + n)}</span>
                    <span className="min-w-0 break-words">{option}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </li>
        ))}
      </ol>
      <Button className="mt-6 w-full sm:w-auto"
        onClick={() => (timeUp ? submit().catch((e) => setSubmitError(e.message)) : setConfirming(true))}>
        Submit test
      </Button>
      </div>
      </div>
      {confirming && !timeUp && (
        <Confirm title="Submit test?" action="Submit test" onClose={() => setConfirming(false)} onConfirm={submit}
          message={answered < total
            ? `You have not answered ${plural(total - answered, 'question')}. You cannot change anything after submitting.`
            : 'You answered every question. You cannot change anything after submitting.'} />
      )}
    </div>
  )
}

export default function TakeTest() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data, error } = useData(`/attempts/${id}`)

  useEffect(() => {
    if (data?.submitted) navigate(`/attempts/${id}/result`, { replace: true })
  }, [data, id, navigate])

  return (
    <Loaded data={data && !data.submitted ? data : null} error={error}>
      {data && !data.submitted && <Paper paper={data} />}
    </Loaded>
  )
}
