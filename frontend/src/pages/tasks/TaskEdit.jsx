import { Link, useParams } from 'react-router-dom'
import { tasksApi } from '../../api/services'
import TaskForm from '../../components/tasks/TaskForm'
import { Alert, PageHeader, Spinner } from '../../components/ui/Feedback'
import useApi from '../../hooks/useApi'
import useTaskSave from '../../hooks/useTaskSave'
import { formatDateTime } from '../../utils/format'

export default function TaskEdit() {
  const { id } = useParams()
  const { data: task, loading, error, reload } = useApi((signal) => tasksApi.get(id, { signal }), [id])
  const { submit, submitting, serverErrors, error: saveError } = useTaskSave((payload) => tasksApi.update(id, payload), 'Task updated.')

  if (loading) {
    return (
      <div className="flex items-center gap-3 py-20 text-sm text-slate-400">
        <Spinner /> Loading task…
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Alert title={error.status === 403 ? 'Access denied' : 'Could not load task'} onRetry={error.status >= 500 || !error.status ? reload : undefined}>
          {error.message}
        </Alert>
        <Link to="/tasks" className="btn btn-secondary">
          Back to tasks
        </Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Edit task"
        subtitle={
          <>
            #{task.id}
            {task.owner && <> · owned by {task.owner.name}</>} · last updated {formatDateTime(task.updated_at)}
          </>
        }
      />
      {saveError && (
        <div className="mb-4">
          <Alert>{saveError}</Alert>
        </div>
      )}
      <TaskForm initial={task} onSubmit={submit} submitting={submitting} serverErrors={serverErrors} submitLabel="Save changes" />
    </div>
  )
}
