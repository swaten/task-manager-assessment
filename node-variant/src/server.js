import express from 'express'
import { authenticate } from './auth.js'
import { pool } from './db.js'
import { tasksRouter } from './tasks.js'

const app = express()
app.disable('x-powered-by')
app.use(express.json())

app.get('/up', async (_req, res) => {
  await pool.query('SELECT 1')
  res.json({ status: 'ok' })
})

app.use('/api/tasks', authenticate, tasksRouter)

app.use((_req, res) => res.status(404).json({ message: 'Not found.' }))

// Express 5 forwards async errors here automatically.
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  console.error(err)
  res.status(500).json({ message: 'Server error.' })
})

const port = Number(process.env.PORT || 4000)
const server = app.listen(port, () => console.log(`Node variant listening on http://localhost:${port}`))

const shutdown = () => server.close(() => pool.end().then(() => process.exit(0)))
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
