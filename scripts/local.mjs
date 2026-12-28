import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const web = spawn(
  process.execPath,
  [require.resolve('next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', '3000'],
  { stdio: 'inherit', windowsHide: true },
)
web.once('exit', code => process.exit(code ?? 1))
process.on('exit', () => web.kill())
process.on('SIGINT', () => process.exit(0))
process.on('SIGTERM', () => process.exit(0))
await import('./reminders.ts')
