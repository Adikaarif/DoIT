import { execFileSync } from 'node:child_process'
import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, linkSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { add, clock } from '../lib/time'

// Dedicated child process for a small single-owner database.
const options = {
  windowsHide: true,
  maxBuffer: 128 * 1024 * 1024,
  timeout: 120000,
  stdio: ['pipe', 'pipe', 'pipe'] as ['pipe', 'pipe', 'pipe'],
}
function database(url: string) {
  const u = new URL(url)
  if (
    !['127.0.0.1', 'localhost'].includes(u.hostname) ||
    !['postgresql:', 'postgres:'].includes(u.protocol) ||
    u.search ||
    !u.pathname.slice(1)
  )
    throw Error('Hanya PostgreSQL lokal')
  return {
    ...options,
    env: {
      NODE_ENV: process.env.NODE_ENV,
      PATH: process.env.PATH,
      SystemRoot: process.env.SystemRoot,
      TEMP: process.env.TEMP,
      TMP: process.env.TMP,
      PGHOST: u.hostname,
      PGPORT: u.port || '5432',
      PGUSER: decodeURIComponent(u.username),
      PGPASSWORD: decodeURIComponent(u.password),
      PGDATABASE: decodeURIComponent(u.pathname.slice(1)),
    },
  }
}

const file = (date: string) => 'Dika-Tasks-' + date + '.dtb'
// This format identifier also authenticates archives created before the rename to DoIT.
const archiveContext = (date: string) => Buffer.from('Dika Tasks v1 ' + date)
export function dates(folder: string) {
  return readdirSync(folder, { withFileTypes: true })
    .filter((f) => f.isFile() && /^Dika-Tasks-\d{4}-\d\d-\d\d\.dtb$/.test(f.name))
    .map((f) => f.name.slice(11, 21))
    .sort()
}

export function readArchive(folder: string, date: string, key: Buffer) {
  if (!dates(folder).includes(date)) throw Error('Arsip tidak ditemukan')
  const encrypted = readFileSync(join(folder, file(date)))
  // Format 1: IV (12), tag (16), encrypted metadata line and custom pg_dump.
  const cipher = createDecipheriv('aes-256-gcm', key, encrypted.subarray(0, 12))
  cipher.setAAD(archiveContext(date))
  cipher.setAuthTag(encrypted.subarray(12, 28))
  const plain = Buffer.concat([cipher.update(encrypted.subarray(28)), cipher.final()])
  const split = plain.indexOf(10)
  const info = JSON.parse(plain.subarray(0, split).toString()) as { created: string; version: string }
  if (clock(Date.parse(info.created)).date !== date) throw Error('Tanggal arsip tidak sesuai')
  const dump = plain.subarray(split + 1)
  execFileSync('pg_restore', ['-Fc', '--list'], { ...options, input: dump })
  return { dump, info, bytes: encrypted.length }
}

export function backup(url: string, folder: string, key: Buffer, now = Date.now()) {
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  const date = clock(now).date
  const last = dates(folder).at(-1)
  if (last && last > date) throw Error('Periksa jam sistem')
  if (last !== date) {
    const info = {
      created: new Date(now).toISOString(),
      version: execFileSync('pg_dump', ['--version'], options).toString().trim(),
    }
    const dump = execFileSync('pg_dump', ['--no-password', '--format=custom'], database(url))
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', key, iv)
    cipher.setAAD(archiveContext(date))
    const body = Buffer.concat([
      cipher.update(JSON.stringify(info) + '\n'),
      cipher.update(dump),
      cipher.final(),
    ])
    const tmp = join(folder, randomUUID() + '.tmp')
    try {
      writeFileSync(tmp, Buffer.concat([iv, cipher.getAuthTag(), body]), { mode: 0o600, flag: 'wx' })
      linkSync(tmp, join(folder, file(date)))
    } finally {
      rmSync(tmp, { force: true })
    }
  }
  const { info, bytes } = readArchive(folder, date, key)
  for (const old of dates(folder)) {
    if (old >= add(date, -29)) continue
    // Only expire authenticated files from this installation after today's verification.
    readArchive(folder, old, key)
    rmSync(join(folder, file(old)))
  }
  return { ...info, bytes }
}

export function restoreTemporary(url: string, root: string, dump: Buffer) {
  const u = new URL(url)
  if (
    u.hostname !== '127.0.0.1' ||
    u.username !== 'dika_test' ||
    u.pathname !== '/postgres' ||
    !resolve(root).startsWith(resolve(tmpdir(), 'dika-test-')) ||
    Number(u.port) < 49152
  )
    throw Error('Tujuan bukan klaster latihan')
  // pg_restore 14 on Windows seeks even on stdin. Use only the disposable cluster directory.
  const path = join(root, randomUUID() + '.dump')
  try {
    writeFileSync(path, dump, { flag: 'wx', mode: 0o600 })
    execFileSync(
      'pg_restore',
      [
        '-Fc',
        '--no-password',
        '-d',
        'postgres',
        '--no-owner',
        '--no-privileges',
        '--single-transaction',
        '--exit-on-error',
        path,
      ],
      database(url),
    )
  } finally {
    rmSync(path, { force: true })
  }
}
