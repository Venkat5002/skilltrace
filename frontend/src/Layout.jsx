import { useEffect } from 'react'
import { NavLink, Outlet, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { BookOpen, ChartLine, ClipboardList, FileBarChart, LayoutDashboard, Library, LogOut, Users } from 'lucide-react'
import { MAIN_PAGES, api, prefetch } from './api'
import { useAuth } from './auth'

export function Logo() {
  return (
    <span className="flex items-center gap-2 font-display text-xl font-bold">
      <svg viewBox="0 0 24 24" className="size-6" fill="none" aria-hidden="true">
        <path d="M3 17l6-7 5 4 7-10" stroke="var(--color-marker)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      SkillTrace
    </span>
  )
}

const STUDENT_LINKS = [
  ['/learn', 'Learn', Library],
  ['/tests', 'Tests', ClipboardList],
  ['/results', 'Results', ChartLine],
]

const linkStyle = ({ isActive }) =>
  `flex items-center gap-2.5 rounded-md px-2 py-2 text-sm sm:px-3 font-semibold ${
    isActive ? 'bg-board-light text-white' : 'text-white/75 hover:text-white'
  }`

export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const arrivedBy = useNavigationType()

  // A new page starts at the top. The back button keeps the browser's own position.
  useEffect(() => {
    if (arrivedBy !== 'POP') window.scrollTo(0, 0)
  }, [pathname, arrivedBy])

  // Load the other tabs quietly. Pages that are already loaded are skipped.
  useEffect(() => {
    const timer = setTimeout(() => prefetch(...MAIN_PAGES[user.role]), 300)
    return () => clearTimeout(timer)
  }, [pathname, user.role])

  // Free hosting sleeps when idle. A small request every 4 minutes keeps it awake while
  // somebody has the site open in front of them.
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) api('/health').catch(() => {})
    }, 4 * 60 * 1000)
    return () => clearInterval(timer)
  }, [])

  return (
    <div className="min-h-dvh md:flex">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-board px-4 py-3 text-white md:sticky md:top-0 md:h-dvh md:w-56 md:flex-col md:items-stretch md:py-6">
        <Logo />
        <nav className="order-last flex w-full gap-0.5 overflow-x-auto sm:gap-1 md:order-none md:overflow-visible md:mt-6 md:flex-col">
          <NavLink to="/" end className={linkStyle}>
            <LayoutDashboard size={18} className="max-sm:hidden" /> Dashboard
          </NavLink>
          <NavLink to="/courses" className={linkStyle}>
            <BookOpen size={18} className="max-sm:hidden" /> Courses
          </NavLink>
          {user.role === 'student' && STUDENT_LINKS.map(([to, label, Icon]) => (
            <NavLink key={to} to={to} className={linkStyle}>
              <Icon size={18} className="max-sm:hidden" /> {label}
            </NavLink>
          ))}
          {user.role !== 'student' && (
            <NavLink to="/reports" className={linkStyle}>
              <FileBarChart size={18} className="max-sm:hidden" /> Reports
            </NavLink>
          )}
          {user.role === 'admin' && (
            <NavLink to="/people" className={linkStyle}>
              <Users size={18} className="max-sm:hidden" /> People
            </NavLink>
          )}
        </nav>
        <div className="ml-auto flex items-center gap-3 md:mt-auto md:ml-0 md:justify-between">
          <div className="min-w-0 text-sm">
            <p className="truncate font-semibold">{user.full_name}</p>
            <p className="hidden text-white/75 capitalize md:block">{user.role}</p>
          </div>
          <button type="button" onClick={() => { navigate('/'); logout() }} aria-label="Log out" title="Log out" className="rounded p-2 hover:bg-board-light">
            <LogOut size={18} />
          </button>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl min-w-0 flex-1 px-4 py-6 md:px-8 md:py-10">
        <Outlet />
      </main>
    </div>
  )
}
