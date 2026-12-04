import { expect, request, test } from '@playwright/test'

export const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:8080'

// Seeded accounts (override if you changed SEED_* in .env)
export const ADMIN = {
  email: process.env.E2E_ADMIN_EMAIL || 'admin@example.com',
  password: process.env.E2E_ADMIN_PASSWORD || 'Admin@12345',
}

/** Unique suffix so the suite can run repeatedly against the same database. */
export const runId = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`

/** YYYY-MM-DD for a Date, in local time or UTC. */
export function ymd(date, utc = false) {
  const y = utc ? date.getUTCFullYear() : date.getFullYear()
  const m = (utc ? date.getUTCMonth() : date.getMonth()) + 1
  const d = utc ? date.getUTCDate() : date.getDate()
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/**
 * "Tomorrow" as the server may see it. The API runs in UTC while the browser may be in IST,
 * so between 00:00 and 05:30 IST the two disagree by a day — accept either.
 */
export function tomorrowCandidates() {
  const t = new Date(Date.now() + 86_400_000)
  return [...new Set([ymd(t), ymd(t, true)])]
}

export function futureDate(days) {
  return ymd(new Date(Date.now() + days * 86_400_000))
}

/** Attach a screenshot to the HTML report under a readable name. */
export async function snap(page, name) {
  await test.info().attach(name, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
}

export async function expectToast(page, text) {
  await expect(page.getByRole('status').filter({ hasText: text }).first()).toBeVisible()
}

export async function login(page, { email, password }) {
  await page.goto('/login')
  await page.locator('#email').fill(email)
  await page.locator('#password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: /^Hello,/ })).toBeVisible()
}

export async function logout(page) {
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await expectToast(page, 'You have been signed out.')
}

/** Row of the desktop tasks table that contains the given title. */
export function taskRow(page, title) {
  return page.getByRole('row').filter({ has: page.getByRole('link', { name: title, exact: true }) })
}

/** Number shown on a dashboard stat card (cards link to the filtered task list). */
export function statValue(page, href) {
  return page.locator(`a.card[href="${href}"] p`).first()
}

/** Link in the left sidebar (the same labels also appear as page buttons). */
export function sidebar(page, name) {
  return page.getByRole('navigation').getByRole('link', { name, exact: true })
}

/** Stand-alone API client for /api (used to prepare data and for API tests). */
export async function newApi() {
  return request.newContext({ baseURL: `${BASE_URL}/api/`, extraHTTPHeaders: { Accept: 'application/json' } })
}

export const bearer = (token) => ({ Authorization: `Bearer ${token}` })

/** Register a fresh user through the API. Returns { user, password, tokens }. */
export async function registerUser(api, prefix = 'e2e') {
  const id = runId()
  const password = 'Passw0rd123'
  const data = { name: `${prefix} ${id}`, email: `${prefix}.${id}@example.com`, password, password_confirmation: password }
  const res = await api.post('auth/register', { data })
  if (res.status() !== 201) throw new Error(`register failed: ${res.status()} ${await res.text()}`)
  const tokens = await res.json()
  return { user: tokens.user, email: data.email, password, tokens }
}
