import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Download } from 'lucide-react'
import { downloadFile, useData, useDebounced } from '../api'
import { Button, Empty, ErrorNote, Field, Figures, Loaded, Outcome, Section, Table, TopicBars, showDate, showPercent } from '../ui'

// Turn a chosen day into an exact moment in the user's own time zone.
function dayStart(day, plusDays = 0) {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d + plusDays).toISOString()
}

export default function Reports() {
  const { data: courses } = useData('/courses')
  const [filters, setFilters] = useState({ course_id: '', passed: '', from: '', to: '', search: '' })
  const [downloadError, setDownloadError] = useState(null)
  const set = (key) => (e) => setFilters({ ...filters, [key]: e.target.value })

  const params = new URLSearchParams({ search: useDebounced(filters.search) })
  if (filters.course_id) params.set('course_id', filters.course_id)
  if (filters.passed) params.set('passed', filters.passed)
  if (filters.from) params.set('submitted_from', dayStart(filters.from))
  if (filters.to) params.set('submitted_before', dayStart(filters.to, 1)) // includes the whole last day
  const { data, error } = useData(`/reports/results?${params}`)

  async function download() {
    setDownloadError(null)
    try {
      await downloadFile(`/reports/results.csv?${params}`, 'results.csv')
    } catch (e) {
      setDownloadError(e.message)
    }
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Results report</h1>
        <Button onClick={download} disabled={!data?.rows.length}><Download size={16} /> Download CSV</Button>
      </div>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Field label="Student"><input className="input" type="search" placeholder="Name or email" value={filters.search} onChange={set('search')} /></Field>
        <Field label="Course">
          <select className="input" value={filters.course_id} onChange={set('course_id')}>
            <option value="">All courses</option>
            {courses?.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}
          </select>
        </Field>
        <Field label="Outcome">
          <select className="input" value={filters.passed} onChange={set('passed')}>
            <option value="">Pass and fail</option>
            <option value="true">Pass</option>
            <option value="false">Fail</option>
          </select>
        </Field>
        <Field label="From"><input className="input" type="date" value={filters.from} onChange={set('from')} /></Field>
        <Field label="To"><input className="input" type="date" value={filters.to} onChange={set('to')} /></Field>
      </div>
      <ErrorNote>{downloadError}</ErrorNote>
      <Loaded data={data} error={error}>
        {data && (
          <>
            <Figures items={[
              ['Tests submitted', data.summary.tests], ['Average score', showPercent(data.summary.average)],
              ['Pass rate', showPercent(data.summary.pass_rate)],
            ]} />
            <Section title="Results">
              {data.rows.length === 0 ? <Empty>No results match these filters.</Empty> : (
                <Table head={['Student', 'Course', 'Test', 'Score', 'Outcome', 'Submitted']}>
                  {data.rows.map((r) => (
                    <tr key={r.attempt_id}>
                      <td><Link className="font-semibold underline underline-offset-4" to={`/attempts/${r.attempt_id}/result`}>{r.student}</Link></td>
                      <td>{r.course_code}</td><td>{r.assessment}</td>
                      <td className="whitespace-nowrap">{r.percent}% ({r.correct} of {r.total})</td>
                      <td><Outcome passed={r.passed} /></td>
                      <td className="whitespace-nowrap">{showDate(r.submitted_at)}</td>
                    </tr>
                  ))}
                </Table>
              )}
            </Section>
            <Section title="Score by topic" note="For the results shown above."><TopicBars topics={data.topics} showCourse /></Section>
          </>
        )}
      </Loaded>
    </>
  )
}
