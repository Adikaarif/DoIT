import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomBytes, randomInt } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { Client } from 'pg'

// A disposable cluster keeps both the migration failure and any restored devices offline.
export async function withPostgres(
  check: (client: Client, root: string, restored: boolean, url: string) => Promise<void>,
) {
  const restore = process.argv[2] === '--archive'
  if (restore && process.stdin.isTTY) throw new Error('Berikan arsip 0.7 tepercaya melalui stdin.')
  const root = mkdtempSync(join(tmpdir(), 'dika-test-'))
  const data = join(root, 'pg')
  const password = randomBytes(24).toString('hex')
  const host = '127.0.0.1'
  const port = randomInt(49152, 65000)
  const user = 'dika_test'
  const database = 'postgres'
  const client = new Client({ host, port, user, password, database })
  const ctl = (...args: string[]) =>
    execFileSync('pg_ctl', ['-D', data, '-w', ...args], { windowsHide: true, stdio: 'ignore' })
  let running = false
  try {
    const pw = join(root, 'pw')
    writeFileSync(pw, password, { mode: 0o600 })
    execFileSync(
      'initdb',
      [
        '-D',
        data,
        '-U',
        user,
        '-A',
        'scram-sha-256',
        '--pwfile',
        pw,
        '--no-locale',
        '-E',
        'UTF8',
        '--no-sync',
      ],
      { windowsHide: true },
    )
    rmSync(pw)
    ctl('-l', join(root, 'postgres.log'), '-o', '-h ' + host + ' -p ' + port, 'start')
    running = true
    await client.connect()
    assert.equal(resolve((await client.query('show data_directory')).rows[0].data_directory), resolve(data))
    if (restore) {
      const archive = join(root, 'legacy.dump')
      writeFileSync(archive, readFileSync(0), { mode: 0o600 })
      execFileSync(
        'pg_restore',
        [
          '-h',
          host,
          '-p',
          String(port),
          '-U',
          user,
          '-d',
          database,
          '--no-owner',
          '--no-privileges',
          '--single-transaction',
          '--exit-on-error',
          archive,
        ],
        { windowsHide: true, env: { ...process.env, PGPASSWORD: password } },
      )
      rmSync(archive)
    }
    await check(
      client,
      root,
      restore,
      'postgresql://' + user + ':' + password + '@' + host + ':' + port + '/' + database,
    )
  } finally {
    await client.end()
    if (running) ctl('-m', 'fast', 'stop')
    assert.ok(resolve(root).startsWith(resolve(tmpdir(), 'dika-test-')))
    rmSync(root, { recursive: true, force: true, maxRetries: 3 })
  }
}
