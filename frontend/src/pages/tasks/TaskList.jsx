import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { adminApi, tasksApi } from '../../api/services'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import StatusSelect from '../../components/tasks/StatusSelect'
import { PriorityBadge } from '../../components/ui/Badges'
import { Alert, EmptyState, PageHeader, SkeletonRows } from '../../components/ui/Feedback'
import Icon from '../../components/ui/Icon'
import { ConfirmDialog } from '../../components/ui/Modal'
import Pagination from '../../components/ui/Pagination'
import useApi from '../../hooks/useApi'
import useDebounce from '../../hooks/useDebounce'
import { PRIORITIES, SORTS, STATUSES } from '../../utils/constants'
import { formatDate, relativeDue } from '../../utils/format'

const STATUS_TABS = [{ value: '', label: 'All' }, ...STATUSES]

export default function TaskList() {
  const { isAdmin } = useAuth()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState(params.get('search') ?? '')
  const debouncedSearch = useDebounce(search)
  const [owners, setOwners] = useState([])
  const [toDelete, setToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)

  // Filters live in the URL so they survive refresh / back button and can be shared.
  const query = useMemo(() => {
    const q = Object.fromEntries(params.entries())
    q.per_page = q.per_page || '10'
    return q
  }, [params])
  const queryKey = params.toString()

  const { data, loading, error, reload, setData } = useApi((signal) => tasksApi.list(query, { signal }), [queryKey])

  function updateParams(changes, resetPage = true) {
    const next = new URLSearchParams(params)
    Object.entries(changes).forEach(([k, v]) => (v === '' || v == null || v === false ? next.delete(k) : next.set(k, String(v))))
    if (resetPage) next.delete('page')
    setParams(next, { replace: true })
  }

  useEffect(() => {
    if ((params.get('search') ?? '') !== debouncedSearch) updateParams({ search: debouncedSearch })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch])

  useEffect(() => {
    if (!isAdmin) return
    const controller = new AbortController()
    adminApi.userOptions({ signal: controller.signal }).then(setOwners).catch(() => {})
    return () => controller.abort()
  }, [isAdmin])

  const replaceTask = (updated) =>
    setData((d) => d && { ...d, data: d.data.map((t) => (t.id === updated.id ? { ...t, ...updated } : t)) })

  async function confirmDelete() {
    setDeleting(true)
    try {
      await tasksApi.remove(toDelete.id)
      toast.success('Task deleted.')
      setToDelete(null)
      // step back a page if we just removed the last row of the last page
      if (data?.data.length === 1 && Number(params.get('page') || 1) > 1) {
        updateParams({ page: Number(params.get('page')) - 1 }, false)
      } else {
        reload()
      }
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setDeleting(false)
    }
  }

  const hasFilters = ['status', 'priority', 'search', 'user_id', 'overdue'].some((k) => params.get(k))
  const tasks = data?.data ?? []
  const cols = isAdmin ? 6 : 5

  return (
    <div>
      <PageHeader
        title={isAdmin ? 'All tasks' : 'My tasks'}
        subtitle={isAdmin ? 'Every task across all users.' : 'Tasks you own.'}
        actions={
          <>
            <Link to="/tasks/ai" className="btn btn-secondary">
              <Icon name="sparkles" className="h-4 w-4 text-blue-400" /> Describe with AI
            </Link>
            <Link to="/tasks/new" className="btn btn-primary">
              <Icon name="plus" className="h-4 w-4" /> New task
            </Link>
          </>
        }
      />

      <div className="card overflow-hidden">
        {/* Filters */}
        <div className="flex flex-col gap-3 border-b border-ink-700 p-4">
          <div className="flex flex-wrap gap-1 rounded-lg bg-ink-900 p-1 ring-1 ring-ink-700 sm:self-start">
            {STATUS_TABS.map((t) => (
              <button
                key={t.value || 'all'}
                onClick={() => updateParams({ status: t.value })}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  (params.get('status') ?? '') === t.value ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative lg:col-span-2">
              <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                className="input pl-9"
                placeholder="Search title or description…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search tasks"
              />
            </div>
            <select className="input" value={params.get('priority') ?? ''} onChange={(e) => updateParams({ priority: e.target.value })} aria-label="Priority filter">
              <option value="">Any priority</option>
              {PRIORITIES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label} priority
                </option>
              ))}
            </select>
            <select className="input" value={params.get('sort') ?? 'created_at'} onChange={(e) => updateParams({ sort: e.target.value === 'created_at' ? '' : e.target.value })} aria-label="Sort">
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  Sort: {s.label}
                </option>
              ))}
            </select>
            {isAdmin ? (
              <select className="input" value={params.get('user_id') ?? ''} onChange={(e) => updateParams({ user_id: e.target.value })} aria-label="Owner filter">
                <option value="">All owners</option>
                {owners.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="hidden lg:block" />
            )}
          </div>

          <div className="flex items-center justify-between gap-3 text-sm">
            <label className="inline-flex cursor-pointer items-center gap-2 text-slate-400">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-ink-600 bg-ink-900 accent-blue-600"
                checked={params.get('overdue') === '1'}
                onChange={(e) => updateParams({ overdue: e.target.checked ? '1' : '' })}
              />
              Overdue only
            </label>
            {hasFilters && (
              <button
                className="text-xs font-medium text-blue-400 hover:text-blue-300"
                onClick={() => {
                  setSearch('')
                  setParams({}, { replace: true })
                }}
              >
                Clear filters
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="p-4">
            <Alert title="Could not load tasks" onRetry={reload}>
              {error.message}
            </Alert>
          </div>
        )}

        {/* Table (md+) */}
        {!error && (
          <div className="overflow-x-auto">
            <table className="hidden w-full md:table">
              <thead className="bg-ink-900/60">
                <tr>
                  <th className="th">Task</th>
                  <th className="th">Status</th>
                  <th className="th">Priority</th>
                  <th className="th">Due</th>
                  {isAdmin && <th className="th">Owner</th>}
                  <th className="th text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading && !data ? (
                  <SkeletonRows rows={6} cols={cols} />
                ) : (
                  tasks.map((task) => (
                    <tr key={task.id} className={`border-t border-ink-700 transition hover:bg-ink-800/50 ${loading ? 'opacity-60' : ''}`}>
                      <td className="td">
                        {/* fixed max width so long text truncates instead of pushing the Actions column off-screen */}
                        <div className="max-w-xs 2xl:max-w-sm">
                          <Link to={`/tasks/${task.id}/edit`} className="line-clamp-2 font-medium break-words text-slate-100 hover:text-blue-300">
                            {task.title}
                          </Link>
                          {task.description && <p className="mt-0.5 truncate text-xs text-slate-500">{task.description}</p>}
                        </div>
                      </td>
                      <td className="td">
                        <StatusSelect task={task} onChanged={replaceTask} />
                      </td>
                      <td className="td">
                        <PriorityBadge priority={task.priority} />
                      </td>
                      <td className="td">
                        <DueDate task={task} />
                      </td>
                      {isAdmin && (
                        <td className="td">
                          <div className="max-w-[12rem]">
                            <p className="truncate text-slate-200">{task.owner?.name}</p>
                            <p className="truncate text-xs text-slate-500" title={task.owner?.email}>
                              {task.owner?.email}
                            </p>
                          </div>
                        </td>
                      )}
                      <td className="td">
                        <RowActions task={task} onDelete={() => setToDelete(task)} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>

            {/* Cards (mobile) */}
            <ul className="divide-y divide-ink-700 md:hidden">
              {tasks.map((task) => (
                <li key={task.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <Link to={`/tasks/${task.id}/edit`} className="font-medium text-slate-100">
                      {task.title}
                    </Link>
                    <PriorityBadge priority={task.priority} />
                  </div>
                  {isAdmin && task.owner && <p className="text-xs text-slate-500">Owner: {task.owner.name}</p>}
                  <div className="flex items-center justify-between gap-3">
                    <StatusSelect task={task} onChanged={replaceTask} />
                    <DueDate task={task} />
                  </div>
                  <RowActions task={task} onDelete={() => setToDelete(task)} />
                </li>
              ))}
              {loading && !data && <li className="p-6 text-center text-sm text-slate-400">Loading…</li>}
            </ul>
          </div>
        )}

        {!loading && !error && tasks.length === 0 && (
          <EmptyState
            title={hasFilters ? 'No tasks match these filters' : 'No tasks yet'}
            description={hasFilters ? 'Try a different status, priority or search term.' : 'Create your first task, or describe it in plain words and let AI fill in the form.'}
            action={
              !hasFilters && (
                <Link to="/tasks/new" className="btn btn-primary">
                  <Icon name="plus" className="h-4 w-4" /> New task
                </Link>
              )
            }
          />
        )}

        {!error && <Pagination meta={data?.meta} onPageChange={(page) => updateParams({ page }, false)} />}
      </div>

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete task?"
        message={
          <>
            “<span className="font-medium text-white">{toDelete?.title}</span>” will be permanently deleted. This cannot be undone.
          </>
        }
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  )
}

function DueDate({ task }) {
  if (!task.due_date) return <span className="text-xs text-slate-500">No due date</span>
  return (
    <span className={`inline-flex items-start gap-1.5 text-xs whitespace-nowrap ${task.is_overdue ? 'font-medium text-red-400' : 'text-slate-300'}`}>
      <Icon name={task.is_overdue ? 'alert' : 'calendar'} className="mt-px h-3.5 w-3.5 shrink-0" />
      <span className="flex flex-col">
        <span>{formatDate(task.due_date)}</span>
        <span className="font-normal text-slate-500">{task.is_overdue ? 'Overdue' : relativeDue(task.due_date)}</span>
      </span>
    </span>
  )
}

function RowActions({ task, onDelete }) {
  return (
    <div className="flex justify-end gap-1">
      <Link to={`/tasks/${task.id}/edit`} className="btn btn-sm btn-ghost" aria-label={`Edit ${task.title}`} title="Edit">
        <Icon name="edit" className="h-4 w-4" /> <span className="md:sr-only">Edit</span>
      </Link>
      <button onClick={onDelete} className="btn btn-sm btn-ghost hover:text-red-400" aria-label={`Delete ${task.title}`} title="Delete">
        <Icon name="trash" className="h-4 w-4" /> <span className="md:sr-only">Delete</span>
      </button>
    </div>
  )
}
