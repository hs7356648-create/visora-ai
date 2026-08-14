// Platform dispatcher for the YOLO dev workflow.
//
// Routes to the correct orchestrator depending on where npm is running:
//   - Windows PowerShell  -> dev-<action>.ps1
//   - WSL / Linux         -> dev-<action>.sh
//
// Both converge on the same WSL bash orchestrator (backend/frontend run in WSL,
// cloudflared runs on Windows via WSL interop), so behaviour is identical either way.
//
// Usage:
//   node scripts/dev.js all
//   node scripts/dev.js stop
//   node scripts/dev.js status
const { spawnSync } = require('child_process')
const path = require('path')

const action = process.argv[2] || 'all'
if (!['all', 'stop', 'status'].includes(action)) {
  process.stderr.write(`Unknown action "${action}". Use all | stop | status\n`)
  process.exit(2)
}

const scriptsDir = __dirname
const isWindows = process.platform === 'win32'

let result
if (isWindows) {
  const ps = path.join(scriptsDir, `dev-${action}.ps1`)
  result = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ps], {
    stdio: 'inherit',
  })
} else {
  const sh = path.join(scriptsDir, `dev-${action}.sh`)
  result = spawnSync('bash', [sh], { stdio: 'inherit' })
}

process.exit(result && result.status !== null ? result.status : 1)
