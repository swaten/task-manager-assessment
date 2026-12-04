import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { errorMessage, validationErrors } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { Alert, Spinner } from '../../components/ui/Feedback'
import AuthShell from './AuthShell'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const FIELDS = [
  { name: 'name', label: 'Full name', type: 'text', autoComplete: 'name', placeholder: 'Jane Doe' },
  { name: 'email', label: 'Email', type: 'email', autoComplete: 'email', placeholder: 'you@example.com' },
  { name: 'password', label: 'Password', type: 'password', autoComplete: 'new-password', placeholder: 'At least 8 characters' },
  { name: 'password_confirmation', label: 'Confirm password', type: 'password', autoComplete: 'new-password', placeholder: 'Repeat password' },
]

export default function Register() {
  const { register } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', password: '', password_confirmation: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  function validate() {
    const e = {}
    if (form.name.trim().length < 2) e.name = 'Name must be at least 2 characters.'
    if (!EMAIL_RE.test(form.email.trim())) e.email = 'Enter a valid email address.'
    if (form.password.length < 8) e.password = 'Password must be at least 8 characters.'
    else if (!/[a-zA-Z]/.test(form.password) || !/\d/.test(form.password))
      e.password = 'Password must contain letters and numbers.'
    if (form.password !== form.password_confirmation) e.password_confirmation = 'Passwords do not match.'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function onSubmit(e) {
    e.preventDefault()
    setFormError(null)
    if (!validate()) return

    setSubmitting(true)
    try {
      const user = await register({ ...form, name: form.name.trim(), email: form.email.trim() })
      toast.success(`Account created. Welcome, ${user.name.split(' ')[0]}!`)
      navigate('/', { replace: true })
    } catch (err) {
      const fieldErrors = validationErrors(err)
      setErrors(fieldErrors)
      if (!Object.keys(fieldErrors).length) setFormError(errorMessage(err))
      setSubmitting(false)
    }
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Start organising your work"
      footer={
        <>
          Already registered?{' '}
          <Link to="/login" className="font-medium text-blue-400 hover:text-blue-300">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {formError && <Alert>{formError}</Alert>}
        {FIELDS.map((f) => (
          <div key={f.name}>
            <label htmlFor={f.name} className="label">
              {f.label}
            </label>
            <input
              id={f.name}
              type={f.type}
              autoComplete={f.autoComplete}
              placeholder={f.placeholder}
              className={`input ${errors[f.name] ? 'input-error' : ''}`}
              value={form[f.name]}
              onChange={(e) => setForm((s) => ({ ...s, [f.name]: e.target.value }))}
            />
            {errors[f.name] && <p className="field-error">{errors[f.name]}</p>}
          </div>
        ))}
        <button type="submit" className="btn btn-primary w-full" disabled={submitting}>
          {submitting && <Spinner className="h-4 w-4 text-white" />}
          {submitting ? 'Creating account…' : 'Create account'}
        </button>
      </form>
    </AuthShell>
  )
}
