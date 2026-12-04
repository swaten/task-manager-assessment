import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { adminApi } from '../../api/services'
import { useAuth } from '../../context/AuthContext'
import { PRIORITIES, STATUSES } from '../../utils/constants'
import { Spinner } from '../ui/Feedback'

const EMPTY = { title: '', description: '', status: 'todo', priority: 'medium', due_date: '', user_id: '' }

/** Client-side mirror of the Laravel rules in StoreTaskRequest (server still validates). */
export function validateTask(values) {
  const e = {}
  const title = values.title.trim()
  if (!title) e.title = 'Title is required.'
  else if (title.length < 3) e.title = 'Title must be at least 3 characters.'
  else if (title.length > 255) e.title = 'Title must be at most 255 characters.'
  if (values.description && values.description.length > 5000) e.description = 'Description must be at most 5000 characters.'
  if (!STATUSES.some((s) => s.value === values.status)) e.status = 'Choose a valid status.'
  if (!PRIORITIES.some((p) => p.value === values.priority)) e.priority = 'Choose a valid priority.'
  if (values.due_date && !/^\d{4}-\d{2}-\d{2}$/.test(values.due_date)) e.due_date = 'Use a valid date.'
  return e
}

/**
 * Shared create/edit form.
 * Props: initial, onSubmit(payload) -> Promise, serverErrors, submitLabel, submitting
 */
const NO_ERRORS = {}

export default function TaskForm({ initial, onSubmit, serverErrors = NO_ERRORS, submitting, submitLabel = 'Save task' }) {
  const { isAdmin, user } = useAuth()
  const [values, setValues] = useState(() => ({ ...EMPTY, ...normalise(initial) }))
  const [errors, setErrors] = useState({})
  const [owners, setOwners] = useState([])

  useEffect(() => setErrors((e) => ({ ...e, ...serverErrors })), [serverErrors])

  // Admins can assign tasks to anyone — load the user list for the owner dropdown.
  useEffect(() => {
    if (!isAdmin) return
    const controller = new AbortController()
    adminApi
      .userOptions({ signal: controller.signal })
      .then(setOwners)
      .catch(() => {})
    return () => controller.abort()
  }, [isAdmin])

  const set = (field) => (e) => {
    setValues((v) => ({ ...v, [field]: e.target.value }))
    if (errors[field]) setErrors((er) => ({ ...er, [field]: undefined }))
  }

  function handleSubmit(e) {
    e.preventDefault()
    const clientErrors = validateTask(values)
    setErrors(clientErrors)
    if (Object.keys(clientErrors).length) return

    const payload = {
      title: values.title.trim(),
      description: values.description.trim() || null,
      status: values.status,
      priority: values.priority,
      due_date: values.due_date || null,
    }
    if (isAdmin && values.user_id) payload.user_id = Number(values.user_id)
    onSubmit(payload)
  }

  const field = (name) => `input ${errors[name] ? 'input-error' : ''}`

  return (
    <form onSubmit={handleSubmit} noValidate className="card space-y-5 p-6">
      <div>
        <label htmlFor="title" className="label">
          Title <span className="text-red-400">*</span>
        </label>
        <input id="title" className={field('title')} value={values.title} onChange={set('title')} maxLength={255} placeholder="e.g. Prepare sprint demo" />
        {errors.title && <p className="field-error">{errors.title}</p>}
      </div>

      <div>
        <label htmlFor="description" className="label">
          Description
        </label>
        <textarea
          id="description"
          rows={4}
          className={field('description')}
          value={values.description}
          onChange={set('description')}
          placeholder="Optional details, links, acceptance criteria…"
        />
        <div className="mt-1 flex justify-between">
          {errors.description ? <p className="field-error mt-0">{errors.description}</p> : <span />}
          <span className="text-xs text-slate-500">{values.description.length}/5000</span>
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-3">
        <div>
          <label htmlFor="status" className="label">
            Status
          </label>
          <select id="status" className={field('status')} value={values.status} onChange={set('status')}>
            {STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          {errors.status && <p className="field-error">{errors.status}</p>}
        </div>
        <div>
          <label htmlFor="priority" className="label">
            Priority
          </label>
          <select id="priority" className={field('priority')} value={values.priority} onChange={set('priority')}>
            {PRIORITIES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
          {errors.priority && <p className="field-error">{errors.priority}</p>}
        </div>
        <div>
          <label htmlFor="due_date" className="label">
            Due date
          </label>
          <input id="due_date" type="date" className={`${field('due_date')} [color-scheme:dark]`} value={values.due_date} onChange={set('due_date')} />
          {errors.due_date && <p className="field-error">{errors.due_date}</p>}
        </div>
      </div>

      {isAdmin && (
        <div>
          <label htmlFor="user_id" className="label">
            Owner
          </label>
          <select id="user_id" className={field('user_id')} value={values.user_id} onChange={set('user_id')}>
            <option value="">{initial?.user_id ? 'Keep current owner' : `Me (${user?.name})`}</option>
            {owners.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} — {o.email}
              </option>
            ))}
          </select>
          {errors.user_id && <p className="field-error">{errors.user_id}</p>}
          <p className="mt-1 text-xs text-slate-500">Admins can assign tasks to any user.</p>
        </div>
      )}

      <div className="flex items-center justify-end gap-2 border-t border-ink-700 pt-5">
        <Link to="/tasks" className="btn btn-secondary">
          Cancel
        </Link>
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting && <Spinner className="h-4 w-4 text-white" />}
          {submitLabel}
        </button>
      </div>
    </form>
  )
}

function normalise(task) {
  if (!task) return {}
  return {
    title: task.title ?? '',
    description: task.description ?? '',
    status: task.status ?? 'todo',
    priority: task.priority ?? 'medium',
    due_date: task.due_date ?? '',
    user_id: task.owner?.id ? String(task.owner.id) : '',
  }
}
