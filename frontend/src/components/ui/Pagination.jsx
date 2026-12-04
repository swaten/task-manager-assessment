import Icon from './Icon'

/** Works with Laravel's paginator meta: { current_page, last_page, from, to, total } */
export default function Pagination({ meta, onPageChange }) {
  if (!meta || meta.total === 0) return null
  const { current_page: page, last_page: last, from, to, total } = meta

  // compact window: 1 … 4 5 [6] 7 8 … 20
  const pages = []
  for (let p = 1; p <= last; p++) {
    if (p === 1 || p === last || Math.abs(p - page) <= 1) pages.push(p)
    else if (pages[pages.length - 1] !== '…') pages.push('…')
  }

  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-ink-700 px-4 py-3 text-sm sm:flex-row">
      <p className="text-slate-400">
        Showing <span className="text-slate-200">{from}</span>–<span className="text-slate-200">{to}</span> of{' '}
        <span className="text-slate-200">{total}</span>
      </p>
      <div className="flex items-center gap-1">
        <button
          className="btn btn-sm btn-ghost"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label="Previous page"
        >
          <Icon name="chevronLeft" className="h-4 w-4" />
        </button>
        {pages.map((p, i) =>
          p === '…' ? (
            <span key={`gap-${i}`} className="px-2 text-slate-500">
              …
            </span>
          ) : (
            <button
              key={p}
              onClick={() => onPageChange(p)}
              className={`btn btn-sm min-w-8 ${p === page ? 'bg-blue-600 text-white' : 'btn-ghost'}`}
              aria-current={p === page ? 'page' : undefined}
            >
              {p}
            </button>
          ),
        )}
        <button
          className="btn btn-sm btn-ghost"
          disabled={page >= last}
          onClick={() => onPageChange(page + 1)}
          aria-label="Next page"
        >
          <Icon name="chevronRight" className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
