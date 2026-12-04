import { Link } from 'react-router-dom'
import { tasksApi } from '../api/services'
import { useAuth } from '../context/AuthContext'
import { PriorityBadge, StatusBadge } from '../components/ui/Badges'
import { Alert, EmptyState, PageHeader, Spinner } from '../components/ui/Feedback'
import Icon from '../components/ui/Icon'
import useApi from '../hooks/useApi'
import { formatDate } from '../utils/format'

function StatCard({ label, value, icon, tone = 'blue', to }) {
  const tones = {
    blue: 'bg-blue-500/10 text-blue-300',
    slate: 'bg-slate-500/10 text-slate-300',
    emerald: 'bg-emerald-500/10 text-emerald-300',
    red: 'bg-red-500/10 text-red-300',
    amber: 'bg-amber-500/10 text-amber-300',
  }
  return (
    <Link to={to} className="card group flex items-center gap-4 p-5 transition hover:border-blue-500/40">
      <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${tones[tone]}`}>
        <Icon name={icon} className="h-5 w-5" />
      </span>
      <div>
        <p className="text-2xl font-semibold text-white tabular-nums">{value ?? '—'}</p>
        <p className="text-xs text-slate-400 group-hover:text-slate-300">{label}</p>
      </div>
    </Link>
  )
}

export default function Dashboard() {
  const { user, isAdmin } = useAuth()
  const summary = useApi((signal) => tasksApi.summary({ signal }), [])
  const recent = useApi((signal) => tasksApi.list({ per_page: 5 }, { signal }), [])

  const s = summary.data
  const donePct = s?.total ? Math.round((s.by_status.done / s.total) * 100) : 0

  return (
    <div>
      <PageHeader
        title={`Hello, ${user?.name?.split(' ')[0] ?? 'there'}`}
        subtitle={isAdmin ? 'Overview of tasks across all users.' : 'Here’s where your tasks stand.'}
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

      {summary.error ? (
        <Alert title="Could not load summary" onRetry={summary.reload}>
          {summary.error.message}
        </Alert>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <StatCard label="Total tasks" value={s?.total} icon="tasks" to="/tasks" />
          <StatCard label="To do" value={s?.by_status.todo} icon="inbox" tone="slate" to="/tasks?status=todo" />
          <StatCard label="In progress" value={s?.by_status['in-progress']} icon="clock" tone="amber" to="/tasks?status=in-progress" />
          <StatCard label="Done" value={s?.by_status.done} icon="check" tone="emerald" to="/tasks?status=done" />
          <StatCard label="Overdue" value={s?.overdue} icon="alert" tone="red" to="/tasks?overdue=1" />
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-1">
          <h2 className="text-sm font-semibold text-white">Completion</h2>
          <p className="mt-1 text-xs text-slate-400">Share of tasks marked done</p>
          <div className="mt-6 flex items-end gap-2">
            <span className="text-4xl font-semibold text-white tabular-nums">{summary.loading ? '…' : `${donePct}%`}</span>
          </div>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-ink-700" role="progressbar" aria-valuenow={donePct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-blue-500 transition-all" style={{ width: `${donePct}%` }} />
          </div>
          <dl className="mt-6 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-400">Due today</dt>
              <dd className="font-medium text-slate-200 tabular-nums">{s?.due_today ?? '—'}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400">Overdue</dt>
              <dd className="font-medium text-red-300 tabular-nums">{s?.overdue ?? '—'}</dd>
            </div>
          </dl>
        </div>

        <div className="card lg:col-span-2">
          <div className="flex items-center justify-between border-b border-ink-700 px-5 py-4">
            <h2 className="text-sm font-semibold text-white">Recently added</h2>
            <Link to="/tasks" className="text-xs font-medium text-blue-400 hover:text-blue-300">
              View all →
            </Link>
          </div>
          {recent.loading && (
            <div className="flex items-center gap-2 p-5 text-sm text-slate-400">
              <Spinner className="h-4 w-4" /> Loading…
            </div>
          )}
          {recent.error && (
            <div className="p-5">
              <Alert onRetry={recent.reload}>{recent.error.message}</Alert>
            </div>
          )}
          {!recent.loading && !recent.error && recent.data?.data.length === 0 && (
            <EmptyState title="No tasks yet" description="Your newest tasks will show up here." />
          )}
          <ul className="divide-y divide-ink-700">
            {recent.data?.data.map((t) => (
              <li key={t.id}>
                <Link to={`/tasks/${t.id}/edit`} className="flex items-center gap-4 px-5 py-3 transition hover:bg-ink-800/50">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-100">{t.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {t.due_date ? `Due ${formatDate(t.due_date)}` : 'No due date'}
                      {isAdmin && t.owner && ` · ${t.owner.name}`}
                    </p>
                  </div>
                  <PriorityBadge priority={t.priority} />
                  <StatusBadge status={t.status} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}
