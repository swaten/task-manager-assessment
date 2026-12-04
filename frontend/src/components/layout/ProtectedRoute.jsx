import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { FullPageSpinner } from '../ui/Feedback'
import Forbidden from '../../pages/Forbidden'

/**
 * - not logged in      -> redirect to /login (remembering where the user wanted to go)
 * - wrong role         -> 403 screen (the API would answer 403 anyway; this is UX)
 */
export default function ProtectedRoute({ role }) {
  const { isAuthenticated, status, user } = useAuth()
  const location = useLocation()

  if (status === 'checking') return <FullPageSpinner label="Restoring your session…" />

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  if (role && user?.role !== role) return <Forbidden />

  return <Outlet />
}
