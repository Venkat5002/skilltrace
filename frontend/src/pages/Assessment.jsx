// One test, for staff: publish it, follow the results, then release them.
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { api, useData } from '../api'
import { useAuth } from '../auth'
import { Button, Confirm, Empty, Figures, Loaded, Outcome, Section, Table, TopicBars, plural, showDate, showPercent } from '../ui'
import { OptionList } from './Questions'
import { StaffStatus, TestForm } from './Tests'

function Results({ id }) {
  const { data, error } = useData(`/assessments/${id}/results`)
  return (
    <Loaded data={data} error={error}>
      {data && (
        <>
          <Figures items={[
            ['Submitted', data.summary.tests], ['Average score', showPercent(data.summary.average)],
            ['Pass rate', showPercent(data.summary.pass_rate)], ['Not started', data.not_started.length],
          ]} />
          <Section title="Student results">
            {data.rows.length === 0 ? <Empty>Nobody has submitted this test yet.</Empty> : (
              <Table head={['Student', 'Score', 'Outcome', 'Submitted', '']}>
                {data.rows.map((r) => (
                  <tr key={r.attempt_id}>
                    <td className="font-semibold">{r.student}</td>
                    <td className="whitespace-nowrap">{r.percent}% ({r.correct} of {r.total})</td>
                    <td><Outcome passed={r.passed} /></td>
                    <td className="whitespace-nowrap">{showDate(r.submitted_at)}</td>
                    <td><Link className="font-semibold whitespace-nowrap underline underline-offset-4" to={`/attempts/${r.attempt_id}/result`}>View answers</Link></td>
                  </tr>
                ))}
              </Table>
            )}
            {data.in_progress.length > 0 && <p className="mt-3 text-sm text-muted">Taking it now: {data.in_progress.join(', ')}</p>}
            {data.not_started.length > 0 && <p className="mt-3 text-sm text-muted">Not started: {data.not_started.join(', ')}</p>}
          </Section>
          <Section title="Class score by topic" note="The dotted line marks 50%."><TopicBars topics={data.topics} /></Section>
        </>
      )}
    </Loaded>
  )
}

export default function Assessment() {
  const { id } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const { data: test, error, reload } = useData(`/assessments/${id}`)
  const { data: topics } = useData(test && `/courses/${test.course_id}/topics`)
  const [dialog, setDialog] = useState(null)
  const close = () => setDialog(null)
  const act = (path, method = 'POST') => api(`/assessments/${id}${path}`, { method })

  if (!test) return <Loaded data={null} error={error} />
  const back = `/courses/${test.course_id}?tab=Tests`
  const isDraft = test.status === 'draft'

  return (
    <>
      <Link to={back} className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
        <ArrowLeft size={16} /> {test.course.title}
      </Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold text-balance">{test.title}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-3 text-muted">
            <StaffStatus test={test} />
            {plural(test.questions.length, 'question')}, {plural(test.duration_minutes, 'minute')}, {test.passing_percent}% to pass
          </p>
        </div>
        {user.role === 'instructor' && (
          <div className="flex flex-wrap gap-2">
            {isDraft && <Button onClick={() => setDialog('publish')}>Publish</Button>}
            {isDraft && topics && <Button look="plain" onClick={() => setDialog('edit')}>Edit</Button>}
            {isDraft && <Button look="danger" onClick={() => setDialog('delete')}>Delete</Button>}
            {!isDraft && !test.results_released && <Button onClick={() => setDialog('release')}>Release results</Button>}
          </div>
        )}
      </div>

      {!isDraft && <Results id={id} />}
      <Section title="Questions">
        <ol className="divide-y divide-line rounded-lg border border-line bg-white">
          {test.questions.map((q, i) => (
            <li key={q.id} className="px-4 py-4 sm:px-5">
              <p className="font-semibold break-words whitespace-pre-wrap">{i + 1}. {q.text}</p>
              <OptionList question={q} />
              <p className="mt-2 text-sm text-muted">{q.topic.name}, {q.difficulty}</p>
            </li>
          ))}
        </ol>
      </Section>

      {dialog === 'edit' && <TestForm courseId={test.course_id} topics={topics} test={test} onSaved={reload} onClose={close} />}
      {dialog === 'publish' && (
        <Confirm title="Publish test?" action="Publish test" onClose={close}
          message="Enrolled students can start it straight away. You cannot change the test or its questions after this."
          onConfirm={async () => { await act('/publish'); reload() }} />
      )}
      {dialog === 'release' && (
        <Confirm title="Release results?" action="Release results" onClose={close}
          message="Students will see their scores and the correct answers. The test closes, so anyone who has not started can no longer take it."
          onConfirm={async () => { await act('/release'); reload() }} />
      )}
      {dialog === 'delete' && (
        <Confirm title="Delete test?" action="Delete test" onClose={close} message="Its questions stay in the question bank."
          onConfirm={async () => { await act('', 'DELETE'); navigate(back) }} />
      )}
    </>
  )
}
