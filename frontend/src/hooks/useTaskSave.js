import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { errorMessage, validationErrors } from '../api/client'
import { useToast } from '../context/ToastContext'

/** Shared submit logic for create/edit/AI pages: loading flag, 422 mapping, toast + redirect. */
export default function useTaskSave(saveFn, successMessage) {
  const [submitting, setSubmitting] = useState(false)
  const [serverErrors, setServerErrors] = useState({})
  const [error, setError] = useState(null)
  const toast = useToast()
  const navigate = useNavigate()

  async function submit(payload) {
    setSubmitting(true)
    setError(null)
    setServerErrors({})
    try {
      await saveFn(payload)
      toast.success(successMessage)
      navigate('/tasks')
    } catch (err) {
      const fields = validationErrors(err)
      setServerErrors(fields)
      setError(Object.keys(fields).length ? 'Please fix the highlighted fields.' : errorMessage(err))
      setSubmitting(false)
    }
  }

  return { submit, submitting, serverErrors, error }
}
