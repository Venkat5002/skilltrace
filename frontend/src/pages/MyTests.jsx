// Every test from all of the student's courses, grouped by what to do next.
import { useState } from 'react'
import { useData } from '../api'
import { Empty, Loaded, Section, courseColor, plural } from '../ui'
import { StartTest, StudentAction } from './Tests'

const GROUPS = [
  ['To take', ['in_progress', 'open'], 'No test is open right now.'],
  ['Waiting for results', ['submitted'], null],
  ['Finished', ['released', 'closed'], 'Tests appear here after your instructor releases the results.'],
]

export default function MyTests() {
  const { data, error } = useData('/my/tests')
  const [course, setCourse] = useState('')
  const [starting, setStarting] = useState(null)
  const shown = (data ?? []).filter((t) => !course || t.course_code === course)
  const codes = [...new Set((data ?? []).map((t) => t.course_code))].sort()

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Tests</h1>
        {codes.length > 1 && (
          <select className="input w-auto!" aria-label="Filter by course" value={course} onChange={(e) => setCourse(e.target.value)}>
            <option value="">All courses</option>
            {codes.map((c) => <option key={c}>{c}</option>)}
          </select>
        )}
      </div>
      <p className="mt-2 text-muted">You can take each test once. The timer keeps running if you close the page.</p>
      <div className="mt-6 empty:hidden">
        <Loaded data={data} error={error} empty="No tests yet. They appear here when an instructor publishes one in your courses." />
      </div>
      {data?.length > 0 && GROUPS.map(([title, states, empty]) => {
        const tests = shown.filter((t) => states.includes(t.state))
        if (tests.length === 0 && !empty) return null
        return (
          <Section key={title} title={title}>
            {tests.length === 0 ? <Empty>{empty}</Empty> : (
              <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
                {tests.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 border-l-8 px-4 py-3.5"
                    style={{ borderLeftColor: courseColor(t.course_id) }}>
                    <div className="min-w-0 flex-1 basis-60">
                      <p className="font-semibold">{t.title}</p>
                      <p className="text-sm text-muted">
                        {t.course_code}, {plural(t.question_count, 'question')}, {plural(t.duration_minutes, 'minute')}, {t.passing_percent}% to pass
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3"><StudentAction test={t} onStart={setStarting} /></div>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        )
      })}
      {starting && <StartTest test={starting} onClose={() => setStarting(null)} />}
    </>
  )
}
