import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import './index.css'
import { AuthProvider, useAuth } from './auth'
import Layout from './Layout'
import { Loading } from './ui'
import Assessment from './pages/Assessment'
import Course from './pages/Course'
import Courses from './pages/Courses'
import Dashboard from './pages/Dashboard'
import Learn from './pages/Learn'
import Login from './pages/Login'
import MyResults from './pages/MyResults'
import MyTests from './pages/MyTests'
import People from './pages/People'
import Reports from './pages/Reports'
import Result from './pages/Result'
import TakeTest from './pages/TakeTest'

function App() {
  const { user, checking } = useAuth()
  if (checking) return <main className="mx-auto max-w-4xl p-6 md:p-10"><Loading /></main>
  if (!user) return <Login />
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/courses" element={<Courses />} />
        <Route path="/courses/:id" element={<Course />} />
        <Route path="/attempts/:id/result" element={<Result />} />
        {/* Hiding these pages is only for tidiness. The API checks the role too. */}
        {user.role === 'student' && <Route path="/learn" element={<Learn />} />}
        {user.role === 'student' && <Route path="/tests" element={<MyTests />} />}
        {user.role === 'student' && <Route path="/results" element={<MyResults />} />}
        {user.role === 'student' && <Route path="/attempts/:id" element={<TakeTest />} />}
        {user.role !== 'student' && <Route path="/assessments/:id" element={<Assessment />} />}
        {user.role !== 'student' && <Route path="/reports" element={<Reports />} />}
        {user.role === 'admin' && <Route path="/people" element={<People />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
