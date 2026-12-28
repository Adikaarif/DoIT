import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { Client } from 'pg'
import { backup, dates, readArchive, restoreTemporary } from './archive'
import { withPostgres } from './test-postgres'

function localKey(first: boolean) {
  const path = join('.local', 'archive-key.dpapi')
  function protect(data: Buffer, op: 'Protect' | 'Unprotect') {
    const script =
      'Add-Type -AssemblyName System.Security; $ErrorActionPreference="Stop"; $data=[Convert]::FromBase64String([Console]::In.ReadToEnd()); $out=[Security.Cryptography.ProtectedData]::' +
      op +
      '($data,$null,"CurrentUser"); [Console]::OpenStandardOutput().Write($out,0,$out.Length)'
    return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      input: data.toString('base64'),
      windowsHide: true,
      stdio: 'pipe',
      timeout: 15000,
    })
  }
  if (first && !existsSync(path)) {
    mkdirSync('.local', { recursive: true })
    writeFileSync(path, protect(randomBytes(32), 'Protect'), { flag: 'wx', mode: 0o600 })
  }
  return protect(readFileSync(path), 'Unprotect')
}

async function inventory(client: Client) {
  const planner = (await client.query('select id,version,latest,data::text from planners order by id')).rows
  const migrations = (await client.query('select * from drizzle.__drizzle_migrations order by id')).rows
  const tasks = (await client.query('select count(*)::int as total from task_records')).rows[0].total
  const owners = (await client.query('select * from owners order by id')).rows
  return { planner, migrations, tasks, owners }
}

async function main() {
  const url = process.env.DATABASE_URL!
  if (
    !process.env.LOCALAPPDATA ||
    process.env.PUBLIC_ORIGIN ||
    process.env.RENDER ||
    new URL(url).pathname !== '/dika_tasks' ||
    !['127.0.0.1', 'localhost'].includes(new URL(url).hostname)
  )
    throw Error()
  const folder = join(process.env.LOCALAPPDATA, 'Dika Tasks', 'backups')
  mkdirSync(folder, { recursive: true })
  const last = dates(folder).at(-1)
  const mode = process.argv[2]
  const key = localKey(!last && mode === 'daily')
  if (mode === 'daily') {
    const result = backup(url, folder, key)
    console.log('DoIT · cadangan harian terverifikasi', result)
    return
  }
  if (!last || (mode !== 'status' && mode !== 'rehearse')) throw Error()
  const start = Date.now()
  const { dump, info, bytes } = readArchive(folder, process.argv[3] || last, key)
  const minutes = Math.floor((start - Date.parse(info.created)) / 60000)
  console.log('DoIT · integritas arsip terverifikasi', { ...info, bytes, minutes })
  if (minutes > 1440 || minutes < 0) console.warn('Periksa umur cadangan dan jam sistem.')
  if (mode === 'status') {
    if (minutes > 1440 || minutes < 0) process.exitCode = 1
    return
  }
  await withPostgres(async (client, dir, _legacy, destination) => {
    restoreTemporary(destination, dir, dump)
    const restored = await inventory(client)
    const live = new Client({ connectionString: url })
    await live.connect()
    try {
      const source = await inventory(live)
      const different = Object.keys(source).filter(
        (k) => !isDeepStrictEqual(source[k as keyof typeof source], restored[k as keyof typeof source]),
      )
      console.log('Pemulihan terisolasi', {
        milliseconds: Date.now() - start,
        tasks: restored.tasks,
        migrations: restored.migrations.length,
        different,
      })
      if (different.length) process.exitCode = 1
    } finally {
      await live.end()
    }
  })
}

main().catch(() => {
  console.error(
    'DoIT · operasi cadangan gagal. Periksa PostgreSQL, alat pg_dump/pg_restore, penyimpanan, integritas dan kunci Windows. Pertahankan arsip terakhir.',
  )
  process.exitCode = 1
})
