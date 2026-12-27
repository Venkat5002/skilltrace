// The student's released results and topic scores. Uses the same data as the dashboard.
import { useState } from 'react'
import { useData } from '../api'
import { Empty, Figures, Loaded, Section, TopicBars, showPercent } from '../ui'
import { ResultsTable } from './Dashboard'

export default function MyResults() {
  const { data, error } = useData('/dashboard/student')
  const [course, setCourse] = useState('')
  const [outcome, setOutcome] = useState('')
  if (!data) return <Loaded data={null} error={error} />

  const { summary, topics, results } = data
  const codes = [...new Set(results.map((r) => r.course_code))].sort()
  const rows = results.filter((r) => (!course || r.course_code === course) && (!outcome || r.passed === (outcome === 'pass')))
  return (
    <>
      <h1 className="text-3xl font-bold">Results</h1>
      <p className="mt-2 mb-5 text-muted">Scores appear here after your instructor releases them.</p>
      <Figures items={[
        ['Average score', showPercent(summary.average)], ['Pass rate', showPercent(summary.pass_rate)],
        ['Tests with results', summary.tests],
      ]} />
      <Section title="Tests">
        {results.length === 0 ? <Empty>No results have been released yet.</Empty> : (
          <>
            <div className="mb-3 flex flex-wrap gap-3">
              <select className="input w-auto!" aria-label="Filter by course" value={course} onChange={(e) => setCourse(e.target.value)}>
                <option value="">All courses</option>
                {codes.map((c) => <option key={c}>{c}</option>)}
              </select>
              <select className="input w-auto!" aria-label="Filter by outcome" value={outcome} onChange={(e) => setOutcome(e.target.value)}>
                <option value="">Pass and fail</option>
                <option value="pass">Pass</option>
                <option value="fail">Fail</option>
              </select>
            </div>
            {rows.length === 0 ? <Empty>Nothing matches these filters.</Empty> : <ResultsTable rows={rows} />}
          </>
        )}
      </Section>
      <Section title="Topic scores" note="The dotted line is 50%. Topics below it get study recommendations on your dashboard.">
        <TopicBars topics={topics.filter((t) => !course || t.course_code === course)} showCourse />
      </Section>
    </>
  )
}
