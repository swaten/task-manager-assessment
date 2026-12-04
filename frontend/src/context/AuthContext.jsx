import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { AUTH_LOGOUT_EVENT } from '../api/client'
import { authApi } from '../api/services'
import { tokenStore } from '../utils/tokenStore'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => (tokenStore.access() ? tokenStore.user() : null))
  // "checking" while we confirm a stored token with /auth/me on first load
  const [status, setStatus] = useState(() => (tokenStore.access() ? 'checking' : 'ready'))

  // Validate a persisted session once (token may have been revoked or expired).
  useEffect(() => {
    if (!tokenStore.access()) return
    const controller = new AbortController()
    authApi
      .me({ signal: controller.signal })
      .then((me) => {
        tokenStore.setUser(me)
        setUser(me)
      })
      .catch((err) => {
        if (err?.name === 'CanceledError') return
        // 401 that could not be refreshed -> interceptor already cleared tokens
        if (err?.response?.status === 401) setUser(null)
      })
      .finally(() => {
        if (!controller.signal.aborted) setStatus('ready')
      })
    return () => controller.abort()
  }, [])

  // The axios interceptor fires this when refresh fails -> drop to the login screen.
  useEffect(() => {
    const onLogout = () => setUser(null)
    window.addEventListener(AUTH_LOGOUT_EVENT, onLogout)
    return () => window.removeEventListener(AUTH_LOGOUT_EVENT, onLogout)
  }, [])

  const handleAuth = useCallback((payload) => {
    tokenStore.set(payload)
    setUser(payload.user)
    setStatus('ready')
    return payload.user
  }, [])

  const login = useCallback((email, password) => authApi.login({ email, password }).then(handleAuth), [handleAuth])

  const register = useCallback((form) => authApi.register(form).then(handleAuth), [handleAuth])

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
    } catch {
      // token may already be invalid — logging out locally is what matters
    } finally {
      tokenStore.clear()
      setUser(null)
    }
  }, [])

  const value = useMemo(
    () => ({
      user,
      status,
      isAuthenticated: Boolean(user),
      isAdmin: user?.role === 'admin',
      login,
      register,
      logout,
    }),
    [user, status, login, register, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
