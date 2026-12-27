// The home page. Every number comes from the API, which counts database rows.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../api'
import { useAuth } from '../auth'
import { Badge, Board, BoardFigures, Button, Empty, Loaded, Outcome, Section, SkillBoard, Table, plural, showDate, showPercent, weakSummary } from '../ui'
import { StartTest } from './Tests'

export function Recommendations({ items }) {
  return (
    <ul className="divide-y divide-line rounded-lg border border-line bg-white">
      {items.map((r) => (
        <li key={r.topic_id} className="px-4 py-4 sm:px-5">
          <p className="font-bold">{r.topic} <span className="font-normal text-muted">{r.course_code}, {r.percent}%</span></p>
          <p className="mt-1">{r.reason} {r.advice}</p>
          {r.materials.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
              {r.materials.map((m) => (
                <li key={m.id}>
                  <Link to={`/courses/${r.course_id}?tab=Materials&topic=${r.topic_id}`} className="font-semibold underline underline-offset-4">
                    {m.title}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  )
}

export function ResultsTable({ rows }) {
  return (
    <Table head={['Test', 'Course', 'Score', 'Outcome', 'Submitted']}>
      {rows.map((r) => (
        <tr key={r.attempt_id}>
          <td><Link className="font-semibold underline underline-offset-4" to={`/attempts/${r.attempt_id}/result`}>{r.assessment}</Link></td>
          <td>{r.course_code}</td>
          <td className="whitespace-nowrap">{r.percent}% ({r.correct} of {r.total})</td>
          <td><Outcome passed={r.passed} /></td>
          <td className="whitespace-nowrap">{showDate(r.submitted_at)}</td>
        </tr>
      ))}
    </Table>
  )
}

function StudentDashboard() {
  const { user } = useAuth()
  const { data, error } = useData('/dashboard/student')
  const [starting, setStarting] = useState(null)
  if (!data) return <Loaded data={null} error={error} />
  const { summary, to_take: toTake, topics, recommendations, results } = data
  return (
    <>
      <Board>
        <h1 className="text-lg font-semibold text-white/80">Hello, {user.full_name.split(' ')[0]}</h1>
        <p className="mt-1 mb-6 max-w-2xl font-display text-3xl leading-tight font-bold text-balance sm:text-4xl">{weakSummary(topics)}</p>
        {topics.length > 0 && <SkillBoard topics={topics} showCourse />}
        <BoardFigures items={[
          ['Average score', showPercent(summary.average)], ['Pass rate', showPercent(summary.pass_rate)],
          ['Tests with results', summary.tests], ['Tests to take', toTake.length],
        ]} />
      </Board>
      <div className="grid gap-x-8 lg:grid-cols-[2fr_3fr]">
      <Section title="Tests to take">
        {toTake.length === 0 ? <Empty>You have no open tests. They appear here when an instructor publishes one in your courses.</Empty> : (
          <ul className="divide-y divide-line rounded-lg border border-line bg-white">
            {toTake.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                <span><span className="block font-semibold">{t.title}</span>
                  <span className="text-sm text-muted">{t.course_code}, {plural(t.duration_minutes, 'minute')}</span></span>
                <Button onClick={() => setStarting(t)}>Open test</Button>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="What to study next" note="Topics where you scored below 50%, weakest first.">
        {recommendations.length > 0 ? <Recommendations items={recommendations} /> : (
          <Empty>{topics.length ? 'Every topic is at 50% or above. Well done.' : 'Recommendations appear after your first results.'}</Empty>
        )}
      </Section>
      </div>
      <Section title="Latest results">
        {results.length === 0 ? <Empty>No results have been released yet.</Empty> : (
          <>
            <ResultsTable rows={results.slice(0, 3)} />
            <Link to="/results" className="mt-3 inline-block font-semibold underline underline-offset-4">See all results</Link>
          </>
        )}
      </Section>
      {starting && <StartTest test={starting} onClose={() => setStarting(null)} />}
    </>
  )
}

function StaffDashboard() {
  const { user } = useAuth()
  const [course, setCourse] = useState('')
  const { data: courses } = useData('/courses')
  const { data, error } = useData(`/dashboard/staff${course ? `?course_id=${course}` : ''}`)
  if (!data) return <Loaded data={null} error={error} />
  const { summary, people } = data
  const weakest = data.topics.toSorted((a, b) => a.percent - b.percent)[0]
  return (
    <>
      <Board>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold text-white/80">Hello, {user.full_name.split(' ')[0]}</h1>
        <select className="input w-auto! max-w-full text-ink" aria-label="Filter by course" value={course} onChange={(e) => setCourse(e.target.value)}>
          <option value="">{people ? 'All courses' : 'All my courses'}</option>
          {courses?.map((c) => <option key={c.id} value={c.id}>{c.code} {c.title}</option>)}
        </select>
      </div>
      <p className="mt-4 mb-6 max-w-2xl font-display text-3xl leading-tight font-bold text-balance sm:text-4xl">
        {weakest ? `${weakest.topic} is the weakest topic, at ${weakest.percent}%.` : 'Topic scores appear here after the first test.'}
      </p>
      {data.topics.length > 0 && <SkillBoard topics={data.topics} showCourse />}
      {people && (
        <p className="mt-6 text-white/75">
          Active accounts: {plural(people.student, 'student')}, {plural(people.instructor, 'instructor')}, {plural(people.admin, 'admin')}.
        </p>
      )}
      <BoardFigures items={[
        ['Average score', showPercent(summary.average)], ['Pass rate', showPercent(summary.pass_rate)],
        ['Tests submitted', summary.tests], ['Students', summary.students], ['Courses', summary.courses],
        ['Questions to review', summary.to_review],
      ]} />
      </Board>
      <Section title="Tests">
        {data.tests.length === 0 ? <Empty>No test has been submitted yet.</Empty> : (
          <Table head={['Test', 'Course', 'Submitted', 'Average', 'Pass rate', 'Results']}>
            {data.tests.map((t) => (
              <tr key={t.id}>
                <td><Link className="font-semibold underline underline-offset-4" to={`/assessments/${t.id}`}>{t.title}</Link></td>
                <td>{t.course_code}</td><td>{t.tests}</td><td>{t.average}%</td><td>{t.pass_rate}%</td>
                <td>{t.results_released ? 'Released' : 'Not released'}</td>
              </tr>
            ))}
          </Table>
        )}
      </Section>
      <Section title="Students" note="Weak topics are those below 50%.">
        {data.students.length === 0 ? <Empty>No students are enrolled yet.</Empty> : (
          <Table head={['Student', 'Course', 'Tests', 'Average', 'Weak topics']}>
            {data.students.map((s) => (
              <tr key={`${s.id}-${s.course_code}`}>
                <td className="font-semibold">{s.name}</td><td>{s.course_code}</td><td>{s.tests}</td>
                <td className="whitespace-nowrap">{showPercent(s.average)}</td>
                <td>
                  <span className="flex flex-wrap gap-1.5">
                    {s.weak_topics.map((t) => <Badge key={t} look="bad">{t}</Badge>)}
                    {s.tests > 0 && s.weak_topics.length === 0 && 'None'}
                  </span>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Section>
    </>
  )
}

export default function Dashboard() {
  return useAuth().user.role === 'student' ? <StudentDashboard /> : <StaffDashboard />
}
