import { useState } from 'react'
import { useAuth } from '../auth'
import { Logo } from '../Layout'
import { Button, Field, Form } from '../ui'

// Fictional demo accounts created by backend/app/seed.py.
const DEMO = [
  ['Admin', 'admin@demo.com'],
  ['Instructor', 'instructor@demo.com'],
  ['Student', 'student@demo.com'],
]
const DEMO_PASSWORD = 'Demo@1234'

export default function Login() {
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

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
        <span className="hidden md:block" />
      </div>

      <div className="flex items-center justify-center p-6 md:p-12">
        <div className="w-full max-w-sm">
          <h2 className="mb-5 text-2xl font-bold">Log in</h2>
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
        </div>
      </div>
    </div>
  )
}
