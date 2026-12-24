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

  async function login(email, password) {
    const result = await api('/auth/login', { method: 'POST', body: { email, password } })
    setToken(result.token)
    setUser(result.user)
  }

  function logout() {
    setToken(null)
    setUser(null)
  }

  return <AuthContext.Provider value={{ user, checking, login, logout }}>{children}</AuthContext.Provider>
}
