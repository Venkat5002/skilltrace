// Every learning material from all of the student's courses, in one place.
// All of it is loaded once, so searching and filtering are instant.
import { useState } from 'react'
import { useData } from '../api'
import MaterialList from '../MaterialList'
import { Empty, Loaded, courseColor, plural } from '../ui'

export default function Learn() {
  const { data, error } = useData('/my/materials')
  const { data: progress } = useData('/dashboard/student')
  const [search, setSearch] = useState('')
  const [course, setCourse] = useState('')
  const [onlyWeak, setOnlyWeak] = useState(false)

  const weakTopics = new Map(progress?.topics.filter((t) => t.weak).map((t) => [t.topic_id, t.percent]))
  const words = search.trim().toLowerCase()
  const shown = (data ?? []).filter((m) =>
    (!course || m.course.id === Number(course))
    && (!onlyWeak || weakTopics.has(m.topic?.id))
    && (!words || `${m.title} ${m.topic?.name ?? ''} ${m.description}`.toLowerCase().includes(words)))
  const courses = [...new Map((data ?? []).map((m) => [m.course.id, m.course])).values()]

  return (
    <>
      <h1 className="text-3xl font-bold">Learn</h1>
      <p className="mt-2 mb-5 text-muted">Notes, files and links from all your courses.</p>
      <Loaded data={data} error={error} empty="No materials yet. They appear here when an instructor adds them to your courses.">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <input className="input sm:max-w-xs" type="search" aria-label="Search materials" placeholder="Search by title or topic"
            value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className="input sm:w-60" aria-label="Filter by course" value={course} onChange={(e) => setCourse(e.target.value)}>
            <option value="">All courses</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.code} {c.title}</option>)}
          </select>
          {weakTopics.size > 0 && (
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" className="size-4 accent-board" checked={onlyWeak} onChange={(e) => setOnlyWeak(e.target.checked)} />
              Only my weak topics
            </label>
          )}
        </div>
        {shown.length === 0 && <div className="mt-6"><Empty>Nothing matches these filters.</Empty></div>}
        {courses.map((c) => {
          const items = shown.filter((m) => m.course.id === c.id)
          return items.length > 0 && (
            <section key={c.id} className="mt-8">
              <h2 className="mb-3 border-l-8 pl-3 text-xl font-bold" style={{ borderColor: courseColor(c.id) }}>
                {c.title} <span className="font-sans text-sm font-normal text-muted">{c.code}, {plural(items.length, 'material')}</span>
              </h2>
              <MaterialList items={items} weakTopics={weakTopics} />
            </section>
          )
        })}
      </Loaded>
    </>
  )
}
