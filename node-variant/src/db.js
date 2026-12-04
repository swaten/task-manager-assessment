import pg from 'pg'

// PHP-FPM opens a DB connection per request; a long-running Node process instead keeps
// a pool of connections that concurrent requests borrow and return.
export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://taskapp:taskapp_secret@localhost:5432/task_manager',
  max: Number(process.env.PG_POOL_MAX || 10),
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
})

// DATE columns -> plain "YYYY-MM-DD" strings (pg would otherwise build JS Dates in local TZ)
pg.types.setTypeParser(1082, (value) => value)

pool.on('error', (err) => console.error('[pg] idle client error', err))

export const query = (text, params) => pool.query(text, params)
