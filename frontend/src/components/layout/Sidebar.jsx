import { NavLink } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import Icon from '../ui/Icon'

function Item({ to, icon, children, end }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
          isActive
            ? 'bg-blue-600/15 text-blue-300 ring-1 ring-inset ring-blue-500/30'
            : 'text-slate-400 hover:bg-ink-800 hover:text-slate-100'
        }`
      }
    >
      <Icon name={icon} className="h-[18px] w-[18px]" />
      {children}
    </NavLink>
  )
}

function Section({ title, children }) {
  return (
    <div>
      <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{title}</p>
      <nav className="flex flex-col gap-1">{children}</nav>
    </div>
  )
}

export default function Sidebar({ open, onClose }) {
  const { isAdmin } = useAuth()

  return (
    <>
      {/* mobile backdrop */}
      <div
        className={`fixed inset-0 z-30 bg-black/50 transition-opacity lg:hidden ${open ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
        onClick={onClose}
      />

      <aside
        className={`fixed top-14 bottom-0 left-0 z-30 w-64 border-r border-ink-700 bg-ink-950 transition-transform lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-full flex-col gap-6 overflow-y-auto px-3 py-5">
          <Section title="Workspace">
            <Item to="/" icon="dashboard" end>
              Dashboard
            </Item>
            <Item to="/tasks" icon="tasks" end>
              {isAdmin ? 'All tasks' : 'My tasks'}
            </Item>
            <Item to="/tasks/new" icon="plus">
              New task
            </Item>
            <Item to="/tasks/ai" icon="sparkles">
              Describe with AI
            </Item>
          </Section>

          {/* Admin-only UI is not rendered at all for regular users */}
          {isAdmin && (
            <Section title="Administration">
              <Item to="/admin/users" icon="users">
                Users &amp; roles
              </Item>
              <Item to="/admin/audit-logs" icon="log">
                Audit log
              </Item>
            </Section>
          )}

          <div className="mt-auto rounded-lg border border-ink-700 bg-ink-850 p-3 text-xs text-slate-400">
            <p className="flex items-center gap-1.5 font-medium text-slate-300">
              <Icon name="shield" className="h-4 w-4 text-blue-400" />
              {isAdmin ? 'Admin access' : 'Standard access'}
            </p>
            <p className="mt-1">
              {isAdmin ? 'You can view and manage every user’s tasks.' : 'You can view and manage your own tasks.'}
            </p>
          </div>
        </div>
      </aside>
    </>
  )
}
