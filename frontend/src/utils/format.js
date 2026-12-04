const dateFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
const dateTimeFmt = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

/** "2026-12-04" -> local Date at midnight (avoids the UTC off-by-one of new Date('2026-12-04')). */
export function parseYmd(ymd) {
  if (!ymd) return null
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function todayYmd() {
  const d = new Date()
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
}

export function formatDate(ymd) {
  const d = parseYmd(ymd)
  return d ? dateFmt.format(d) : '—'
}

export function formatDateTime(iso) {
  return iso ? dateTimeFmt.format(new Date(iso)) : '—'
}

/** "Today", "Tomorrow", "In 3 days", "2 days ago" */
export function relativeDue(ymd) {
  const d = parseYmd(ymd)
  if (!d) return null
  const diff = Math.round((d - parseYmd(todayYmd())) / 86400000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  return diff > 0 ? `In ${diff} days` : `${Math.abs(diff)} days ago`
}
