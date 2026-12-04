import { expect, test } from '@playwright/test'
import { ADMIN, expectToast, futureDate, login, logout, runId, sidebar, snap, statValue, taskRow, tomorrowCandidates } from './helpers.js'

/**
 * POSITIVE UI WORKFLOW — the assessment's happy path, exactly as a reviewer would click it.
 *
 *  Part A (regular user): register -> dashboard -> create -> edit -> inline status -> filter/search
 *                         -> AI "describe a task" -> delete -> dashboard counts -> logout/login
 *  Part B (admin):        login -> all tasks + owner filter -> edit user's task -> assign a task
 *                         -> users & roles (counts, promote) -> audit log -> logout
 */
test.describe.serial('UI positive workflow', () => {
  const id = runId()
  const user = {
    first: 'Riya',
    name: `Riya E2E ${id}`,
    email: `e2e.ui.${id}@example.com`,
    password: 'Passw0rd123',
  }
  const manualTitle = `Prepare sprint demo ${id}`
  const editedTitle = `Prepare sprint demo deck ${id}`
  const throwawayTitle = `Throwaway task ${id}`
  const assignedTitle = `Review QA checklist ${id}`
  let aiTitle

  test('A. regular user journey', async ({ page }) => {
    await test.step('Register a new account -> lands on dashboard as "user"', async () => {
      await page.goto('/register')
      await page.locator('#name').fill(user.name)
      await page.locator('#email').fill(user.email)
      await page.locator('#password').fill(user.password)
      await page.locator('#password_confirmation').fill(user.password)
      await page.getByRole('button', { name: 'Create account' }).click()

      await expect(page).toHaveURL(/\/$/)
      await expect(page.getByRole('heading', { name: `Hello, ${user.first}` })).toBeVisible()
      await expectToast(page, 'Account created')
      await expect(page.getByRole('banner')).toContainText(user.email)
      await expect(page.getByRole('banner')).toContainText(/user/i)
      // admin navigation is not rendered for regular users
      await expect(sidebar(page, 'Users & roles')).toHaveCount(0)
      await expect(statValue(page, '/tasks')).toHaveText('0')
      await snap(page, 'A1-dashboard-new-user')
    })

    await test.step('Create a task manually', async () => {
      await sidebar(page, 'New task').click()
      await expect(page.getByRole('heading', { name: 'New task' })).toBeVisible()
      await page.locator('#title').fill(manualTitle)
      await page.locator('#description').fill('Slides + live walkthrough of the task manager')
      await page.locator('#priority').selectOption('high')
      await page.locator('#due_date').fill(futureDate(7))
      await snap(page, 'A2-new-task-form')
      await page.getByRole('button', { name: 'Create task' }).click()

      await expectToast(page, 'Task created.')
      await expect(page).toHaveURL(/\/tasks$/)
      const row = taskRow(page, manualTitle)
      await expect(row).toBeVisible()
      await expect(row).toContainText('High')
    })

    await test.step('Edit the task title', async () => {
      await page.getByRole('link', { name: `Edit ${manualTitle}`, exact: true }).click()
      await expect(page.getByRole('heading', { name: 'Edit task' })).toBeVisible()
      await expect(page.locator('#title')).toHaveValue(manualTitle)
      await page.locator('#title').fill(editedTitle)
      await page.getByRole('button', { name: 'Save changes' }).click()

      await expectToast(page, 'Task updated.')
      await expect(taskRow(page, editedTitle)).toBeVisible()
    })

    await test.step('Change status inline (persists after reload)', async () => {
      const status = page.getByRole('combobox', { name: `Status of ${editedTitle}` })
      const saved = page.waitForResponse((r) => r.url().includes('/status') && r.request().method() === 'PATCH' && r.ok())
      await status.selectOption('in-progress')
      await saved
      await page.reload()
      await expect(page.getByRole('combobox', { name: `Status of ${editedTitle}` })).toHaveValue('in-progress')
    })

    await test.step('Filter by status and search', async () => {
      await page.getByRole('button', { name: 'In progress', exact: true }).click()
      await expect(page).toHaveURL(/status=in-progress/)
      await expect(taskRow(page, editedTitle)).toBeVisible()

      await page.getByRole('button', { name: 'All', exact: true }).click()
      await page.getByLabel('Search tasks').fill(`deck ${id}`)
      await expect(page).toHaveURL(/search=/)
      await expect(taskRow(page, editedTitle)).toBeVisible()
      await snap(page, 'A3-filtered-list')
      await page.getByRole('button', { name: 'Clear filters' }).click()
      await expect(page).toHaveURL(/\/tasks$/)
    })

    await test.step('AI: describe a task -> review the draft -> save', async () => {
      await sidebar(page, 'Describe with AI').click()
      await page.locator('#ai-text').fill(`Urgent: send the signed contract to the client tomorrow ${id}`)
      await page.getByRole('button', { name: 'Generate draft' }).click()

      await expect(page.getByText('Review the draft')).toBeVisible()
      await expect(page.getByText(/Rule-based parser|AI ·/)).toBeVisible()
      await expect(page.locator('#priority')).toHaveValue('high')
      expect(tomorrowCandidates()).toContain(await page.locator('#due_date').inputValue())
      aiTitle = await page.locator('#title').inputValue()
      expect(aiTitle.length).toBeGreaterThan(3)
      await snap(page, 'A4-ai-draft')

      await page.getByRole('button', { name: 'Create task' }).click()
      await expectToast(page, 'Task created from your description.')
      await expect(taskRow(page, aiTitle)).toBeVisible()
    })

    await test.step('Create and delete a throwaway task (with confirmation)', async () => {
      await sidebar(page, 'New task').click()
      await page.locator('#title').fill(throwawayTitle)
      await page.getByRole('button', { name: 'Create task' }).click()
      await expect(taskRow(page, throwawayTitle)).toBeVisible()

      await page.getByRole('button', { name: `Delete ${throwawayTitle}`, exact: true }).click()
      const dialog = page.getByRole('dialog', { name: 'Delete task?' })
      await expect(dialog).toContainText(throwawayTitle)
      await dialog.getByRole('button', { name: 'Delete', exact: true }).click()

      await expectToast(page, 'Task deleted.')
      await expect(page.getByRole('link', { name: throwawayTitle, exact: true })).toHaveCount(0)
    })

    await test.step('Dashboard counters reflect the work', async () => {
      await sidebar(page, 'Dashboard').click()
      await expect(statValue(page, '/tasks')).toHaveText('2') // total
      await expect(statValue(page, '/tasks?status=in-progress')).toHaveText('1')
      await expect(statValue(page, '/tasks?status=todo')).toHaveText('1')
      await expect(page.getByRole('link', { name: editedTitle })).toBeVisible() // "Recently added"
      await snap(page, 'A5-dashboard-after-work')
    })

    await test.step('Sign out and sign back in', async () => {
      await logout(page)
      await login(page, user)
      await expect(page.getByRole('heading', { name: `Hello, ${user.first}` })).toBeVisible()
      await logout(page)
    })
  })

  test('B. admin journey', async ({ page }) => {
    await test.step('Admin signs in and sees admin navigation', async () => {
      await login(page, ADMIN)
      await expect(page.getByRole('banner')).toContainText(/admin/i)
      await expect(sidebar(page, 'Users & roles')).toBeVisible()
      await expect(sidebar(page, 'Audit log')).toBeVisible()
    })

    await test.step('All tasks, filtered by the new user as owner', async () => {
      await sidebar(page, 'All tasks').click()
      await expect(page.getByRole('heading', { name: 'All tasks' })).toBeVisible()
      const owner = page.getByLabel('Owner filter')
      await expect(owner.locator('option', { hasText: user.name })).toHaveCount(1)
      await owner.selectOption({ label: user.name })
      await expect(page).toHaveURL(/user_id=\d+/)

      const row = taskRow(page, editedTitle)
      await expect(row).toBeVisible()
      await expect(row).toContainText(user.name) // owner column
      await expect(taskRow(page, aiTitle)).toBeVisible()
      await snap(page, 'B1-admin-all-tasks-owner-filter')
    })

    await test.step("Edit the user's task (admin override)", async () => {
      await page.getByRole('link', { name: `Edit ${editedTitle}`, exact: true }).click()
      await expect(page.getByText(`owned by ${user.name}`)).toBeVisible()
      await page.locator('#priority').selectOption('low')
      await page.getByRole('button', { name: 'Save changes' }).click()
      await expectToast(page, 'Task updated.')
    })

    await test.step('Create a task assigned to the user', async () => {
      await sidebar(page, 'New task').click()
      await page.locator('#title').fill(assignedTitle)
      const ownerSelect = page.locator('#user_id')
      await expect(ownerSelect.locator('option', { hasText: user.email })).toHaveCount(1)
      await ownerSelect.selectOption({ label: `${user.name} — ${user.email}` })
      await page.getByRole('button', { name: 'Create task' }).click()

      await expectToast(page, 'Task created.')
      await expect(taskRow(page, assignedTitle)).toContainText(user.name)
    })

    await test.step('Users & roles: counts per user, then promote to admin', async () => {
      await sidebar(page, 'Users & roles').click()
      await page.getByPlaceholder('Search name or email…').fill(user.email)
      const row = page.getByRole('row').filter({ hasText: user.email })
      await expect(row).toHaveCount(1)
      const cells = row.getByRole('cell')
      await expect(cells.nth(2)).toHaveText('3') // total
      await expect(cells.nth(3)).toHaveText('2') // to do (AI task + assigned task)
      await expect(cells.nth(4)).toHaveText('1') // in progress
      await snap(page, 'B2-users-with-counts')

      await row.locator('select').selectOption('admin')
      await expectToast(page, `${user.name} is now an admin.`)
    })

    await test.step('Audit log shows the admin actions', async () => {
      await sidebar(page, 'Audit log').click()
      await expect(page.getByRole('heading', { name: 'Audit log' })).toBeVisible()
      const table = page.getByRole('table')
      await expect(table).toContainText('user.role_changed')
      await expect(table).toContainText('Role user → admin')
      await expect(table).toContainText('task.created')
      await expect(table).toContainText('task.updated')
      await expect(table).toContainText('priority: high → low')
      await snap(page, 'B3-audit-log')
    })

    await test.step('Admin signs out', async () => {
      await logout(page)
    })
  })
})
