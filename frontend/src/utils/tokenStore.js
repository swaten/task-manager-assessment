// Token persistence. localStorage keeps the session across reloads; the access token is
// short-lived (60 min) and the refresh token is rotated on every use, which limits the
// blast radius if one leaks. (Trade-off vs. httpOnly cookies is discussed in the README.)
const ACCESS = 'tf_access_token'
const REFRESH = 'tf_refresh_token'
const USER = 'tf_user'

const safe = (fn, fallback = null) => {
  try {
    return fn()
  } catch {
    return fallback
  }
}

export const tokenStore = {
  access: () => safe(() => localStorage.getItem(ACCESS)),
  refresh: () => safe(() => localStorage.getItem(REFRESH)),
  user: () => safe(() => JSON.parse(localStorage.getItem(USER) || 'null')),

  /** Accepts the payload returned by /auth/login, /auth/register and /auth/refresh. */
  set({ access_token, refresh_token, user }) {
    safe(() => {
      if (access_token) localStorage.setItem(ACCESS, access_token)
      if (refresh_token) localStorage.setItem(REFRESH, refresh_token)
      if (user) localStorage.setItem(USER, JSON.stringify(user))
    })
  },

  setUser(user) {
    safe(() => localStorage.setItem(USER, JSON.stringify(user)))
  },

  clear() {
    safe(() => {
      localStorage.removeItem(ACCESS)
      localStorage.removeItem(REFRESH)
      localStorage.removeItem(USER)
    })
  },
}
