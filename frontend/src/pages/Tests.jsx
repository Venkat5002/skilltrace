// The Tests tab of a course, for staff and for students.
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { api, useData } from '../api'
import { useAuth } from '../auth'
import { Badge, Button, ButtonLink, Field, Form, Loaded, Modal, Outcome, plural } from '../ui'

export function TestForm({ courseId, topics, test, onSaved, onClose }) {
  const { data, error } = useData(`/courses/${courseId}/questions?status=approved`)
  const [chosen, setChosen] = useState(() => new Set(test?.questions.map((q) => q.id)))
  const [topic, setTopic] = useState('')
  const shown = data?.filter((q) => !topic || q.topic.id === Number(topic))

  function toggle(id) {
    const next = new Set(chosen)
    if (!next.delete(id)) next.add(id)
    setChosen(next)
  }

  async function save(form) {
    // Leave out questions that lost their approval after the test was made.
    const question_ids = [...chosen].filter((id) => data.some((q) => q.id === id))
    if (question_ids.length === 0) throw new Error('Select at least one question')
    const saved = await api(test ? `/assessments/${test.id}` : `/courses/${courseId}/assessments`, {
      method: test ? 'PUT' : 'POST',
      body: {
        title: form.get('title'), instructions: form.get('instructions'), question_ids,
        duration_minutes: Number(form.get('duration_minutes')), passing_percent: Number(form.get('passing_percent')),
      },
    })
    onClose()
    onSaved(saved)
  }

  return (
    <Modal title={test ? 'Edit test' : 'Create test'} onClose={onClose} wide>
      <Loaded data={data} error={error} empty="There are no approved questions yet. Add or approve some in the Questions tab.">
        <Form onSubmit={save} submitLabel={test ? 'Save changes' : 'Save as draft'}>
          <Field label="Title"><input className="input" name="title" required minLength={2} maxLength={160} defaultValue={test?.title} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Duration (minutes)">
              <input className="input" name="duration_minutes" type="number" min={1} max={300} required defaultValue={test?.duration_minutes ?? 20} />
            </Field>
            <Field label="Passing marks (%)">
              <input className="input" name="passing_percent" type="number" min={0} max={100} required defaultValue={test?.passing_percent ?? 50} />
            </Field>
          </div>
          <Field label="Instructions (optional)">
            <textarea className="input" name="instructions" rows={2} maxLength={2000} defaultValue={test?.instructions} />
          </Field>
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">{plural(chosen.size, 'question')} selected</p>
              <select className="input w-auto!" aria-label="Show questions from topic" value={topic} onChange={(e) => setTopic(e.target.value)}>
                <option value="">All topics</option>
                {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            <div className="max-h-64 divide-y divide-line overflow-y-auto rounded-md border border-line">
              {shown?.map((q) => (
                <label key={q.id} className="flex items-start gap-3 px-3 py-2.5 hover:bg-chalk">
                  <input type="checkbox" checked={chosen.has(q.id)} onChange={() => toggle(q.id)} className="mt-1 size-4 shrink-0 accent-board" />
                  <span className="min-w-0">
                    <span className="block break-words">{q.text}</span>
                    <span className="block text-sm text-muted">{q.topic.name}, {q.difficulty}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>
        </Form>
      </Loaded>
    </Modal>
  )
}

export function StaffStatus({ test }) {
  if (test.status === 'draft') return <Badge>Draft</Badge>
  if (test.results_released) return <Badge look="good">Results released</Badge>
  return <Badge look="wait">Open</Badge>
}

export function StartTest({ test, onClose }) {
  const navigate = useNavigate()
  return (
    <Modal title={`Start ${test.title}?`} onClose={onClose}>
      <p className="mb-5 text-muted">
        You have {plural(test.duration_minutes, 'minute')}. The timer keeps running if you refresh or close the page, and you can take this test only once.
      </p>
      <Form submitLabel="Start test" onSubmit={async () => {
        const { attempt_id } = await api(`/assessments/${test.id}/start`, { method: 'POST' })
        navigate(`/attempts/${attempt_id}`)
      }} />
    </Modal>
  )
}

export function StudentAction({ test, onStart }) {
  switch (test.state) {
    case 'open': return <Button onClick={() => onStart(test)}>Start test</Button>
    case 'in_progress': return <ButtonLink to={`/attempts/${test.attempt_id}`}>Continue</ButtonLink>
    case 'submitted': return <Badge look="wait">Waiting for results</Badge>
    case 'closed': return <Badge>Closed, not taken</Badge>
    default: return (
      <>
        <strong>{test.percent}%</strong> <Outcome passed={test.passed} />
        <ButtonLink look="plain" to={`/attempts/${test.attempt_id}/result`}>View result</ButtonLink>
      </>
    )
  }
}

export default function Tests({ courseId, topics }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { data, error } = useData(`/courses/${courseId}/assessments`)
  const [creating, setCreating] = useState(false)
  const [starting, setStarting] = useState(null)
  const isStudent = user.role === 'student'

  return (
    <section>
      {user.role === 'instructor' && (
        <Button className="mb-4" onClick={() => setCreating(true)}><Plus size={16} /> Create test</Button>
      )}
      <Loaded data={data} error={error} empty="No tests here yet.">
        <ul className="divide-y divide-line rounded-lg border border-line bg-white">
          {data?.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3.5 sm:px-5">
              <div className="min-w-0 flex-1 basis-60">
                {isStudent ? <p className="font-semibold">{t.title}</p>
                  : <Link to={`/assessments/${t.id}`} className="font-semibold underline-offset-4 hover:underline">{t.title}</Link>}
                <p className="text-sm text-muted">
                  {plural(t.question_count, 'question')}, {plural(t.duration_minutes, 'minute')}, {t.passing_percent}% to pass
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {isStudent ? <StudentAction test={t} onStart={setStarting} /> : (
                  <>
                    <StaffStatus test={t} />
                    <ButtonLink look="plain" to={`/assessments/${t.id}`}>
                      {t.status === 'draft' ? 'Review' : `Results (${t.attempt_count})`}
                    </ButtonLink>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Loaded>
      {creating && (
        <TestForm courseId={courseId} topics={topics} onClose={() => setCreating(false)}
          onSaved={(test) => navigate(`/assessments/${test.id}`)} />
      )}
      {starting && <StartTest test={starting} onClose={() => setStarting(null)} />}
    </section>
  )
}
