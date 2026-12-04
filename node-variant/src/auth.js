import crypto from 'node:crypto'
import { query } from './db.js'

/**
 * Express equivalent of Laravel's `auth:sanctum` + `abilities:access` middleware.
 * Token format is Sanctum's: "<id>|<plain text>", and the DB stores sha256(<plain text>).
 */
export async function authenticate(req, res, next) {
  try {
    const header = req.get('authorization') || ''
    const match = header.match(/^Bearer\s+(\d+)\|(.+)$/i)
    if (!match) return res.status(401).json({ message: 'Unauthenticated.' })

    const [, id, plain] = match
    const { rows } = await query(
      `SELECT pat.token, pat.abilities, pat.expires_at,
              u.id AS user_id, u.name, u.email, r.name AS role
         FROM personal_access_tokens pat
         JOIN users u ON u.id = pat.tokenable_id AND pat.tokenable_type = 'App\\Models\\User'
         JOIN roles r ON r.id = u.role_id
        WHERE pat.id = $1`,
      [id],
    )
    const row = rows[0]

    const hashed = crypto.createHash('sha256').update(plain).digest('hex')
    const valid =
      row &&
      crypto.timingSafeEqual(Buffer.from(row.token.trim()), Buffer.from(hashed)) &&
      (!row.expires_at || new Date(row.expires_at) > new Date())

    if (!valid) return res.status(401).json({ message: 'Unauthenticated.' })

    const abilities = JSON.parse(row.abilities || '[]')
    if (!abilities.includes('access') && !abilities.includes('*')) {
      return res.status(403).json({ message: 'Invalid ability provided.' })
    }

    req.user = { id: Number(row.user_id), name: row.name, email: row.email, role: row.role }
    query('UPDATE personal_access_tokens SET last_used_at = now() WHERE id = $1', [id]).catch(() => {})
    next()
  } catch (err) {
    next(err)
  }
}
