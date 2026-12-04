// Watch the UI tests run in a visible, slowed-down Chrome window.
//
//   npm run test:watch                 all UI tests (positive journeys + negative checks)
//   npm run test:watch:positive        only the positive user/admin journeys
//   npm run test:watch:negative        only the negative UI checks
//
// Extra options go after "--" (any order):
//   npm run test:watch -- 1500             1.5 s between actions (default 700 ms)
//   npm run test:watch -- max              maximized window
//   npm run test:watch -- 1280x800         exact window size
//   npm run test:watch:negative -- 1000 max
//
// API tests have no browser window, so they are not part of watch mode (run: npm run test:api).
import { spawn } from 'node:child_process'

let delay = process.env.PW_SLOWMO || '700'
let windowMode = process.env.PW_WINDOW || ''
let only = ''

for (const arg of process.argv.slice(2)) {
  const a = arg.replace(/^--/, '').toLowerCase()
  if (/^\d+$/.test(a)) delay = a
  else if (a === 'max' || /^\d+x\d+$/.test(a)) windowMode = a
  else if (a === 'positive' || a === 'negative') only = a
  else console.warn(`Ignoring unknown option "${arg}"`)
}

const files = only ? [`tests/ui-${only}`] : [] // empty = whole ui project
const label = only ? `${only} UI tests` : 'all UI tests (positive + negative)'
console.log(
  `Running ${label} in a visible Chrome window — ${delay} ms per action, window: ${windowMode || '1440x900 page'}.\n` +
    'Each test opens its own window and closes it when done.\n',
)

const child = spawn('npx', ['playwright', 'test', '--project=ui', '--headed', '--reporter=list', ...files], {
  stdio: 'inherit',
  shell: true, // needed for npx on Windows
  env: { ...process.env, PW_SLOWMO: String(delay), ...(windowMode ? { PW_WINDOW: windowMode } : {}) },
})
child.on('exit', (code) => process.exit(code ?? 1))
