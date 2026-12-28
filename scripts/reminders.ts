import { pool } from '../db/client'
import { tick } from '../lib/reminders'
import { pushEnabled } from '../lib/push'
import { execFile } from 'node:child_process'
import { clock } from '../lib/time'

let stopping = false
let checked = '',
  retryAt = 0
function dailyBackup() {
  const date = clock().date
  if (
    process.env.PUBLIC_ORIGIN ||
    process.env.RENDER ||
    process.platform !== 'win32' ||
    ((!checked || checked === date) && Date.now() < retryAt)
  )
    return
  checked = ''
  retryAt = Infinity
  execFile(
    process.execPath,
    ['--import', 'tsx', 'scripts/backup.ts', 'daily'],
    { windowsHide: true, timeout: 300000 },
    (err, out) => {
      if (err) {
        console.warn(
          'Cadangan harian gagal. Periksa npm.cmd run backup:status. Percobaan berikutnya dalam 15 menit.',
        )
        retryAt = Date.now() + 900000
      } else {
        console.log(out.trim())
        checked = date
        retryAt = Date.now() + 3600000
      }
    },
  )
}
for (const signal of ['SIGTERM', 'SIGINT'] as const)
  process.once(signal, () => {
    stopping = true
  })

async function loop() {
  while (!stopping) {
    dailyBackup()
    try {
      await tick()
    } catch {
      console.warn('Pemeriksaan pengingat gagal. Periksa koneksi dan migrasi database.')
    }
    if (!stopping) await new Promise((resolve) => setTimeout(resolve, 5000))
  }
  await pool.end()
}
console.log('DoIT · penjadwal ' + (pushEnabled() ? 'aktif' : 'dijeda'))
void loop()
