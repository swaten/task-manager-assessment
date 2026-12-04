import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { tasksApi } from '../../api/services'
import { useToast } from '../../context/ToastContext'
import { STATUSES } from '../../utils/constants'
import { Spinner } from '../ui/Feedback'

const COLORS = {
  todo: 'text-slate-300 ring-slate-500/40',
  'in-progress': 'text-blue-300 ring-blue-500/40',
  done: 'text-emerald-300 ring-emerald-500/40',
}

/** Inline status change (PATCH /tasks/:id/status) with optimistic update + rollback. */
export default function StatusSelect({ task, onChanged }) {
  const toast = useToast()
  const [saving, setSaving] = useState(false)

  async function change(e) {
    const status = e.target.value
    const previous = task.status
    onChanged({ ...task, status })            // optimistic
    setSaving(true)
    try {
      const updated = await tasksApi.updateStatus(task.id, status)
      onChanged(updated)
    } catch (err) {
      onChanged({ ...task, status: previous }) // rollback
      toast.error(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex items-center gap-2">
      <select
        value={task.status}
        onChange={change}
        disabled={saving}
        aria-label={`Status of ${task.title}`}
        className={`cursor-pointer rounded-full border-0 bg-ink-900 py-1 pr-7 pl-3 text-xs font-medium ring-1 ring-inset focus:ring-2 focus:ring-blue-500 focus:outline-none ${COLORS[task.status]}`}
      >
        {STATUSES.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>
      {saving && <Spinner className="h-3.5 w-3.5" />}
    </div>
  )
}
