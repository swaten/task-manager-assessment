import { expect, test } from '@playwright/test'
import { ADMIN, bearer, login, newApi, registerUser, runId, sidebar, snap, taskRow } from './helpers.js'

/**
 * NEGATIVE UI TESTS — what a user sees when things are not allowed or go wrong.
 *
 *  - route guards (guest -> login, user -> 403 on admin pages)
 *  - client-side validation on login, register, task form and AI form (no request is sent)
 *  - server-side errors surfaced in the UI (wrong password, duplicate email)
 *  - someone else's / missing task, unknown page
 *  - broken session (garbage tokens) -> back to login
 *  - cancelling a delete keeps the task
 */
let api
let fixture // { user, email, password, tokens } — regular user owned by this file
let otherTaskId // a task owned by a different user (fixture must not be able to open it)
let keepTitle

test.beforeAll(async () => {
  api = await newApi()
  fixture = await registerUser(api, 'e2e.neg.ui')
  keepTitle = `Do not delete me ${runId()}`
  await api.post('tasks', { headers: bearer(fixture.tokens.access_token), data: { title: keepTitle } })

  const other = await registerUser(api, 'e2e.neg.other')
  const res = await api.post('tasks', { headers: bearer(other.tokens.access_token), data: { title: `Private task ${runId()}` } })
  otherTaskId = (await res.json()).id
})

test.afterAll(async () => {
  await api?.dispose()
})

/** Count API calls matching a method + path while `fn` runs. */
async function countRequests(page, method, pathPart, fn) {
  let n = 0
  const listener = (req) => {
    if (req.method() === method && req.url().includes(pathPart)) n++
  }
  page.on('request', listener)
  await fn()
  page.off('request', listener)
  return n
}

test.describe('Route guards', () => {
  test('guest is sent to login, then back to the page they wanted', async ({ page }) => {
    await page.goto('/admin/users')
    await expect(page).toHaveURL(/\/login$/)

    await page.goto('/tasks?status=done')
    await expect(page).toHaveURL(/\/login$/)
    await page.locator('#email').fill(fixture.email)
    await page.locator('#password').fill(fixture.password)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(/\/tasks\?status=done$/)
  })

  test('broken / revoked session tokens -> redirected to login', async ({ page }) => {
    await page.goto('/login')
    await page.evaluate(() => {
      localStorage.setItem('tf_access_token', '1|garbage')
      localStorage.setItem('tf_refresh_token', '2|garbage')
      localStorage.setItem('tf_user', JSON.stringify({ id: 1, name: 'Fake', email: 'fake@example.com', role: 'admin' }))
    })
    await page.goto('/admin/users')
    await expect(page).toHaveURL(/\/login$/)
    expect(await page.evaluate(() => localStorage.getItem('tf_access_token'))).toBeNull()
  })
})

test.describe('Login & register forms', () => {
  test('login: empty form shows field errors without calling the API', async ({ page }) => {
    await page.goto('/login')
    const calls = await countRequests(page, 'POST', '/api/auth/login', async () => {
      await page.getByRole('button', { name: 'Sign in' }).click()
      await expect(page.getByText('Enter a valid email address.')).toBeVisible()
      await expect(page.getByText('Password is required.')).toBeVisible()
    })
    expect(calls).toBe(0)
    await expect(page).toHaveURL(/\/login$/)
  })

  test('login: wrong password shows an error and stays on the page', async ({ page }) => {
    await page.goto('/login')
    await page.locator('#email').fill(fixture.email)
    await page.locator('#password').fill('WrongPass1')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('alert')).toContainText('Invalid email or password.')
    await expect(page).toHaveURL(/\/login$/)
    expect(await page.evaluate(() => localStorage.getItem('tf_access_token'))).toBeNull()
    await snap(page, 'N1-login-wrong-password')
  })

  test('register: client-side validation catches every bad field', async ({ page }) => {
    await page.goto('/register')
    await page.locator('#name').fill('A')
    await page.locator('#email').fill('not-an-email')
    await page.locator('#password').fill('short')
    await page.locator('#password_confirmation').fill('different')
    const calls = await countRequests(page, 'POST', '/api/auth/register', async () => {
      await page.getByRole('button', { name: 'Create account' }).click()
      await expect(page.getByText('Name must be at least 2 characters.')).toBeVisible()
      await expect(page.getByText('Enter a valid email address.')).toBeVisible()
      await expect(page.getByText('Password must be at least 8 characters.')).toBeVisible()
      await expect(page.getByText('Passwords do not match.')).toBeVisible()

      await page.locator('#password').fill('onlyletters')
      await page.locator('#password_confirmation').fill('onlyletters')
      await page.getByRole('button', { name: 'Create account' }).click()
      await expect(page.getByText('Password must contain letters and numbers.')).toBeVisible()
    })
    expect(calls).toBe(0)
    await snap(page, 'N2-register-validation')
  })

  test('register: duplicate email shows the server error under the email field', async ({ page }) => {
    await page.goto('/register')
    await page.locator('#name').fill('Copy Cat')
    await page.locator('#email').fill(fixture.email)
    await page.locator('#password').fill('Passw0rd123')
    await page.locator('#password_confirmation').fill('Passw0rd123')
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page.getByText(/email has already been taken/i)).toBeVisible()
    await expect(page).toHaveURL(/\/register$/)
  })
})

test.describe('Signed in as a regular user', () => {
  test.beforeEach(async ({ page }) => {
    // reuse the API session instead of logging in through the form each time (keeps us under the login rate limit)
    await page.goto('/login')
    await page.evaluate(({ tokens }) => {
      localStorage.setItem('tf_access_token', tokens.access_token)
      localStorage.setItem('tf_refresh_token', tokens.refresh_token)
      localStorage.setItem('tf_user', JSON.stringify(tokens.user))
    }, fixture)
    await page.goto('/')
    await expect(page.getByRole('heading', { name: /^Hello,/ })).toBeVisible()
  })

  test('admin pages show 403 and admin links are hidden', async ({ page }) => {
    await expect(page.getByRole('navigation').getByRole('link', { name: 'Users & roles' })).toHaveCount(0)
    await expect(page.getByRole('navigation').getByRole('link', { name: 'Audit log' })).toHaveCount(0)

    for (const path of ['/admin/users', '/admin/audit-logs', '/admin']) {
      await page.goto(path)
      await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible()
    }
    await snap(page, 'N3-user-on-admin-page')
  })

  test('task form: empty or too-short title is blocked before any request', async ({ page }) => {
    await sidebar(page, 'New task').click()
    const calls = await countRequests(page, 'POST', '/api/tasks', async () => {
      await page.getByRole('button', { name: 'Create task' }).click()
      await expect(page.getByText('Title is required.')).toBeVisible()
      await page.locator('#title').fill('ab')
      await page.getByRole('button', { name: 'Create task' }).click()
      await expect(page.getByText('Title must be at least 3 characters.')).toBeVisible()
    })
    expect(calls).toBe(0)
    await expect(page).toHaveURL(/\/tasks\/new$/)
    // regular users don't get the owner picker
    await expect(page.locator('#user_id')).toHaveCount(0)
    await snap(page, 'N4-task-form-validation')
  })

  test('AI form: too-short description is rejected', async ({ page }) => {
    await sidebar(page, 'Describe with AI').click()
    const calls = await countRequests(page, 'POST', '/api/ai/parse-task', async () => {
      await page.locator('#ai-text').fill('abc')
      await page.getByRole('button', { name: 'Generate draft' }).click()
      await expect(page.getByText('Describe the task in at least a few words.')).toBeVisible()
    })
    expect(calls).toBe(0)
    await expect(page.getByText('Review the draft')).toHaveCount(0)
  })

  test("opening someone else's task shows Access denied", async ({ page }) => {
    await page.goto(`/tasks/${otherTaskId}/edit`)
    const alert = page.getByRole('alert')
    await expect(alert).toContainText('Access denied')
    await expect(alert).toContainText('You do not have permission to do that.')
    await expect(page.locator('#title')).toHaveCount(0) // no form rendered
    await snap(page, 'N5-someone-elses-task')
  })

  test('a task that does not exist shows Not found', async ({ page }) => {
    await page.goto('/tasks/99999999/edit')
    const alert = page.getByRole('alert')
    await expect(alert).toContainText('Could not load task')
    await expect(alert).toContainText('not found')
  })

  test('unknown page shows 404', async ({ page }) => {
    await page.goto('/this/page/does-not-exist')
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  })

  test('cancelling a delete keeps the task', async ({ page }) => {
    await sidebar(page, 'My tasks').click()
    await expect(taskRow(page, keepTitle)).toBeVisible()
    const calls = await countRequests(page, 'DELETE', '/api/tasks/', async () => {
      await page.getByRole('button', { name: `Delete ${keepTitle}`, exact: true }).click()
      const dialog = page.getByRole('dialog', { name: 'Delete task?' })
      await expect(dialog).toBeVisible()
      await dialog.getByRole('button', { name: 'Cancel' }).click()
      await expect(dialog).toHaveCount(0)
    })
    expect(calls).toBe(0)
    await page.reload()
    await expect(taskRow(page, keepTitle)).toBeVisible()
  })

  test('filters with no matches show an empty state, not an error', async ({ page }) => {
    await page.goto(`/tasks?search=${encodeURIComponent('zzz-no-such-task-' + runId())}`)
    await expect(page.getByText('No tasks match these filters')).toBeVisible()
    await expect(page.getByRole('alert')).toHaveCount(0)
  })

  test('a tampered status filter in the URL shows an error with Retry', async ({ page }) => {
    await page.goto('/tasks?status=hacked')
    const alert = page.getByRole('alert')
    await expect(alert).toContainText('Could not load tasks')
    await expect(alert.getByRole('button', { name: 'Retry' })).toBeVisible()
    await snap(page, 'N6-tampered-filter')
  })
})

test('admin cannot change their own role in the UI', async ({ page }) => {
  // logs in through the form once (admin) — the self-demotion is also rejected by the API (see api-negative)
  await login(page, ADMIN)
  await sidebar(page, 'Users & roles').click()
  await page.getByPlaceholder('Search name or email…').fill(ADMIN.email)
  const row = page.getByRole('row').filter({ hasText: ADMIN.email })
  await expect(row).toHaveCount(1)
  await expect(row.locator('select')).toBeDisabled()
  await expect(row).toContainText('(you)')
})
