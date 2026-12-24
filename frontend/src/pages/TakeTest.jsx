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
    <div className="mx-auto max-w-3xl">
      <h1 className="text-3xl font-bold text-balance">{paper.title}</h1>
      <p className="mt-2 text-muted">{paper.instructions} You need {paper.passing_percent}% to pass.</p>

      <div className="sticky top-0 z-10 -mx-4 mt-5 flex items-center justify-between gap-4 border-b border-line bg-chalk px-4 py-3">
        <span className="text-sm">{answered} of {total} answered</span>
        <span role="timer" className={`flex items-center gap-2 text-xl font-bold tabular-nums ${secondsLeft <= 60 ? 'text-red-700' : ''}`}>
          <Clock size={18} aria-hidden="true" /> {clock(secondsLeft)}
        </span>
      </div>
      <div className="my-3"><ErrorNote>{submitError || saveError}</ErrorNote></div>

      <ol className="space-y-5">
        {paper.questions.map((q, i) => (
          <li key={q.id}>
            <fieldset disabled={timeUp} className="rounded-lg border border-line bg-white p-4 sm:p-5">
              <legend className="sr-only">Question {i + 1}</legend>
              <p className="mb-3 font-semibold break-words whitespace-pre-wrap">{i + 1}. {q.text}</p>
              <div className="space-y-2">
                {q.options.map((option, n) => (
                  <label key={n} className={`flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2.5 ${answers[q.id] === n ? 'border-board bg-board/5' : 'border-line hover:bg-chalk'}`}>
                    <input type="radio" name={`q${q.id}`} checked={answers[q.id] === n} onChange={() => choose(q.id, n)} className="mt-1 size-4 shrink-0 accent-board" />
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
