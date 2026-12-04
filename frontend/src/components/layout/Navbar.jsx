import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import Icon from '../ui/Icon'
import { RoleBadge } from '../ui/Badges'

export default function Navbar({ onMenuClick }) {
  const { user, logout } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)

  const initials = (user?.name || '?')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  async function handleLogout() {
    setBusy(true)
    await logout()
    toast.info('You have been signed out.')
    navigate('/login', { replace: true })
  }

  return (
    <header className="fixed inset-x-0 top-0 z-40 h-14 border-b border-ink-700 bg-ink-950/90 backdrop-blur">
      <div className="flex h-full items-center gap-3 px-4 sm:px-6">
        <button className="btn btn-ghost -ml-2 p-2 lg:hidden" onClick={onMenuClick} aria-label="Toggle navigation">
          <Icon name="menu" />
        </button>

        <Link to="/" className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shadow-lg shadow-blue-600/30">
            <Icon name="check" className="h-5 w-5" strokeWidth={2.6} />
          </span>
          <span className="text-[15px] font-semibold tracking-tight text-white">TaskFlow</span>
        </Link>

        <div className="ml-auto flex items-center gap-3">
          <div className="hidden text-right sm:block">
            <p className="text-sm leading-tight font-medium text-slate-100">{user?.name}</p>
            <p className="text-xs leading-tight text-slate-500">{user?.email}</p>
          </div>
          <RoleBadge role={user?.role} />
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink-700 text-xs font-semibold text-blue-200 ring-1 ring-ink-600">
            {initials}
          </span>
          <button className="btn btn-ghost p-2" onClick={handleLogout} disabled={busy} title="Sign out" aria-label="Sign out">
            <Icon name="logout" />
          </button>
        </div>
      </div>
    </header>
  )
}
