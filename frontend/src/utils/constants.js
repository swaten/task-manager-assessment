export const STATUSES = [
  { value: 'todo', label: 'To do' },
  { value: 'in-progress', label: 'In progress' },
  { value: 'done', label: 'Done' },
]

export const PRIORITIES = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
]

export const SORTS = [
  { value: 'created_at', label: 'Newest' },
  { value: 'due_date', label: 'Due date' },
  { value: 'priority', label: 'Priority' },
  { value: 'title', label: 'Title' },
]

export const statusLabel = (v) => STATUSES.find((s) => s.value === v)?.label ?? v
export const priorityLabel = (v) => PRIORITIES.find((p) => p.value === v)?.label ?? v
