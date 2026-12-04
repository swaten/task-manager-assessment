import { Link } from 'react-router-dom'
import { tasksApi } from '../../api/services'
import TaskForm from '../../components/tasks/TaskForm'
import { Alert, PageHeader } from '../../components/ui/Feedback'
import Icon from '../../components/ui/Icon'
import useTaskSave from '../../hooks/useTaskSave'

export default function TaskCreate() {
  const { submit, submitting, serverErrors, error } = useTaskSave(tasksApi.create, 'Task created.')

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="New task"
        subtitle="Fill in the details below."
        actions={
          <Link to="/tasks/ai" className="btn btn-secondary">
            <Icon name="sparkles" className="h-4 w-4 text-blue-400" /> Describe it instead
          </Link>
        }
      />
      {error && (
        <div className="mb-4">
          <Alert>{error}</Alert>
        </div>
      )}
      <TaskForm onSubmit={submit} submitting={submitting} serverErrors={serverErrors} submitLabel="Create task" />
    </div>
  )
}
