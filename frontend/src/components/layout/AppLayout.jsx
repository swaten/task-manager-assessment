import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Navbar from './Navbar'
import Sidebar from './Sidebar'

/**
 * Shared shell: fixed navbar on top, sidebar on the left, and the "main stage"
 * (<Outlet/>) where React Router swaps page content without reloading the shell.
 */
export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const location = useLocation()

  // close the mobile drawer after navigating
  useEffect(() => setSidebarOpen(false), [location.pathname])

  return (
    <div className="min-h-screen bg-ink-900">
      <Navbar onMenuClick={() => setSidebarOpen((o) => !o)} />
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <main className="pt-14 lg:pl-64">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
