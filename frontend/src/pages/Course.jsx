import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Download, ExternalLink, FileText, Plus } from 'lucide-react'
import { api, downloadFile, useData, useDebounced } from '../api'
import { useAuth } from '../auth'
import { Button, Confirm, ErrorNote, Field, Form, Loaded, Modal, courseColor } from '../ui'
import { CourseForm } from './Courses'
import Questions from './Questions'
import Tests from './Tests'

// ------------------------------------------------------------------ materials

function MaterialForm({ base, topics, onSaved, onClose }) {
  const [kind, setKind] = useState('text')

  async function save(form) {
    if (!form.get('topic_id')) form.delete('topic_id')
    await api(`${base}/materials`, { method: 'POST', body: form })
    onSaved()
    onClose()
  }

  return (
    <Modal title="Add material" onClose={onClose} wide>
      <Form onSubmit={save} submitLabel="Add material">
        <Field label="Title"><input className="input" name="title" required minLength={2} maxLength={160} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Type">
            <select className="input" name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="text">Written notes</option>
              <option value="file">File</option>
              <option value="link">Web link</option>
            </select>
          </Field>
          <Field label="Topic">
            <select className="input" name="topic_id">
              <option value="">No topic</option>
              {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </Field>
        </div>
        {kind === 'text' && (
          <Field label="Notes"><textarea className="input" name="content_text" rows={8} required maxLength={200000} /></Field>
        )}
        {kind === 'file' && (
          <Field label="File" hint="PDF, TXT or MD, up to 4 MB.">
            <input className="input" name="file" type="file" accept=".pdf,.txt,.md" required />
          </Field>
        )}
        {kind === 'link' && (
          <Field label="Link"><input className="input" name="url" type="url" placeholder="https://" required maxLength={1000} /></Field>
        )}
        <Field label="Short description (optional)">
          <input className="input" name="description" maxLength={2000} />
        </Field>
      </Form>
    </Modal>
  )
}

function Reader({ base, id, title, onClose }) {
  const { data, error } = useData(`${base}/materials/${id}`)
  return (
    <Modal title={title} onClose={onClose} wide>
      <Loaded data={data} error={error}>
        <div className="leading-relaxed break-words whitespace-pre-wrap">{data?.content_text}</div>
      </Loaded>
    </Modal>
  )
}

function Materials({ base, canEdit, topics }) {
  const [urlParams] = useSearchParams()
  const [search, setSearch] = useState('')
  // A recommendation links here with its topic already chosen.
  const [topic, setTopic] = useState(urlParams.get('topic') ?? '')
  const [dialog, setDialog] = useState(null) // { type: 'add' | 'read' | 'delete', item }
  const [actionError, setActionError] = useState(null)

  const params = new URLSearchParams({ search: useDebounced(search) })
  if (topic) params.set('topic_id', topic)
  const { data, error, reload } = useData(`${base}/materials?${params}`)
  const close = () => setDialog(null)

  async function download(item) {
    setActionError(null)
    try {
      await downloadFile(`${base}/materials/${item.id}/download`, item.file_name)
    } catch (e) {
      setActionError(e.message)
    }
  }

  return (
    <section>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <input className="input sm:max-w-xs" type="search" aria-label="Search materials" placeholder="Search materials"
          value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="input sm:w-52" aria-label="Filter by topic" value={topic} onChange={(e) => setTopic(e.target.value)}>
          <option value="">All topics</option>
          {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        {canEdit && (
          <Button className="sm:ml-auto" onClick={() => setDialog({ type: 'add' })}><Plus size={16} /> Add material</Button>
        )}
      </div>
      <ErrorNote>{actionError}</ErrorNote>
      <Loaded data={data} error={error} empty={search || topic ? 'Nothing matches these filters.' : 'No materials here yet.'}>
        <ul className="divide-y divide-line rounded-lg border border-line bg-white">
          {data?.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
              <div className="min-w-0 flex-1 basis-56">
                <p className="font-semibold break-words">{m.title}</p>
                <p className="text-sm break-words text-muted">
                  {[m.topic?.name, m.file_name, m.description].filter(Boolean).join(' · ')}
                </p>
              </div>
              <div className="flex gap-2">
                {m.kind === 'text' && (
                  <Button look="plain" onClick={() => setDialog({ type: 'read', item: m })}><FileText size={16} /> Read</Button>
                )}
                {m.kind === 'file' && (
                  <Button look="plain" onClick={() => download(m)}><Download size={16} /> Download</Button>
                )}
                {m.kind === 'link' && (
                  <a href={m.url} target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-md border border-line px-3.5 py-2 text-sm font-semibold hover:bg-chalk">
                    <ExternalLink size={16} /> Open
                  </a>
                )}
                {canEdit && <Button look="danger" onClick={() => setDialog({ type: 'delete', item: m })}>Delete</Button>}
              </div>
            </li>
          ))}
        </ul>
      </Loaded>
      {dialog?.type === 'add' && <MaterialForm base={base} topics={topics} onSaved={reload} onClose={close} />}
      {dialog?.type === 'read' && <Reader base={base} id={dialog.item.id} title={dialog.item.title} onClose={close} />}
      {dialog?.type === 'delete' && (
        <Confirm title="Delete material?" message={`"${dialog.item.title}" will be removed for every student. This cannot be undone.`}
          action="Delete material" onClose={close}
          onConfirm={async () => {
            await api(`${base}/materials/${dialog.item.id}`, { method: 'DELETE' })
            reload()
          }} />
      )}
    </section>
  )
}

// ------------------------------------------------------------------ topics

function Topics({ base, canEdit, topics, reload }) {
  const [error, setError] = useState(null)
  const [formKey, setFormKey] = useState(0) // changing the key empties the form

  async function add(form) {
    await api(`${base}/topics`, { method: 'POST', body: { name: form.get('name') } })
    setFormKey((k) => k + 1)
    reload()
  }
  async function remove(topic) {
    setError(null)
    try {
      await api(`${base}/topics/${topic.id}`, { method: 'DELETE' })
      reload()
    } catch (e) {
      setError(e.message)
    }
  }

  return (
    <section className="max-w-xl space-y-4">
      {canEdit && (
        <Form key={formKey} onSubmit={add} submitLabel="Add topic">
          <Field label="New topic" hint="Each question belongs to a topic, so scores can be shown topic by topic.">
            <input className="input" name="name" required minLength={2} maxLength={120} />
          </Field>
        </Form>
      )}
      <ErrorNote>{error}</ErrorNote>
      <Loaded data={topics} empty="No topics yet.">
        <ul className="divide-y divide-line rounded-lg border border-line bg-white">
          {topics.map((t) => (
            <li key={t.id} className="flex min-h-14 items-center justify-between gap-3 px-4 py-2 sm:px-5">
              <span className="font-semibold">{t.name}</span>
              {canEdit && <Button look="danger" onClick={() => remove(t)}>Delete</Button>}
            </li>
          ))}
        </ul>
      </Loaded>
    </section>
  )
}

// ------------------------------------------------------------------ students

function EnrollForm({ base, enrolled, onSaved, onClose }) {
  const { data, error } = useData('/users?role=student&active=true')
  const available = data?.filter((s) => !enrolled.some((e) => e.id === s.id))

  async function save(form) {
    const student_ids = form.getAll('student').map(Number)
    if (student_ids.length === 0) throw new Error('Select at least one student')
    await api(`${base}/students`, { method: 'POST', body: { student_ids } })
    onSaved()
    onClose()
  }

  return (
    <Modal title="Enroll students" onClose={onClose}>
      <Loaded data={available} error={error} empty="Every active student is already enrolled.">
        <Form onSubmit={save} submitLabel="Enroll selected">
          <div className="max-h-72 divide-y divide-line overflow-y-auto rounded-md border border-line">
            {available?.map((s) => (
              <label key={s.id} className="flex items-center gap-3 px-3 py-2.5 hover:bg-chalk">
                <input type="checkbox" name="student" value={s.id} className="size-4 accent-board" />
                <span className="min-w-0">
                  <span className="block font-semibold">{s.full_name}</span>
                  <span className="block truncate text-sm text-muted">{s.email}</span>
                </span>
              </label>
            ))}
          </div>
        </Form>
      </Loaded>
    </Modal>
  )
}

function Students({ base, isAdmin }) {
  const { data, error, reload } = useData(`${base}/students`)
  const [enrolling, setEnrolling] = useState(false)
  const [removing, setRemoving] = useState(null)
  return (
    <section>
      {isAdmin && data && (
        <Button className="mb-4" onClick={() => setEnrolling(true)}><Plus size={16} /> Enroll students</Button>
      )}
      <Loaded data={data} error={error} empty="No students are enrolled yet.">
        <ul className="divide-y divide-line rounded-lg border border-line bg-white">
          {data?.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
              <span className="min-w-0">
                <span className="block font-semibold">{s.full_name}</span>
                <span className="block truncate text-sm text-muted">{s.email}</span>
              </span>
              {isAdmin && <Button look="danger" onClick={() => setRemoving(s)}>Remove</Button>}
            </li>
          ))}
        </ul>
      </Loaded>
      {enrolling && <EnrollForm base={base} enrolled={data} onSaved={reload} onClose={() => setEnrolling(false)} />}
      {removing && (
        <Confirm title="Remove student?" message={`${removing.full_name} will lose access to this course.`}
          action="Remove student" onClose={() => setRemoving(null)}
          onConfirm={async () => {
            await api(`${base}/students/${removing.id}`, { method: 'DELETE' })
            reload()
          }} />
      )}
    </section>
  )
}

// ------------------------------------------------------------------ page

export default function Course() {
  const { id } = useParams()
  const base = `/courses/${id}`
  const { user } = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [dialog, setDialog] = useState(null)
  const { data: course, error, reload } = useData(base)
  const { data: topics, error: topicsError, reload: reloadTopics } = useData(`${base}/topics`)

  const isAdmin = user.role === 'admin'
  const canEdit = user.role === 'instructor'
  const tabs = {
    admin: ['Materials', 'Tests', 'Topics', 'Students'],
    instructor: ['Materials', 'Questions', 'Tests', 'Topics', 'Students'],
    student: ['Materials', 'Tests', 'Topics'],
  }[user.role]
  // The tab is kept in the address, so the back button and links can return to it.
  const tab = tabs.includes(params.get('tab')) ? params.get('tab') : 'Materials'

  return (
    <>
      <Link to="/courses" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
        <ArrowLeft size={16} /> All courses
      </Link>
      {/* Passed as an object so that an empty topic list is not mistaken for an empty page. */}
      <Loaded data={course && topics && { ready: true }} error={error || topicsError} />
      {course && topics && (
        <>
          <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 border-l-8 pl-4" style={{ borderColor: courseColor(course.id) }}>
              <h1 className="text-3xl font-bold text-balance">{course.title}</h1>
              <p className="mt-1 text-muted">{course.code}, taught by {course.instructor?.full_name ?? 'nobody yet'}</p>
              <p className="mt-3 max-w-prose">{course.description}</p>
            </div>
            {isAdmin && (
              <div className="flex gap-2">
                <Button look="plain" onClick={() => setDialog('edit')}>Edit</Button>
                <Button look="danger" onClick={() => setDialog('delete')}>Delete</Button>
              </div>
            )}
          </div>
          <div className="mb-5 flex gap-5 overflow-x-auto overflow-y-hidden border-b border-line">
            {tabs.map((t) => (
              <button key={t} type="button" onClick={() => setParams({ tab: t }, { replace: true })} aria-current={t === tab ? 'true' : undefined}
                className={`border-b-3 px-1 pb-2.5 font-semibold ${t === tab ? 'border-marker' : 'border-transparent text-muted hover:text-ink'}`}>
                {t}
              </button>
            ))}
          </div>
          {tab === 'Materials' && <Materials base={base} canEdit={canEdit} topics={topics} />}
          {tab === 'Questions' && <Questions base={base} topics={topics} />}
          {tab === 'Tests' && <Tests courseId={course.id} topics={topics} />}
          {tab === 'Topics' && <Topics base={base} canEdit={canEdit} topics={topics} reload={reloadTopics} />}
          {tab === 'Students' && <Students base={base} isAdmin={isAdmin} />}

          {dialog === 'edit' && <CourseForm course={course} onSaved={reload} onClose={() => setDialog(null)} />}
          {dialog === 'delete' && (
            <Confirm title="Delete course?" action="Delete course" onClose={() => setDialog(null)}
              message={`"${course.title}" and its materials, topics and enrolments will be removed. This cannot be undone.`}
              onConfirm={async () => {
                await api(base, { method: 'DELETE' })
                navigate('/courses')
              }} />
          )}
        </>
      )}
    </>
  )
}
