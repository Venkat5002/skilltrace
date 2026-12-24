// The instructor's question bank: write questions, generate them with AI, approve or reject.
import { useState } from 'react'
import { Check, Plus, Sparkles } from 'lucide-react'
import { api, useData, useDebounced } from '../api'
import { Badge, Button, Confirm, ErrorNote, Field, Form, Loaded, Modal, plural } from '../ui'

const DIFFICULTIES = ['easy', 'medium', 'hard']
const STATUS = {
  draft: ['wait', 'Needs review'],
  approved: ['good', 'Approved'],
  rejected: ['bad', 'Rejected'],
}

function TopicAndDifficulty({ topics, question }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Topic">
        <select className="input" name="topic_id" required defaultValue={question?.topic.id}>
          {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </Field>
      <Field label="Difficulty">
        <select className="input capitalize" name="difficulty" defaultValue={question?.difficulty ?? 'medium'}>
          {DIFFICULTIES.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
      </Field>
    </div>
  )
}

function QuestionForm({ base, topics, question, onSaved, onClose }) {
  const [options, setOptions] = useState(question?.options ?? ['', '', '', ''])
  const [correct, setCorrect] = useState(question?.correct_index ?? 0)

  async function save(form) {
    await api(question ? `${base}/questions/${question.id}` : `${base}/questions`, {
      method: question ? 'PUT' : 'POST',
      body: {
        text: form.get('text'), explanation: form.get('explanation'), options, correct_index: correct,
        topic_id: Number(form.get('topic_id')), difficulty: form.get('difficulty'),
      },
    })
    onSaved()
    onClose()
  }

  return (
    <Modal title={question ? 'Edit question' : 'Write a question'} onClose={onClose} wide>
      <Form onSubmit={save} submitLabel={question ? 'Save changes' : 'Add question'}>
        <Field label="Question">
          <textarea className="input" name="text" rows={3} required minLength={5} maxLength={2000} defaultValue={question?.text} />
        </Field>
        <fieldset>
          <legend className="mb-1 text-sm font-semibold">Options (select the correct one)</legend>
          <div className="space-y-2">
            {options.map((option, i) => (
              <div key={i} className="flex items-center gap-3">
                <input type="radio" name="correct" checked={correct === i} onChange={() => setCorrect(i)}
                  aria-label={`Option ${i + 1} is correct`} className="size-4 accent-board" />
                <input className="input" aria-label={`Option ${i + 1}`} required maxLength={500} value={option}
                  onChange={(e) => setOptions(options.map((o, n) => (n === i ? e.target.value : o)))} />
              </div>
            ))}
          </div>
        </fieldset>
        <Field label="Explanation" hint="Students see this after results are released.">
          <textarea className="input" name="explanation" rows={2} maxLength={2000} defaultValue={question?.explanation} />
        </Field>
        <TopicAndDifficulty topics={topics} question={question} />
      </Form>
    </Modal>
  )
}

function GenerateForm({ base, topics, onSaved, onClose }) {
  const { data, error } = useData(`${base}/materials`)
  const readable = data?.filter((m) => m.kind !== 'link')

  async function generate(form) {
    const made = await api(`${base}/questions/generate`, {
      method: 'POST',
      body: {
        topic_id: Number(form.get('topic_id')), difficulty: form.get('difficulty'), count: Number(form.get('count')),
        material_id: form.get('material_id') ? Number(form.get('material_id')) : null,
      },
    })
    onSaved(made.length)
    onClose()
  }

  return (
    <Modal title="Generate questions with AI" onClose={onClose}>
      <Loaded data={readable && { ready: true }} error={error}>
        <Form onSubmit={generate} submitLabel="Generate questions">
          <TopicAndDifficulty topics={topics} />
          <Field label="Base them on" hint="With a material selected, the AI uses only the facts in it.">
            <select className="input" name="material_id">
              <option value="">The topic in general</option>
              {readable?.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
            </select>
          </Field>
          <Field label="How many (1 to 10)">
            <input className="input" name="count" type="number" min={1} max={10} required defaultValue={5} />
          </Field>
          <p className="text-sm text-muted">
            This can take up to a minute. New questions wait for your review, and students cannot see them until you approve them and publish a test.
          </p>
        </Form>
      </Loaded>
    </Modal>
  )
}

export function OptionList({ question }) {
  return (
    <ul className="mt-2 grid gap-1 sm:grid-cols-2">
      {question.options.map((option, i) => (
        <li key={i} className={`flex gap-2 ${i === question.correct_index ? 'font-semibold text-emerald-800' : 'text-muted'}`}>
          <span className="mt-0.5 w-4 shrink-0">{i === question.correct_index && <Check size={16} aria-label="Correct answer" />}</span>
          <span className="min-w-0 break-words">{option}</span>
        </li>
      ))}
    </ul>
  )
}

export default function Questions({ base, topics }) {
  const [filters, setFilters] = useState({ status: '', topic_id: '', difficulty: '' })
  const [search, setSearch] = useState('')
  const [dialog, setDialog] = useState(null) // { type: 'write' | 'generate' | 'delete', question }
  const [message, setMessage] = useState(null)
  const [actionError, setActionError] = useState(null)

  const params = new URLSearchParams({ search: useDebounced(search) })
  Object.entries(filters).forEach(([key, value]) => value && params.set(key, value))
  const { data, error, reload } = useData(`${base}/questions?${params}`)
  const setFilter = (key) => (e) => setFilters({ ...filters, [key]: e.target.value })
  const close = () => setDialog(null)

  async function setStatus(question, status) {
    setActionError(null)
    try {
      await api(`${base}/questions/${question.id}/status`, { method: 'POST', body: { status } })
      reload()
    } catch (e) {
      setActionError(e.message)
    }
  }

  if (topics.length === 0) return <p className="text-muted">Add a topic first. Every question belongs to one.</p>

  return (
    <section>
      <div className="mb-4 flex flex-wrap gap-3">
        <Button onClick={() => setDialog({ type: 'generate' })}><Sparkles size={16} /> Generate with AI</Button>
        <Button look="plain" onClick={() => setDialog({ type: 'write' })}><Plus size={16} /> Write a question</Button>
      </div>
      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        <input className="input" type="search" aria-label="Search questions" placeholder="Search questions" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="input" aria-label="Filter by status" value={filters.status} onChange={setFilter('status')}>
          <option value="">Any status</option>
          {Object.entries(STATUS).map(([value, [, label]]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <select className="input" aria-label="Filter by topic" value={filters.topic_id} onChange={setFilter('topic_id')}>
          <option value="">All topics</option>
          {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <select className="input" aria-label="Filter by difficulty" value={filters.difficulty} onChange={setFilter('difficulty')}>
          <option value="">Any difficulty</option>
          {DIFFICULTIES.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
      </div>
      <div className="mb-3 space-y-3 empty:hidden">
        {message && <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{message}</p>}
        <ErrorNote>{actionError}</ErrorNote>
      </div>

      <Loaded data={data} error={error} empty="No questions match these filters.">
        <ul className="divide-y divide-line rounded-lg border border-line bg-white">
          {data?.map((q) => (
            <li key={q.id} className="px-4 py-4 sm:px-5">
              <div className="mb-1.5 flex flex-wrap items-center gap-2 text-sm text-muted">
                <Badge look={STATUS[q.status][0]}>{STATUS[q.status][1]}</Badge>
                <span>{q.topic.name}, <span>{q.difficulty}</span>{q.source === 'ai' && ', written by AI'}</span>
              </div>
              <p className="font-semibold break-words whitespace-pre-wrap">{q.text}</p>
              <OptionList question={q} />
              {q.explanation && <p className="mt-2 text-sm text-muted">{q.explanation}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {q.status !== 'approved' && <Button onClick={() => setStatus(q, 'approved')}>Approve</Button>}
                <Button look="plain" onClick={() => setDialog({ type: 'write', question: q })}>Edit</Button>
                {q.status === 'draft' && <Button look="danger" onClick={() => setStatus(q, 'rejected')}>Reject</Button>}
                <Button look="danger" onClick={() => setDialog({ type: 'delete', question: q })}>Delete</Button>
              </div>
            </li>
          ))}
        </ul>
      </Loaded>

      {dialog?.type === 'write' && (
        <QuestionForm base={base} topics={topics} question={dialog.question} onSaved={reload} onClose={close} />
      )}
      {dialog?.type === 'generate' && (
        <GenerateForm base={base} topics={topics} onClose={close}
          onSaved={(count) => {
            setMessage(`${plural(count, 'question')} generated. Check the answer to each one before you approve it.`)
            setSearch('')
            setFilters({ status: 'draft', topic_id: '', difficulty: '' })
            reload()
          }} />
      )}
      {dialog?.type === 'delete' && (
        <Confirm title="Delete question?" message={dialog.question.text} action="Delete question" onClose={close}
          onConfirm={async () => {
            await api(`${base}/questions/${dialog.question.id}`, { method: 'DELETE' })
            reload()
          }} />
      )}
    </section>
  )
}
