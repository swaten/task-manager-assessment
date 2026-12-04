import { Router } from 'express'
import { query } from './db.js'

const STATUSES = ['todo', 'in-progress', 'done']
const PRIORITIES = ['low', 'medium', 'high']
const SORTS = {
  created_at: 't.created_at',
  due_date: 't.due_date',
  title: 't.title',
  // enum types sort by declaration order in Postgres (low < medium < high) — no CASE needed
  priority: 't.priority',
}

export const tasksRouter = Router()

/**
 * GET /api/tasks — same contract as the Laravel endpoint:
 *   ?status=&priority=&search=&user_id=(admin)&sort=&direction=&page=&per_page=
 *   -> { data: [...], meta: { current_page, last_page, per_page, from, to, total } }
 */
tasksRouter.get('/', async (req, res, next) => {
  try {
    const { status, priority, search, user_id: userIdFilter, sort = 'created_at', direction } = req.query
    const page = Math.max(1, parseInt(req.query.page ?? '1', 10) || 1)
    const perPage = Math.min(50, Math.max(1, parseInt(req.query.per_page ?? '10', 10) || 10))

    // --- validation (Laravel FormRequest equivalent) ---
    const errors = {}
    if (status && !STATUSES.includes(status)) errors.status = ['The selected status is invalid.']
    if (priority && !PRIORITIES.includes(priority)) errors.priority = ['The selected priority is invalid.']
    if (!SORTS[sort]) errors.sort = ['The selected sort is invalid.']
    if (direction && !['asc', 'desc'].includes(direction)) errors.direction = ['The selected direction is invalid.']
    if (Object.keys(errors).length) return res.status(422).json({ message: 'The given data was invalid.', errors })

    // --- WHERE builder with positional placeholders ($1, $2...) instead of PDO's "?" ---
    const where = []
    const params = []
    const add = (sql, value) => {
      params.push(value)
      where.push(sql.replace('?', `$${params.length}`))
    }

    const isAdmin = req.user.role === 'admin'
    if (!isAdmin) add('t.user_id = ?', req.user.id) // row-level scoping, same as Task::visibleTo()
    else if (userIdFilter) add('t.user_id = ?', Number(userIdFilter))
    if (status) add('t.status = ?', status)
    if (priority) add('t.priority = ?', priority)
    if (search) add('(t.title ILIKE ? OR t.description ILIKE $' + (params.length + 1) + ')', `%${search.replace(/[%_\\]/g, '\\$&')}%`)

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''
    const dir = (direction || (sort === 'created_at' ? 'desc' : 'asc')).toUpperCase()
    const orderSql = `ORDER BY ${SORTS[sort]} ${dir} NULLS LAST, t.id ${dir}`

    // One round-trip: window function gives the total alongside the page (MySQL would need a 2nd COUNT query).
    params.push(perPage, (page - 1) * perPage)
    const { rows } = await query(
      `SELECT t.id, t.title, t.description, t.status, t.priority, t.due_date, t.user_id,
              t.created_at, t.updated_at,
              (t.due_date < CURRENT_DATE AND t.status <> 'done') AS is_overdue,
              u.name AS owner_name, u.email AS owner_email,
              COUNT(*) OVER () AS total_count
         FROM tasks t
         JOIN users u ON u.id = t.user_id
         ${whereSql}
         ${orderSql}
        LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    )

    let total = rows.length ? Number(rows[0].total_count) : 0
    if (!rows.length && page > 1) {
      // past the last page: still report the real total
      const count = await query(`SELECT COUNT(*)::int AS c FROM tasks t ${whereSql}`, params.slice(0, -2))
      total = count.rows[0].c
    }

    res.json({
      data: rows.map((r) => ({
        id: Number(r.id),
        title: r.title,
        description: r.description,
        status: r.status,
        priority: r.priority,
        due_date: r.due_date,
        is_overdue: Boolean(r.is_overdue),
        user_id: Number(r.user_id),
        ...(isAdmin ? { owner: { id: Number(r.user_id), name: r.owner_name, email: r.owner_email } } : {}),
        created_at: r.created_at,
        updated_at: r.updated_at,
      })),
      meta: {
        current_page: page,
        last_page: Math.max(1, Math.ceil(total / perPage)),
        per_page: perPage,
        from: rows.length ? (page - 1) * perPage + 1 : null,
        to: rows.length ? (page - 1) * perPage + rows.length : null,
        total,
      },
    })
  } catch (err) {
    next(err)
  }
})
