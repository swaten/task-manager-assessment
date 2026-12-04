import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { adminApi } from '../../api/services'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { Alert, EmptyState, PageHeader, SkeletonRows } from '../../components/ui/Feedback'
import Icon from '../../components/ui/Icon'
import Pagination from '../../components/ui/Pagination'
import useApi from '../../hooks/useApi'
import useDebounce from '../../hooks/useDebounce'
import { formatDateTime } from '../../utils/format'

export default function AdminUsers() {
  const { user: me } = useAuth()
  const toast = useToast()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const debounced = useDebounce(search)
  const [savingId, setSavingId] = useState(null)

  const { data, loading, error, reload, setData } = useApi(
    (signal) => adminApi.users({ page, search: debounced || undefined }, { signal }),
    [page, debounced],
  )

  async function changeRole(user, role) {
    setSavingId(user.id)
    try {
      await adminApi.updateRole(user.id, role)
      setData((d) => ({ ...d, data: d.data.map((u) => (u.id === user.id ? { ...u, role } : u)) }))
      toast.success(`${user.name} is now ${role === 'admin' ? 'an admin' : 'a regular user'}.`)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setSavingId(null)
    }
  }

  const users = data?.data ?? []

  return (
    <div>
      <PageHeader title="Users & roles" subtitle="Task counts per user, from a single aggregate query. Role changes are audit-logged." />

      <div className="card overflow-hidden">
        <div className="border-b border-ink-700 p-4">
          <div className="relative max-w-sm">
            <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              className="input pl-9"
              placeholder="Search name or email…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </div>
        </div>

        {error ? (
          <div className="p-4">
            <Alert onRetry={reload}>{error.message}</Alert>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px]">
              <thead className="bg-ink-900/60">
                <tr>
                  <th className="th">User</th>
                  <th className="th">Role</th>
                  <th className="th text-center">Total</th>
                  <th className="th text-center">To do</th>
                  <th className="th text-center">In progress</th>
                  <th className="th text-center">Done</th>
                  <th className="th">Joined</th>
                  <th className="th text-right">Tasks</th>
                </tr>
              </thead>
              <tbody>
                {loading && !data ? (
                  <SkeletonRows rows={5} cols={8} />
                ) : (
                  users.map((u) => (
                    <tr key={u.id} className="border-t border-ink-700 hover:bg-ink-800/50">
                      <td className="td">
                        <p className="font-medium text-slate-100">
                          {u.name} {u.id === me.id && <span className="text-xs text-slate-500">(you)</span>}
                        </p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </td>
                      <td className="td">
                        <select
                          className="input w-28 py-1 text-xs"
                          value={u.role}
                          disabled={savingId === u.id || u.id === me.id}
                          title={u.id === me.id ? 'You cannot change your own role' : undefined}
                          onChange={(e) => changeRole(u, e.target.value)}
                        >
                          <option value="user">User</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                      <td className="td text-center font-semibold text-white tabular-nums">{u.task_counts.total}</td>
                      <td className="td text-center text-slate-300 tabular-nums">{u.task_counts.todo}</td>
                      <td className="td text-center text-blue-300 tabular-nums">{u.task_counts['in-progress']}</td>
                      <td className="td text-center text-emerald-300 tabular-nums">{u.task_counts.done}</td>
                      <td className="td text-xs text-slate-400">{formatDateTime(u.created_at)}</td>
                      <td className="td text-right">
                        <Link to={`/tasks?user_id=${u.id}`} className="btn btn-sm btn-ghost">
                          View →
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            {!loading && users.length === 0 && <EmptyState title="No users found" />}
          </div>
        )}

        {/* the admin users endpoint returns a plain paginator (meta fields at the top level) */}
        {!error && <Pagination meta={data} onPageChange={setPage} />}
      </div>
    </div>
  )
}
