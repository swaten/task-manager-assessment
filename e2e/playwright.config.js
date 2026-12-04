import { defineConfig, devices } from '@playwright/test'

// Target the Docker stack by default (nginx serves SPA + /api on one origin).
// Local dev alternative:  set E2E_BASE_URL=http://localhost:5173
const baseURL = process.env.E2E_BASE_URL || 'http://localhost:8080'

// PW_SLOWMO=600 -> every browser action waits 600 ms so you can follow along in a headed run
const slowMo = Number(process.env.PW_SLOWMO || 0)

// PW_WINDOW controls the browser window — use it with --headed (npm run test:watch sets both):
//   (unset)    1440x900 page (default)
//   max        maximized window, page fills it (needs a real screen, i.e. a headed run)
//   1280x800   exact window size (any WIDTHxHEIGHT; width is kept >= 1024 because below
//              that the app switches to its mobile layout and the desktop steps don't apply)
const windowMode = (process.env.PW_WINDOW || '').toLowerCase()
const sizeMatch = windowMode.match(/^(\d+)x(\d+)$/)
const args = []
let uiUse = { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }
if (windowMode === 'max') {
  args.push('--start-maximized')
  uiUse = { browserName: 'chromium', viewport: null } // null = page follows the real window size
} else if (sizeMatch) {
  let [, w, h] = sizeMatch.map(Number)
  if (w < 1024) {
    console.warn(`PW_WINDOW width ${w} is below 1024 (mobile layout) - using 1024 instead.`)
    w = 1024
  }
  h = Math.max(h, 600)
  args.push(`--window-size=${w},${h}`, '--window-position=0,0')
  uiUse = { browserName: 'chromium', viewport: null }
}

const launchOptions = {
  ...(slowMo ? { slowMo } : {}),
  ...(args.length ? { args } : {}),
  ...(process.env.PW_CHROME_PATH ? { executablePath: process.env.PW_CHROME_PATH } : {}),
}

export default defineConfig({
  testDir: './tests',
  // The positive workflow is a story (register -> create -> edit -> admin review), so run in order.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: slowMo ? 300_000 : 90_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: process.env.PW_NO_VIDEO ? 'off' : 'retain-on-failure',
    // slow motion and/or an installed Chrome (see above)
    launchOptions,
  },
  projects: [
    {
      name: 'api',
      testMatch: /api-.*\.spec\.js/,
    },
    {
      name: 'ui',
      testMatch: /ui-.*\.spec\.js/,
      use: uiUse,
    },
  ],
})
