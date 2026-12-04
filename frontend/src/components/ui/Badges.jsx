import { priorityLabel, statusLabel } from '../../utils/constants'

const STATUS_STYLES = {
  todo: 'bg-slate-500/15 text-slate-300 ring-slate-500/30',
  'in-progress': 'bg-blue-500/15 text-blue-300 ring-blue-500/30',
  done: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30',
}

const PRIORITY_STYLES = {
  low: 'text-slate-400',
  medium: 'text-amber-300',
  high: 'text-red-400',
}

const PRIORITY_DOTS = { low: 'bg-slate-500', medium: 'bg-amber-400', high: 'bg-red-500' }

export function StatusBadge({ status }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${STATUS_STYLES[status] ?? ''}`}>
      {statusLabel(status)}
    </span>
  )
}

export function PriorityBadge({ priority }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${PRIORITY_STYLES[priority] ?? ''}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${PRIORITY_DOTS[priority] ?? ''}`} />
      {priorityLabel(priority)}
    </span>
  )
}

export function RoleBadge({ role }) {
  const admin = role === 'admin'
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ring-1 ring-inset ${
        admin ? 'bg-blue-500/15 text-blue-300 ring-blue-500/40' : 'bg-slate-500/10 text-slate-400 ring-slate-500/30'
      }`}
    >
      {role}
    </span>
  )
}
