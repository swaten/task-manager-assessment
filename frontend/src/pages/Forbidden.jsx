import { Link } from 'react-router-dom'

export default function Forbidden() {
  return (
    <div className="flex flex-col items-center py-24 text-center">
      <p className="text-5xl font-bold text-blue-500">403</p>
      <h1 className="mt-3 text-lg font-semibold text-white">Access denied</h1>
      <p className="mt-1 text-sm text-slate-400">You don’t have permission to view this page.</p>
      <Link to="/" className="btn btn-primary mt-6">
        Back to dashboard
      </Link>
    </div>
  )
}
