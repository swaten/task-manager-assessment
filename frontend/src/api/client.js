import axios from 'axios'
import { tokenStore } from '../utils/tokenStore'

export const API_BASE_URL = import.meta.env.VITE_API_URL || '/api'
export const AUTH_LOGOUT_EVENT = 'auth:logout'

/** Single axios instance used by every API module. */
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 25000,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
})

// Attach the access token to every request.
api.interceptors.request.use((config) => {
  const token = tokenStore.access()
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// ---- 401 handling with transparent refresh -------------------------------------------
// When the access token expires the API answers 401. We exchange the refresh token once,
// retry the original request, and share one in-flight refresh between parallel requests.
const NO_REFRESH = /\/auth\/(login|register|refresh)$/
let refreshing = null

async function refreshAccessToken() {
  const refreshToken = tokenStore.refresh()
  if (!refreshToken) throw new Error('No refresh token')

  // Plain axios (not `api`) so this call never loops through the interceptor.
  const { data } = await axios.post(`${API_BASE_URL}/auth/refresh`, null, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${refreshToken}` },
  })
  tokenStore.set(data)
  return data.access_token
}

function forceLogout() {
  tokenStore.clear()
  window.dispatchEvent(new Event(AUTH_LOGOUT_EVENT))
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { config, response } = error
    const url = config?.url || ''

    if (response?.status === 401 && config && !NO_REFRESH.test(url)) {
      if (!config._retried && tokenStore.refresh()) {
        config._retried = true
        try {
          refreshing ??= refreshAccessToken().finally(() => {
            refreshing = null
          })
          const newToken = await refreshing
          config.headers.Authorization = `Bearer ${newToken}`
          return api(config)
        } catch {
          forceLogout()
        }
      } else {
        forceLogout()
      }
    }

    return Promise.reject(error)
  },
)

/** Human-readable message from any axios error. */
export function errorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (axios.isCancel(error)) return null
  const status = error?.response?.status
  const msg = error?.response?.data?.message

  if (!error?.response) return 'Cannot reach the server. Check your connection and that the API is running.'
  if (status === 403) return msg && msg !== 'This action is unauthorized.' ? msg : 'You do not have permission to do that.'
  if (status === 404) return 'The requested item was not found.'
  if (status === 429) return 'Too many requests — please wait a moment and try again.'
  if (status >= 500) return 'Server error. Please try again later.'
  return msg || fallback
}

/** Laravel 422 → { field: 'first message' } */
export function validationErrors(error) {
  const errors = error?.response?.status === 422 ? error.response.data?.errors : null
  if (!errors) return {}
  return Object.fromEntries(Object.entries(errors).map(([field, messages]) => [field, messages[0]]))
}

export default api
