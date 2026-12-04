import { Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from './components/layout/AppLayout.jsx'
import ProtectedRoute from './components/layout/ProtectedRoute.jsx'
import GuestRoute from './components/layout/GuestRoute.jsx'
import Login from './pages/auth/Login.jsx'
import Register from './pages/auth/Register.jsx'
import Dashboard from './pages/Dashboard.jsx'
import TaskList from './pages/tasks/TaskList.jsx'
import TaskCreate from './pages/tasks/TaskCreate.jsx'
import TaskEdit from './pages/tasks/TaskEdit.jsx'
import AiTaskCreate from './pages/tasks/AiTaskCreate.jsx'
import AdminUsers from './pages/admin/AdminUsers.jsx'
import AuditLogs from './pages/admin/AuditLogs.jsx'
import NotFound from './pages/NotFound.jsx'

/**
 * Route map
 *  public (guests only) : /login, /register
 *  authenticated        : shared layout (navbar + sidebar) — pages render in the main stage <Outlet/>
 *  admin only           : /admin/*  (hidden from the sidebar for regular users AND blocked here)
 */
export default function App() {
  return (
    <Routes>
      <Route element={<GuestRoute />}>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="tasks" element={<TaskList />} />
          <Route path="tasks/new" element={<TaskCreate />} />
          <Route path="tasks/ai" element={<AiTaskCreate />} />
          <Route path="tasks/:id/edit" element={<TaskEdit />} />

          <Route path="admin" element={<ProtectedRoute role="admin" />}>
            <Route index element={<Navigate to="users" replace />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="audit-logs" element={<AuditLogs />} />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Route>
      </Route>
    </Routes>
  )
}
