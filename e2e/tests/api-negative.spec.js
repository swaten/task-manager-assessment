import { expect, test } from '@playwright/test'
import { ADMIN, bearer, newApi, registerUser, runId } from './helpers.js'

/**
 * NEGATIVE API TESTS — every way a request should be refused, and with which status code.
 *
 *   401  no / bad / expired / revoked token, wrong credentials
 *   403  wrong token type, wrong role, someone else's task, assigning to others
 *   404  missing records, unknown routes
 *   422  validation (auth, tasks, filters, AI, admin)
 *   429  brute-force protection on login
 */
let api
let alice // regular user
let bob // regular user
let admin // admin tokens
let bobsTask

test.beforeAll(async () => {
  api = await newApi()
  alice = await registerUser(api, 'e2e.neg.alice')
  bob = await registerUser(api, 'e2e.neg.bob')
  const res = await api.post('tasks', {
    headers: bearer(bob.tokens.access_token),
    data: { title: `Bob private task ${runId()}`, priority: 'high' },
  })
  bobsTask = await res.json()
  admin = await (await api.post('auth/login', { data: ADMIN })).json()
})

test.afterAll(async () => {
  await api?.dispose()
})

const errorsOf = async (res) => Object.keys((await res.json()).errors ?? {})

test.describe('Auth — registration', () => {
  test('missing fields -> 422 with an error per field', async () => {
    const res = await api.post('auth/register', { data: {} })
    expect(res.status()).toBe(422)
    expect(await errorsOf(res)).toEqual(expect.arrayContaining(['name', 'email', 'password']))
  })

  test('invalid email, weak password and mismatched confirmation -> 422', async () => {
    const cases = [
      [{ name: 'Test', email: 'not-an-email', password: 'Passw0rd123', password_confirmation: 'Passw0rd123' }, 'email'],
      [{ name: 'Test', email: `w.${runId()}@example.com`, password: 'short1', password_confirmation: 'short1' }, 'password'],
      [{ name: 'Test', email: `w.${runId()}@example.com`, password: 'onlyletters', password_confirmation: 'onlyletters' }, 'password'],
      [{ name: 'Test', email: `w.${runId()}@example.com`, password: '1234567890', password_confirmation: '1234567890' }, 'password'],
      [{ name: 'Test', email: `w.${runId()}@example.com`, password: 'Passw0rd123', password_confirmation: 'Different1' }, 'password'],
      [{ name: 'T', email: `w.${runId()}@example.com`, password: 'Passw0rd123', password_confirmation: 'Passw0rd123' }, 'name'],
    ]
    for (const [data, field] of cases) {
      const res = await api.post('auth/register', { data })
      expect(res.status(), JSON.stringify(data)).toBe(422)
      expect(await errorsOf(res)).toContain(field)
    }
  })

  test('duplicate email -> 422 (case-insensitive)', async () => {
    const res = await api.post('auth/register', {
      data: { name: 'Copy Cat', email: alice.email.toUpperCase(), password: 'Passw0rd123', password_confirmation: 'Passw0rd123' },
    })
    expect(res.status()).toBe(422)
    expect((await res.json()).errors.email[0]).toMatch(/already been taken/i)
  })
})

test.describe('Auth — login & tokens', () => {
  test('wrong password / unknown email -> 401, missing fields -> 422', async () => {
    expect((await api.post('auth/login', { data: { email: alice.email, password: 'WrongPass1' } })).status()).toBe(401)
    expect((await api.post('auth/login', { data: { email: `nobody.${runId()}@example.com`, password: 'Passw0rd123' } })).status()).toBe(401)
    const empty = await api.post('auth/login', { data: {} })
    expect(empty.status()).toBe(422)
    expect(await errorsOf(empty)).toEqual(expect.arrayContaining(['email', 'password']))
  })

  test('protected endpoints without a valid token -> 401 (always JSON)', async () => {
    expect((await api.get('tasks')).status()).toBe(401)
    expect((await api.get('auth/me', { headers: bearer('garbage') })).status()).toBe(401)
    expect((await api.get('auth/me', { headers: bearer('999999|not-a-real-token') })).status()).toBe(401)

    // even when the client asks for HTML, API errors stay JSON
    const html = await api.get('tasks', { headers: { Accept: 'text/html' } })
    expect(html.status()).toBe(401)
    expect(html.headers()['content-type']).toContain('application/json')
    expect((await html.json()).message).toBe('Unauthenticated.')
  })

  test('refresh token cannot call the API, access token cannot refresh -> 403', async () => {
    const { tokens } = await registerUser(api, 'e2e.neg.tok')
    expect((await api.get('tasks', { headers: bearer(tokens.refresh_token) })).status()).toBe(403)
    expect((await api.post('auth/refresh', { headers: bearer(tokens.access_token) })).status()).toBe(403)
  })

  test('a used refresh token is rejected (rotation) -> 401', async () => {
    const { tokens } = await registerUser(api, 'e2e.neg.rot')
    expect((await api.post('auth/refresh', { headers: bearer(tokens.refresh_token) })).status()).toBe(200)
    expect((await api.post('auth/refresh', { headers: bearer(tokens.refresh_token) })).status()).toBe(401)
    // the access token from the rotated pair died too
    expect((await api.get('auth/me', { headers: bearer(tokens.access_token) })).status()).toBe(401)
  })

  test('after logout both tokens of the pair are dead -> 401', async () => {
    const { tokens } = await registerUser(api, 'e2e.neg.out')
    expect((await api.post('auth/logout', { headers: bearer(tokens.access_token) })).status()).toBe(204)
    expect((await api.get('auth/me', { headers: bearer(tokens.access_token) })).status()).toBe(401)
    expect((await api.post('auth/refresh', { headers: bearer(tokens.refresh_token) })).status()).toBe(401)
  })

  test('brute force: the 6th login attempt within a minute -> 429', async () => {
    const email = `e2e.brute.${runId()}@example.com` // unique, so other tests are not throttled
    const codes = []
    for (let i = 0; i < 6; i++) {
      codes.push((await api.post('auth/login', { data: { email, password: 'WrongPass1' } })).status())
    }
    expect(codes.slice(0, 5)).toEqual([401, 401, 401, 401, 401])
    expect(codes[5]).toBe(429)
  })
})

test.describe('Tasks — validation', () => {
  test('create with invalid fields -> 422 listing every bad field', async () => {
    const res = await api.post('tasks', {
      headers: bearer(alice.tokens.access_token),
      data: { title: 'ab', status: 'blocked', priority: 'urgent', due_date: '31/12/2030', description: 'x'.repeat(5001) },
    })
    expect(res.status()).toBe(422)
    expect(await errorsOf(res)).toEqual(expect.arrayContaining(['title', 'status', 'priority', 'due_date', 'description']))
  })

  test('create with no body, blank title or impossible date -> 422', async () => {
    const h = { headers: bearer(alice.tokens.access_token) }
    expect(await errorsOf(await api.post('tasks', { ...h, data: {} }))).toContain('title')
    expect(await errorsOf(await api.post('tasks', { ...h, data: { title: '     ' } }))).toContain('title')
    expect(await errorsOf(await api.post('tasks', { ...h, data: { title: 'Valid title', due_date: '2030-02-31' } }))).toContain('due_date')
    expect(await errorsOf(await api.post('tasks', { ...h, data: { title: 'x'.repeat(256) } }))).toContain('title')
  })

  test('update with blank title / bad status -> 422 and nothing changes', async () => {
    const h = { headers: bearer(alice.tokens.access_token) }
    const task = await (await api.post('tasks', { ...h, data: { title: 'Alice keeps this title' } })).json()

    expect((await api.patch(`tasks/${task.id}`, { ...h, data: { title: '' } })).status()).toBe(422)
    expect((await api.patch(`tasks/${task.id}/status`, { ...h, data: { status: 'finished' } })).status()).toBe(422)
    expect((await api.patch(`tasks/${task.id}/status`, { ...h, data: {} })).status()).toBe(422)

    const after = await (await api.get(`tasks/${task.id}`, h)).json()
    expect(after).toMatchObject({ title: 'Alice keeps this title', status: 'todo' })
  })

  test('invalid list filters are rejected, not silently ignored -> 422', async () => {
    const h = { headers: bearer(alice.tokens.access_token) }
    for (const qs of ['status=bogus', 'priority=urgent', 'sort=password', 'direction=sideways', 'per_page=500', 'page=0']) {
      expect((await api.get(`tasks?${qs}`, h)).status(), qs).toBe(422)
    }
  })
})

test.describe('Tasks — ownership & missing records', () => {
  test("a user cannot read, edit, change status of or delete someone else's task -> 403", async () => {
    const h = { headers: bearer(alice.tokens.access_token) }
    expect((await api.get(`tasks/${bobsTask.id}`, h)).status()).toBe(403)
    expect((await api.patch(`tasks/${bobsTask.id}`, { ...h, data: { title: 'Hijacked!' } })).status()).toBe(403)
    expect((await api.patch(`tasks/${bobsTask.id}/status`, { ...h, data: { status: 'done' } })).status()).toBe(403)
    expect((await api.delete(`tasks/${bobsTask.id}`, h)).status()).toBe(403)

    // Bob's task is untouched
    const still = await (await api.get(`tasks/${bobsTask.id}`, { headers: bearer(bob.tokens.access_token) })).json()
    expect(still).toMatchObject({ title: bobsTask.title, status: 'todo' })
  })

  test("other users' tasks never appear in a user's list, even with user_id or search", async () => {
    const h = { headers: bearer(alice.tokens.access_token) }
    for (const qs of [`user_id=${bob.user.id}`, `search=${encodeURIComponent('Bob private')}`, 'per_page=50']) {
      const list = await (await api.get(`tasks?${qs}`, h)).json()
      expect(list.data.every((t) => t.user_id === alice.user.id), qs).toBe(true)
    }
    // dashboard counters are scoped the same way: Alice's summary matches Alice's own list
    const summary = await (await api.get('tasks/summary', h)).json()
    const ownList = await (await api.get('tasks?per_page=1', h)).json()
    expect(summary.total).toBe(ownList.meta.total)
  })

  test('a user cannot create a task for someone else -> 403', async () => {
    const res = await api.post('tasks', {
      headers: bearer(alice.tokens.access_token),
      data: { title: 'Sneaky task for Bob', user_id: bob.user.id },
    })
    expect(res.status()).toBe(403)
  })

  test('missing or malformed task ids -> 404', async () => {
    const h = { headers: bearer(alice.tokens.access_token) }
    expect((await api.get('tasks/99999999', h)).status()).toBe(404)
    expect((await api.patch('tasks/99999999', { ...h, data: { title: 'Nope nope' } })).status()).toBe(404)
    expect((await api.delete('tasks/99999999', h)).status()).toBe(404)
    expect((await api.get('tasks/not-a-number', h)).status()).toBe(404)
  })

  test('a deleted task is gone for good -> 404', async () => {
    const h = { headers: bearer(alice.tokens.access_token) }
    const task = await (await api.post('tasks', { ...h, data: { title: 'Delete me twice' } })).json()
    expect((await api.delete(`tasks/${task.id}`, h)).status()).toBe(204)
    expect((await api.delete(`tasks/${task.id}`, h)).status()).toBe(404)
  })
})

test.describe('AI endpoint', () => {
  test('too short, too long or missing text -> 422', async () => {
    const h = { headers: bearer(alice.tokens.access_token) }
    for (const data of [{}, { text: 'abc' }, { text: 'x'.repeat(1001) }]) {
      const res = await api.post('ai/parse-task', { ...h, data })
      expect(res.status()).toBe(422)
      expect(await errorsOf(res)).toContain('text')
    }
  })

  test('requires authentication -> 401', async () => {
    expect((await api.post('ai/parse-task', { data: { text: 'Call the vendor tomorrow' } })).status()).toBe(401)
  })
})

test.describe('Admin area', () => {
  test('regular users get 403 on every admin endpoint', async () => {
    const h = { headers: bearer(alice.tokens.access_token) }
    expect((await api.get('admin/users', h)).status()).toBe(403)
    expect((await api.get('admin/users/options', h)).status()).toBe(403)
    expect((await api.get('admin/audit-logs', h)).status()).toBe(403)
    const promote = await api.patch(`admin/users/${alice.user.id}/role`, { ...h, data: { role: 'admin' } })
    expect(promote.status()).toBe(403)
    // ...and she is still a regular user
    expect((await (await api.get('auth/me', h)).json()).role).toBe('user')
  })

  test('guests get 401 on admin endpoints', async () => {
    expect((await api.get('admin/users')).status()).toBe(401)
    expect((await api.get('admin/audit-logs')).status()).toBe(401)
  })

  test('admin: invalid role -> 422, unknown user -> 404, demoting yourself -> 422', async () => {
    const h = { headers: bearer(admin.access_token) }
    const bad = await api.patch(`admin/users/${alice.user.id}/role`, { ...h, data: { role: 'superadmin' } })
    expect(bad.status()).toBe(422)
    expect(await errorsOf(bad)).toContain('role')

    expect((await api.patch('admin/users/99999999/role', { ...h, data: { role: 'admin' } })).status()).toBe(404)

    const self = await api.patch(`admin/users/${admin.user.id}/role`, { ...h, data: { role: 'user' } })
    expect(self.status()).toBe(422)
    expect((await self.json()).message).toMatch(/cannot remove your own admin role/i)
  })

  test('admin: assigning a task to a non-existent user -> 422', async () => {
    const res = await api.post('tasks', {
      headers: bearer(admin.access_token),
      data: { title: 'Ghost owner task', user_id: 99999999 },
    })
    expect(res.status()).toBe(422)
    expect(await errorsOf(res)).toContain('user_id')
  })
})

test('unknown API route -> 404 JSON', async () => {
  const res = await api.get('this-route-does-not-exist', { headers: bearer(alice.tokens.access_token) })
  expect(res.status()).toBe(404)
  expect(res.headers()['content-type']).toContain('application/json')
})
