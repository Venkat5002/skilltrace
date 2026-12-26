import { useEffect, useState } from 'react'
import { api } from '../api'
import { useAuth } from '../auth'
import { Logo } from '../Layout'
import { Button, Field, Form, SkillBoard } from '../ui'

// Fictional demo accounts created by backend/app/seed.py.
const DEMO = [
  ['Admin', 'admin@demo.com'],
  ['Instructor', 'instructor@demo.com'],
  ['Student', 'student@demo.com'],
]
const DEMO_PASSWORD = 'Demo@1234'

// Only a picture of what the app shows. These are not real scores.
const EXAMPLE = [['Variables', 88], ['Loops', 72], ['Functions', 24], ['Joins', 94], ['Recursion', 36]]
  .map(([topic, percent]) => ({ topic_id: topic, topic, percent, weak: percent < 50 }))

function LoginForm() {
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  return (
    <>
      <Form submitLabel="Log in" onSubmit={() => login(email, password)}>
        <Field label="Email">
          <input className="input" type="email" autoComplete="username" required
            value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password">
          <input className="input" type="password" autoComplete="current-password" required
            value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
      </Form>
      <p className="mt-8 mb-2 text-sm text-muted">Fill in a demo account</p>
      <div className="flex flex-wrap gap-2">
        {DEMO.map(([label, address]) => (
          <Button key={label} look="plain" onClick={() => { setEmail(address); setPassword(DEMO_PASSWORD) }}>
            {label}
          </Button>
        ))}
      </div>
    </>
  )
}

function RegisterForm() {
  const { register } = useAuth()

  async function submit(form) {
    if (form.get('password') !== form.get('repeat')) throw new Error('The two passwords are different')
    await register({ full_name: form.get('full_name'), email: form.get('email'), password: form.get('password') })
  }

  return (
    <Form submitLabel="Create account" onSubmit={submit}>
      <Field label="Full name">
        <input className="input" name="full_name" autoComplete="name" required minLength={2} maxLength={120} />
      </Field>
      <Field label="Email">
        <input className="input" name="email" type="email" autoComplete="username" required />
      </Field>
      <Field label="Password" hint="At least 8 characters.">
        <input className="input" name="password" type="password" autoComplete="new-password" required minLength={8} />
      </Field>
      <Field label="Repeat password">
        <input className="input" name="repeat" type="password" autoComplete="new-password" required minLength={8} />
      </Field>
      <p className="text-sm text-muted">
        This creates a student account. The admin adds you to your courses, and creates instructor accounts.
      </p>
    </Form>
  )
}

export default function Login() {
  const [registering, setRegistering] = useState(false)

  // Wake the server and database while the person is still typing.
  useEffect(() => {
    api('/health').catch(() => {})
  }, [])

  return (
    <div className="grid min-h-dvh md:grid-cols-2">
      <div className="flex flex-col justify-between gap-6 bg-board p-6 text-white md:p-12">
        <Logo />
        <div>
          <h1 className="max-w-md text-3xl font-bold text-balance md:text-5xl md:leading-tight">
            See which topics need more work.
          </h1>
          <p className="mt-3 max-w-md text-white/80 md:text-lg">
            Courses, tests and progress, broken down topic by topic.
          </p>
        </div>
        <div className="hidden max-w-xl md:block"><SkillBoard topics={EXAMPLE} decorative /></div>
      </div>

      <div className="flex items-center justify-center p-6 md:p-12">
        <div className="w-full max-w-sm">
          <h2 className="text-3xl font-bold">{registering ? 'Create your account' : 'Log in'}</h2>
          <p className="mt-1 mb-6 text-muted">
            {registering ? 'Already have an account?' : 'New student?'}{' '}
            <button type="button" onClick={() => setRegistering(!registering)} className="font-semibold text-board underline underline-offset-4">
              {registering ? 'Go to log in' : 'Register'}
            </button>
          </p>
          {registering ? <RegisterForm /> : <LoginForm />}
        </div>
      </div>
    </div>
  )
}
