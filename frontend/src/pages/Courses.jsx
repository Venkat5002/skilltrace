import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { api, prefetch, useData, useDebounced } from '../api'
import { useAuth } from '../auth'
import { Button, Field, Form, Loaded, Modal, courseColor, plural } from '../ui'

export function CourseForm({ course, onSaved, onClose }) {
  const { data: instructors, error } = useData('/users?role=instructor&active=true')
  const current = course?.instructor
  // Keep the present instructor in the list even if their account is now inactive.
  const options = instructors && current && !instructors.some((i) => i.id === current.id)
    ? [current, ...instructors] : instructors

  async function save(form) {
    const body = Object.fromEntries(form)
    body.instructor_id = body.instructor_id ? Number(body.instructor_id) : null
    await api(course ? `/courses/${course.id}` : '/courses', { method: course ? 'PUT' : 'POST', body })
    onSaved()
    onClose()
  }

  return (
    <Modal title={course ? 'Edit course' : 'Add course'} onClose={onClose}>
      <Loaded data={options && { options }} error={error}>
        <Form onSubmit={save} submitLabel={course ? 'Save changes' : 'Add course'}>
          <Field label="Course code">
            <input className="input" name="code" required minLength={2} maxLength={20} defaultValue={course?.code} />
          </Field>
          <Field label="Title">
            <input className="input" name="title" required minLength={2} maxLength={160} defaultValue={course?.title} />
          </Field>
          <Field label="Description">
            <textarea className="input" name="description" rows={3} maxLength={5000} defaultValue={course?.description} />
          </Field>
          <Field label="Instructor">
            <select className="input" name="instructor_id" defaultValue={current?.id ?? ''}>
              <option value="">Not assigned yet</option>
              {options?.map((i) => <option key={i.id} value={i.id}>{i.full_name}</option>)}
            </select>
          </Field>
        </Form>
      </Loaded>
    </Modal>
  )
}

const loadCourse = (id) => prefetch(...['', '/topics', '/materials?search=', '/assessments'].map((end) => `/courses/${id}${end}`))

export default function Courses() {
  const { user } = useAuth()
  const [search, setSearch] = useState('')
  const [adding, setAdding] = useState(false)
  const query = useDebounced(search)
  const { data, error, reload } = useData(`/courses?search=${encodeURIComponent(query)}`)

  const empty = query ? 'No course matches your search.' : {
    admin: 'No courses yet. Add the first one.',
    instructor: 'No courses are assigned to you yet. The admin can assign one.',
    student: 'You are not enrolled in a course yet. The admin can enroll you.',
  }[user.role]

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">{user.role === 'admin' ? 'Courses' : 'My courses'}</h1>
        {user.role === 'admin' && <Button onClick={() => setAdding(true)}><Plus size={16} /> Add course</Button>}
      </div>
      <p className="-mt-4 mb-5 text-muted">{{
        admin: 'Every course on the platform.',
        instructor: 'The courses you teach. The admin assigns them.',
        student: 'The courses you are enrolled in. The admin adds you to more.',
      }[user.role]}</p>
      <input className="input mb-5 sm:max-w-xs" type="search" aria-label="Search courses"
        placeholder="Search by title or code" value={search} onChange={(e) => setSearch(e.target.value)} />

      <Loaded data={data} error={error} empty={empty}>
        <ul className="grid gap-5 md:grid-cols-2">
          {data?.map((c) => (
            <li key={c.id}>
              <Link to={`/courses/${c.id}`} onPointerEnter={() => loadCourse(c.id)} onFocus={() => loadCourse(c.id)} className="flex h-full overflow-hidden rounded-r-xl rounded-l-sm border border-line bg-white hover:border-board">
                <span className="w-5 shrink-0" style={{ background: courseColor(c.id) }} aria-hidden="true" />
                <span className="flex min-w-0 flex-1 flex-col p-5">
                  <span className="text-sm font-semibold text-muted">{c.code}</span>
                  <span className="mt-0.5 font-display text-2xl leading-tight font-bold">{c.title}</span>
                  <span className="mt-2 mb-5 text-muted">{c.description}</span>
                  <span className="mt-auto flex flex-wrap justify-between gap-x-4 gap-y-1 border-t border-line pt-3 text-sm">
                    <span className="font-semibold">{c.instructor?.full_name ?? 'No instructor'}</span>
                    <span className="text-muted">
                      {plural(c.material_count, 'material')}
                      {user.role !== 'student' && `, ${plural(c.student_count, 'student')}`}
                    </span>
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Loaded>
      {adding && <CourseForm onSaved={reload} onClose={() => setAdding(false)} />}
    </>
  )
}
