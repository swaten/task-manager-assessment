import { useState } from 'react'
import { adminApi } from '../../api/services'
import { Alert, EmptyState, PageHeader, SkeletonRows } from '../../components/ui/Feedback'
import Pagination from '../../components/ui/Pagination'
import useApi from '../../hooks/useApi'
import { formatDateTime } from '../../utils/format'

const ACTIONS = ['task.created', 'task.updated', 'task.status_changed', 'task.deleted', 'user.role_changed']

const ACTION_STYLES = {
  'task.created': 'text-emerald-300 bg-emerald-500/10 ring-emerald-500/30',
  'task.updated': 'text-blue-300 bg-blue-500/10 ring-blue-500/30',
  'task.status_changed': 'text-sky-300 bg-sky-500/10 ring-sky-500/30',
  'task.deleted': 'text-red-300 bg-red-500/10 ring-red-500/30',
  'user.role_changed': 'text-amber-300 bg-amber-500/10 ring-amber-500/30',
}

function describe(log) {
  const m = log.meta || {}
  if (log.action === 'user.role_changed') return `Role ${m.from} → ${m.to}`
  if (m.changes) {
    return Object.entries(m.changes)
      .map(([field, c]) => `${field}: ${c.from ?? '∅'} → ${c.to ?? '∅'}`)
      .join(' · ')
  }
  if (m.title) return `“${m.title}”`
  return '—'
}

export default function AuditLogs() {
  const [page, setPage] = useState(1)
  const [action, setAction] = useState('')
  const { data, loading, error, reload } = useApi(
    (signal) => adminApi.auditLogs({ page, action: action || undefined }, { signal }),
    [page, action],
  )
  const logs = data?.data ?? []

  return (
    <div>
      <PageHeader title="Audit log" subtitle="Actions admins took on other users’ data." />

      <div className="card overflow-hidden">
        <div className="border-b border-ink-700 p-4">
          <select
            className="input max-w-xs"
            value={action}
            onChange={(e) => {
              setAction(e.target.value)
              setPage(1)
            }}
            aria-label="Filter by action"
          >
            <option value="">All actions</option>
            {ACTIONS.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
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
                  <th className="th">When</th>
                  <th className="th">Admin</th>
                  <th className="th">Action</th>
                  <th className="th">Target</th>
                  <th className="th">Details</th>
                </tr>
              </thead>
              <tbody>
                {loading && !data ? (
                  <SkeletonRows rows={6} cols={5} />
                ) : (
                  logs.map((log) => (
                    <tr key={log.id} className="border-t border-ink-700 hover:bg-ink-800/50">
                      <td className="td whitespace-nowrap text-xs text-slate-400">{formatDateTime(log.created_at)}</td>
                      <td className="td text-slate-200">{log.actor?.name ?? 'Deleted user'}</td>
                      <td className="td">
                        <span className={`rounded-md px-2 py-0.5 font-mono text-[11px] ring-1 ring-inset ${ACTION_STYLES[log.action] ?? ''}`}>
                          {log.action}
                        </span>
                      </td>
                      <td className="td text-xs text-slate-400">
                        {log.target_type} #{log.target_id}
                      </td>
                      <td className="td max-w-sm truncate text-xs text-slate-300" title={describe(log)}>
                        {describe(log)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            {!loading && logs.length === 0 && (
              <EmptyState title="No audit entries yet" description="Entries appear when an admin edits, reassigns or deletes another user’s task, or changes a role." />
            )}
          </div>
        )}

        {!error && <Pagination meta={data?.meta} onPageChange={setPage} />}
      </div>
    </div>
  )
}
