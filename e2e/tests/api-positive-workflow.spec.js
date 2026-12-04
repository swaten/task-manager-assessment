import { expect, request, test } from '@playwright/test'
import { ADMIN, BASE_URL, futureDate, runId, tomorrowCandidates } from './helpers.js'

/**
 * POSITIVE API WORKFLOW (every Laravel feature is an API — this exercises them in order)
 *
 *  register -> me -> create -> list/filter/search -> show -> update -> status -> summary
 *  -> AI draft -> refresh (rotation) -> admin: list all, users+counts, edit other user's task,
 *  assign task, change role, audit log -> delete -> logout
 */
test.describe.serial('API positive workflow', () => {
  const id = runId()
  const user = {
    name: `E2E Api ${id}`,
    email: `e2e.api.${id}@example.com`,
    password: 'Passw0rd123',
  }
  let api
  let userTokens
  let adminTokens
  let taskId
  let assignedTaskId

  const auth = (token) => ({ headers: { Authorization: `Bearer ${token}` } })

  test.beforeAll(async () => {
    api = await request.newContext({
      baseURL: `${BASE_URL}/api/`,
      extraHTTPHeaders: { Accept: 'application/json' },
    })
  })

  test.afterAll(async () => {
    await api?.dispose()
  })

  test('1. register a new user (always gets the "user" role + token pair)', async () => {
    const res = await api.post('auth/register', {
      data: { ...user, password_confirmation: user.password, role: 'admin' /* must be ignored */ },
    })
    expect(res.status()).toBe(201)
    const body = await res.json()
    expect(body.user).toMatchObject({ name: user.name, email: user.email, role: 'user' })
    expect(body.token_type).toBe('Bearer')
    expect(body.access_token).toBeTruthy()
    expect(body.refresh_token).toBeTruthy()
    expect(body.expires_in).toBeGreaterThan(0)
    userTokens = body
  })

  test('2. login + /auth/me', async () => {
    const res = await api.post('auth/login', { data: { email: user.email, password: user.password } })
    expect(res.status()).toBe(200)
    userTokens = await res.json()

    const me = await api.get('auth/me', auth(userTokens.access_token))
    expect(me.status()).toBe(200)
    expect(await me.json()).toMatchObject({ email: user.email, role: 'user' })
  })

  test('3. create a task (201)', async () => {
    const res = await api.post('tasks', {
      ...auth(userTokens.access_token),
      data: {
        title: `API task ${id}`,
        description: 'Created by the Playwright API workflow',
        priority: 'high',
        due_date: futureDate(5),
      },
    })
    expect(res.status()).toBe(201)
    const task = await res.json()
    expect(task).toMatchObject({ title: `API task ${id}`, status: 'todo', priority: 'high', due_date: futureDate(5) })
    expect(task.is_overdue).toBe(false)
    taskId = task.id
  })

  test('4. list, filter and search my tasks (paginated)', async () => {
    const list = await api.get('tasks?per_page=5', auth(userTokens.access_token))
    expect(list.status()).toBe(200)
    const body = await list.json()
    expect(body.meta).toMatchObject({ current_page: 1, per_page: 5, total: 1 })
    expect(body.data[0].id).toBe(taskId)
    expect(body.data[0].owner).toBeUndefined() // owner info is admin-only

    const filtered = await (await api.get('tasks?status=todo&priority=high', auth(userTokens.access_token))).json()
    expect(filtered.data.map((t) => t.id)).toContain(taskId)

    const searched = await (await api.get(`tasks?search=${id}`, auth(userTokens.access_token))).json()
    expect(searched.meta.total).toBe(1)
  })

  test('5. show, update and change status', async () => {
    const show = await api.get(`tasks/${taskId}`, auth(userTokens.access_token))
    expect(show.status()).toBe(200)

    const upd = await api.patch(`tasks/${taskId}`, {
      ...auth(userTokens.access_token),
      data: { title: `API task ${id} (edited)`, description: 'Edited via PATCH' },
    })
    expect(upd.status()).toBe(200)
    expect(await upd.json()).toMatchObject({ title: `API task ${id} (edited)`, priority: 'high' })

    const status = await api.patch(`tasks/${taskId}/status`, {
      ...auth(userTokens.access_token),
      data: { status: 'in-progress' },
    })
    expect(status.status()).toBe(200)
    expect((await status.json()).status).toBe('in-progress')
  })

  test('6. dashboard summary reflects my tasks', async () => {
    const res = await api.get('tasks/summary', auth(userTokens.access_token))
    expect(res.status()).toBe(200)
    expect(await res.json()).toMatchObject({ total: 1, by_status: { todo: 0, 'in-progress': 1, done: 0 }, overdue: 0 })
  })

  test('7. AI: describe a task -> structured draft (nothing saved)', async () => {
    const res = await api.post('ai/parse-task', {
      ...auth(userTokens.access_token),
      data: { text: 'Urgent: call the vendor about the delayed invoice tomorrow' },
    })
    expect(res.status()).toBe(200)
    const draft = await res.json()
    expect(['ai', 'rules']).toContain(draft.source)
    expect(draft.task.title.length).toBeGreaterThan(3)
    expect(draft.task.priority).toBe('high')
    expect(tomorrowCandidates()).toContain(draft.task.due_date)

    // still only one task -> the draft was not persisted
    const summary = await (await api.get('tasks/summary', auth(userTokens.access_token))).json()
    expect(summary.total).toBe(1)
  })

  test('8. refresh token rotation issues a new working pair', async () => {
    const res = await api.post('auth/refresh', auth(userTokens.refresh_token))
    expect(res.status()).toBe(200)
    const fresh = await res.json()
    expect(fresh.access_token).not.toBe(userTokens.access_token)
    expect(fresh.refresh_token).not.toBe(userTokens.refresh_token)

    const me = await api.get('auth/me', auth(fresh.access_token))
    expect(me.status()).toBe(200)
    userTokens = fresh
  })

  test('9. admin: sees all tasks with owner info', async () => {
    const res = await api.post('auth/login', { data: ADMIN })
    expect(res.status()).toBe(200)
    adminTokens = await res.json()
    expect(adminTokens.user.role).toBe('admin')

    const list = await (await api.get(`tasks?search=${id}`, auth(adminTokens.access_token))).json()
    expect(list.data[0]).toMatchObject({ id: taskId, owner: { email: user.email } })
  })

  test('10. admin: edits another user\'s task and assigns a new one to them', async () => {
    const upd = await api.patch(`tasks/${taskId}`, {
      ...auth(adminTokens.access_token),
      data: { priority: 'medium' },
    })
    expect(upd.status()).toBe(200)

    const created = await api.post('tasks', {
      ...auth(adminTokens.access_token),
      data: { title: `Assigned by admin ${id}`, user_id: userTokens.user.id },
    })
    expect(created.status()).toBe(201)
    const assigned = await created.json()
    expect(assigned.user_id).toBe(userTokens.user.id)
    assignedTaskId = assigned.id

    // the user can now see the assigned task
    const mine = await (await api.get('tasks', auth(userTokens.access_token))).json()
    expect(mine.data.map((t) => t.id)).toEqual(expect.arrayContaining([taskId, assignedTaskId]))
  })

  test('11. admin: users list with task counts, then promote the user', async () => {
    const users = await (await api.get(`admin/users?search=${encodeURIComponent(user.email)}`, auth(adminTokens.access_token))).json()
    expect(users.total).toBe(1)
    expect(users.data[0].task_counts).toMatchObject({ total: 2, todo: 1, 'in-progress': 1, done: 0 })

    const options = await (await api.get('admin/users/options', auth(adminTokens.access_token))).json()
    expect(options.map((u) => u.email)).toContain(user.email)

    const promote = await api.patch(`admin/users/${userTokens.user.id}/role`, {
      ...auth(adminTokens.access_token),
      data: { role: 'admin' },
    })
    expect(promote.status()).toBe(200)
    expect((await promote.json()).role).toBe('admin')
  })

  test('12. admin: audit log recorded the admin actions', async () => {
    const res = await api.get('admin/audit-logs?per_page=50', auth(adminTokens.access_token))
    expect(res.status()).toBe(200)
    const logs = (await res.json()).data

    const mineOnly = logs.filter(
      (l) => (l.target_type === 'task' && [taskId, assignedTaskId].includes(l.target_id)) ||
             (l.target_type === 'user' && l.target_id === userTokens.user.id),
    )
    const actions = mineOnly.map((l) => l.action)
    expect(actions).toEqual(expect.arrayContaining(['task.updated', 'task.created', 'user.role_changed']))

    const roleChange = mineOnly.find((l) => l.action === 'user.role_changed')
    expect(roleChange.meta).toMatchObject({ from: 'user', to: 'admin' })
    expect(roleChange.actor.name).toBeTruthy()
  })

  test('13. delete tasks (204) and logout (204)', async () => {
    for (const tid of [taskId, assignedTaskId]) {
      const del = await api.delete(`tasks/${tid}`, auth(userTokens.access_token))
      expect(del.status()).toBe(204)
    }
    const gone = await api.get(`tasks/${taskId}`, auth(userTokens.access_token))
    expect(gone.status()).toBe(404)

    for (const t of [userTokens, adminTokens]) {
      const out = await api.post('auth/logout', auth(t.access_token))
      expect(out.status()).toBe(204)
    }
  })
})
