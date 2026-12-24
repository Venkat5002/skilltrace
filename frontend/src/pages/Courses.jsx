import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { api, useData, useDebounced } from '../api'
import { useAuth } from '../auth'
import { Button, Field, Form, Loaded, Modal, plural } from '../ui'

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
      <input className="input mb-5 sm:max-w-xs" type="search" aria-label="Search courses"
        placeholder="Search by title or code" value={search} onChange={(e) => setSearch(e.target.value)} />

      <Loaded data={data} error={error} empty={empty}>
        <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
          {data?.map((c) => (
            <li key={c.id}>
              <Link to={`/courses/${c.id}`} className="grid gap-x-6 gap-y-1 px-4 py-4 hover:bg-chalk sm:grid-cols-[5rem_1fr_auto] sm:px-5">
                <span className="font-semibold text-muted">{c.code}</span>
                <span>
                  <span className="block font-bold">{c.title}</span>
                  <span className="block text-sm text-muted">{c.description}</span>
                </span>
                <span className="text-sm text-muted sm:text-right">
                  <span className="block">{c.instructor?.full_name ?? 'No instructor'}</span>
                  {plural(c.material_count, 'material')}
                  {user.role !== 'student' && `, ${plural(c.student_count, 'student')}`}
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
