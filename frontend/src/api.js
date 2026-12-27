// Every call to the backend goes through this file.
import { useCallback, useEffect, useState } from 'react'

// On the live site the API shares the website's address. On a laptop it runs on port 8000.
const DEFAULT_URL = import.meta.env.DEV ? 'http://localhost:8000' : ''
const BASE = (import.meta.env.VITE_API_URL || DEFAULT_URL).replace(/\/$/, '') + '/api'
const TOKEN_KEY = 'skilltrace_token'

export const getToken = () => localStorage.getItem(TOKEN_KEY)
export function setToken(token) {
  clearRecent() // never show one person's data to the next
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

// The last reply for each address. A page opened before shows this at once, while
// fresh data loads behind it. It is also saved in the browser, so opening the site again
// is instant even if the server is asleep. Logging out deletes it.
// Test attempts are never kept, because their timer must be exact.
const RECENT_KEY = 'skilltrace_recent'
const recent = new Map(readSaved())
const loading = new Map() // requests that have not been answered yet
const canKeep = (path) => !path.startsWith('/attempts')

function readSaved() {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY)) ?? []
  } catch {
    return []
  }
}
function keep(path, data) {
  if (!canKeep(path)) return
  recent.delete(path) // so the newest is always last
  recent.set(path, data)
  if (recent.size > 40) recent.delete(recent.keys().next().value)
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([...recent]))
  } catch {
    // The browser's storage is full. The copy in memory still works.
  }
}
function clearRecent() {
  recent.clear()
  loading.clear() // replies already on their way are now out of date
  localStorage.removeItem(RECENT_KEY)
}
export const getRecent = (path) => recent.get(path) ?? null

// Two parts of a page that need the same data share one request, because a browser
// runs only a few at a time and the rest have to wait.
function load(path) {
  if (loading.has(path)) return loading.get(path)
  const isLatest = () => loading.get(path) === reply
  const reply = api(path)
    .then((data) => {
      if (isLatest()) keep(path, data)
      return data
    })
    .finally(() => isLatest() && loading.delete(path))
  loading.set(path, reply)
  return reply
}

// What each role's main pages need. Layout loads these early, so every tab opens at once.
export const MAIN_PAGES = {
  student: ['/auth/me', '/dashboard/student', '/courses?search=', '/my/materials', '/my/tests'],
  instructor: ['/auth/me', '/courses?search=', '/courses', '/dashboard/staff', '/reports/results?search='],
  admin: ['/auth/me', '/courses?search=', '/courses', '/dashboard/staff', '/reports/results?search=', '/users?search='],
}

// Loads a page's data early, for example when the mouse moves over its link.
export function prefetch(...paths) {
  for (const path of paths) {
    if (!recent.has(path)) load(path).catch(() => {})
  }
}

function readError(body, status) {
  if (typeof body?.detail === 'string') return body.detail
  // FastAPI sends a list when a form field is not valid.
  if (Array.isArray(body?.detail)) {
    return body.detail
      .map((e) => `${String(e.loc.at(-1)).replaceAll('_', ' ')}: ${e.msg.replace('Value error, ', '')}`)
      .join('. ')
  }
  return `Something went wrong (error ${status}). Please try again.`
}

async function request(path, { method = 'GET', body } = {}) {
  const headers = {}
  const sentToken = getToken()
  if (sentToken) headers.Authorization = `Bearer ${sentToken}`
  if (body && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(body)
  }

  let res
  try {
    res = await fetch(BASE + path, { method, headers, body })
  } catch {
    throw new Error('Cannot reach the server. Check that it is running, then try again.')
  }
  if (!res.ok) {
    if (res.status === 401 && sentToken && sentToken === getToken()) {
      setToken(null)
      window.dispatchEvent(new Event('logged-out'))
    }
    const error = new Error(readError(await res.json().catch(() => null), res.status))
    error.status = res.status
    throw error
  }
  return res
}

export async function api(path, options) {
  const res = await request(path, options)
  // Something changed, so saved pages may be out of date. Choosing an answer in a test
  // changes no other page, so those are kept.
  if (options?.method && options.method !== 'GET' && !path.endsWith('/answers')) clearRecent()
  return res.status === 204 ? null : res.json()
}

export async function downloadFile(path, fileName) {
  // A plain link cannot send the login token, so fetch the file first.
  const url = URL.createObjectURL(await (await request(path)).blob())
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// Loads data for a page: const { data, error, reload } = useData('/courses')
export function useData(path) {
  const [state, setState] = useState({ data: recent.get(path) ?? null, error: null })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    if (!path) return
    let current = true // ignore a slow, old reply that arrives after a newer one
    if (recent.has(path)) setState({ data: recent.get(path), error: null })
    load(path)
      .then((data) => current && setState({ data, error: null }))
      .catch((error) => current && setState({ data: null, error: error.message }))
    return () => {
      current = false
    }
  }, [path, version])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  return { ...state, reload }
}

// Waits until typing stops, so a search does not send one request per letter.
export function useDebounced(value, delay = 300) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return settled
}
