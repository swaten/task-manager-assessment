import { useState } from 'react'
import { errorMessage, validationErrors } from '../../api/client'
import { aiApi, tasksApi } from '../../api/services'
import TaskForm from '../../components/tasks/TaskForm'
import { Alert, PageHeader, Spinner } from '../../components/ui/Feedback'
import Icon from '../../components/ui/Icon'
import useTaskSave from '../../hooks/useTaskSave'

const EXAMPLES = [
  'Urgent: fix the checkout payment bug before Friday',
  'Prepare the Q1 sales report for the board meeting next Monday',
  'Call the vendor tomorrow about the delayed invoice',
  'Someday clean up the old feature flags in the admin panel',
]

/**
 * Task 7 — "Create a task by describing it".
 * 1) user types free text  ->  POST /api/ai/parse-task  ->  draft fields
 * 2) draft pre-fills the normal TaskForm, user reviews/edits
 * 3) save goes through the regular POST /api/tasks (same validation as manual entry)
 */
export default function AiTaskCreate() {
  const [text, setText] = useState('')
  const [parsing, setParsing] = useState(false)
  const [parseError, setParseError] = useState(null)
  const [draft, setDraft] = useState(null) // { task, source, model, warning }
  const [version, setVersion] = useState(0) // remounts TaskForm with a new draft
  const { submit, submitting, serverErrors, error } = useTaskSave(tasksApi.create, 'Task created from your description.')

  async function generate(e) {
    e?.preventDefault()
    const value = text.trim()
    if (value.length < 5) {
      setParseError('Describe the task in at least a few words.')
      return
    }
    setParsing(true)
    setParseError(null)
    try {
      const result = await aiApi.parseTask(value)
      setDraft(result)
      setVersion((v) => v + 1)
    } catch (err) {
      setParseError(validationErrors(err).text || errorMessage(err))
    } finally {
      setParsing(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Describe a task" subtitle="Write it the way you’d say it — we’ll turn it into a structured task you can review before saving." />

      <form onSubmit={generate} className="card p-6">
        <label htmlFor="ai-text" className="label">
          What needs to be done?
        </label>
        <textarea
          id="ai-text"
          rows={3}
          maxLength={1000}
          className={`input ${parseError ? 'input-error' : ''}`}
          placeholder="e.g. Remind me to send the signed contract to Priya by next Wednesday, it's high priority"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) generate(e)
          }}
        />
        {parseError && <p className="field-error">{parseError}</p>}

        <div className="mt-3 flex flex-wrap gap-2">
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => setText(ex)}
              className="rounded-full border border-ink-600 bg-ink-900 px-3 py-1 text-xs text-slate-400 transition hover:border-blue-500/50 hover:text-blue-200"
            >
              {ex}
            </button>
          ))}
        </div>

        <div className="mt-5 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500">{text.length}/1000 · Ctrl+Enter to generate</span>
          <button type="submit" className="btn btn-primary" disabled={parsing}>
            {parsing ? <Spinner className="h-4 w-4 text-white" /> : <Icon name="sparkles" className="h-4 w-4" />}
            {parsing ? 'Thinking…' : draft ? 'Regenerate draft' : 'Generate draft'}
          </button>
        </div>
      </form>

      {draft && (
        <section className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium text-slate-200">Review the draft</span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                draft.source === 'ai' ? 'bg-blue-500/15 text-blue-300 ring-blue-500/30' : 'bg-slate-500/15 text-slate-300 ring-slate-500/30'
              }`}
            >
              {draft.source === 'ai' ? `AI · ${draft.model}` : 'Rule-based parser'}
            </span>
            <span className="text-xs text-slate-500">Nothing is saved until you click “Create task”.</span>
          </div>

          {draft.warning && <Alert type="warning">{draft.warning}</Alert>}
          {error && <Alert>{error}</Alert>}

          <TaskForm key={version} initial={draft.task} onSubmit={submit} submitting={submitting} serverErrors={serverErrors} submitLabel="Create task" />
        </section>
      )}
    </div>
  )
}
