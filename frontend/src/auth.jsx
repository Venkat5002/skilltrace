import { createContext, useContext, useEffect, useState } from 'react'
import { api, getToken, setToken } from './api'

const AuthContext = createContext(null)
export const useAuth = () => useContext(AuthContext)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [checking, setChecking] = useState(Boolean(getToken()))

  // After a page refresh, use the saved token to find out who is logged in.
  useEffect(() => {
    const onLoggedOut = () => setUser(null)
    window.addEventListener('logged-out', onLoggedOut)
    if (getToken()) {
      api('/auth/me')
        .then(setUser)
        .catch(() => {})
        .finally(() => setChecking(false))
    }
    return () => window.removeEventListener('logged-out', onLoggedOut)
  }, [])

  // Both replies contain a token and the user, so they are handled the same way.
  async function enter(path, body) {
    const result = await api(path, { method: 'POST', body })
    setToken(result.token)
    setUser(result.user)
  }
  const login = (email, password) => enter('/auth/login', { email, password })
  const register = (details) => enter('/auth/register', details)

  function logout() {
    setToken(null)
    setUser(null)
  }

  return <AuthContext.Provider value={{ user, checking, login, register, logout }}>{children}</AuthContext.Provider>
}
