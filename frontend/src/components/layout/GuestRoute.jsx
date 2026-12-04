import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'

/**
 * Login/Register are only for guests. Once signed in, send the user back to the page
 * ProtectedRoute bounced them from (or the dashboard).
 */
export default function GuestRoute() {
  const { isAuthenticated } = useAuth()
  const location = useLocation()

  if (isAuthenticated) {
    const from = location.state?.from
    const target = from ? `${from.pathname}${from.search ?? ''}` : '/'
    return <Navigate to={target} replace />
  }

  return <Outlet />
}
