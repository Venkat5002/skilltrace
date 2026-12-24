import { useState } from 'react'
import { Plus } from 'lucide-react'
import { api, useData, useDebounced } from '../api'
import { useAuth } from '../auth'
import { Button, ErrorNote, Field, Form, Loaded, Modal } from '../ui'

function PersonForm({ person, onSaved, onClose }) {
  async function save(form) {
    const body = Object.fromEntries(form)
    if (person && !body.password) delete body.password // blank means "keep the old one"
    await api(person ? `/users/${person.id}` : '/users', { method: person ? 'PATCH' : 'POST', body })
    onSaved()
    onClose()
  }
  return (
    <Modal title={person ? `Edit ${person.full_name}` : 'Add person'} onClose={onClose}>
      <Form onSubmit={save} submitLabel={person ? 'Save changes' : 'Create account'}>
        {!person && (
          <Field label="Role">
            <select className="input" name="role" defaultValue="student">
              <option value="student">Student</option>
              <option value="instructor">Instructor</option>
              <option value="admin">Admin</option>
            </select>
          </Field>
        )}
        <Field label="Full name">
          <input className="input" name="full_name" required minLength={2} maxLength={120} defaultValue={person?.full_name} />
        </Field>
        <Field label="Email">
          <input className="input" name="email" type="email" required defaultValue={person?.email} />
        </Field>
        <Field label={person ? 'New password' : 'Password'}
          hint={person ? 'Leave blank to keep the current password.' : 'At least 8 characters.'}>
          <input className="input" name="password" type="password" autoComplete="new-password"
            required={!person} minLength={8} />
        </Field>
      </Form>
    </Modal>
  )
}

export default function People() {
  const { user: me } = useAuth()
  const [search, setSearch] = useState('')
  const [role, setRole] = useState('')
  const [editing, setEditing] = useState(null) // null, 'new', or a person
  const [actionError, setActionError] = useState(null)

  const params = new URLSearchParams({ search: useDebounced(search) })
  if (role) params.set('role', role)
  const { data, error, reload } = useData(`/users?${params}`)

  async function toggleActive(person) {
    setActionError(null)
    try {
      await api(`/users/${person.id}`, { method: 'PATCH', body: { is_active: !person.is_active } })
      reload()
    } catch (e) {
      setActionError(e.message)
    }
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">People</h1>
        <Button onClick={() => setEditing('new')}><Plus size={16} /> Add person</Button>
      </div>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row">
        <input className="input sm:max-w-xs" type="search" aria-label="Search people"
          placeholder="Search by name or email" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="input sm:w-44" aria-label="Filter by role" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">All roles</option>
          <option value="student">Students</option>
          <option value="instructor">Instructors</option>
          <option value="admin">Admins</option>
        </select>
      </div>
      <ErrorNote>{actionError}</ErrorNote>

      <Loaded data={data} error={error} empty="Nobody matches this search.">
        <ul className="divide-y divide-line rounded-lg border border-line bg-white">
          {data?.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-5">
              <div className="min-w-0 flex-1 basis-52">
                <p className={`font-semibold ${p.is_active ? '' : 'text-muted'}`}>
                  {p.full_name}{!p.is_active && ' (deactivated)'}
                </p>
                <p className="truncate text-sm text-muted">{p.email}</p>
              </div>
              <span className="w-20 text-sm capitalize">{p.role}</span>
              <div className="flex gap-2 sm:w-52 sm:justify-end">
                <Button look="plain" onClick={() => setEditing(p)}>Edit</Button>
                {p.id !== me.id && (
                  <Button look={p.is_active ? 'danger' : 'plain'} onClick={() => toggleActive(p)}>
                    {p.is_active ? 'Deactivate' : 'Activate'}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Loaded>
      {editing && (
        <PersonForm person={editing === 'new' ? null : editing} onSaved={reload} onClose={() => setEditing(null)} />
      )}
    </>
  )
}
