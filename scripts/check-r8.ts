import assert from 'node:assert/strict'
import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { join, resolve } from 'node:path'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { request, type Page } from '@playwright/test'
import type { Client } from 'pg'
import { perform, type Plan, type Input } from '../lib/planner'
import { add, clock } from '../lib/time'
import { withPostgres } from './test-postgres'
import { backup, dates, readArchive, restoreTemporary } from './archive'

const { date } = clock()
const start = 540,
  end = 600
const slot = { start, end }
const fields = { ...slot, title: '=1+2,"tes"', fixed: false, icon: 0 }
const item = { ...fields, id: randomUUID(), date, original: slot, history: [] }
const plan: Plan = {
  goals: { [date]: { title: 'Tujuan uji', ids: [item.id] } },
  rules: [{ ...fields, id: 'seri', start: 720, end: 750, from: date, days: [0, 1, 2, 3, 4, 5, 6] }],
  items: [
    { ...item, running: 550, actualStart: 550 },
    { ...item, id: 'seri_' + date, rule: 'seri', removed: true },
    {
      ...item,
      id: 'kemarin',
      date: add(date, -1),
      done: 610,
      actualEnd: 610,
      actualStart: 540,
      activeMinutes: 70,
      end: 615,
      reasons: { 'edit-0': { cause: 'Kendala teknis', note: 'Uji catatan' } },
      history: [{ action: 'Diperpanjang', at: 595, before: slot, after: { start, end: 615 } }],
    },
  ],
}

async function checkRelease(
  cwd: string,
  url: string,
  email: string,
  password: string,
  expected: Plan,
  rollback: boolean,
) {
  const port = String(randomInt(39001, 46000))
  const baseURL = 'http://127.0.0.1:' + port
  const env = {
    ...process.env,
    PORT: port,
    DATABASE_URL: url,
    PUSH_ENABLED: 'false',
    VAPID_PRIVATE: '',
    VAPID_PUBLIC: '',
    SMTP_HOST: '',
  }
  const server = spawn(
    process.execPath,
    [resolve('node_modules/next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', port],
    { cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] },
  )
  const api = await request.newContext({ baseURL, extraHTTPHeaders: { Origin: baseURL } })
  try {
    await new Promise<void>((ok, bad) => {
      const timer = setTimeout(() => bad(Error('Startup timeout')), 20000)
      server.stdout.on('data', (s) => {
        if (/ready/i.test(String(s))) {
          clearTimeout(timer)
          ok()
        }
      })
      server.once('exit', () => {
        clearTimeout(timer)
        bad(Error('Server stopped'))
      })
    })
    if (rollback) {
      execFileSync(
        process.execPath,
        [
          '--import',
          'tsx',
          '-e',
          "require('./lib/reminders.ts').tick().then(()=>require('./db/client.ts').pool.end())",
        ],
        { cwd, env, windowsHide: true, stdio: 'pipe', timeout: 20000 },
      )
      assert.equal((await (await api.get('/api/health')).json()).worker, 'paused')
    }
    assert.equal((await api.get('/api/planner')).status(), 401)
    assert.equal(
      (await api.post('/api/account', { data: { action: 'login', email, password } })).status(),
      200,
    )
    const read = async () => (await api.get('/api/planner')).json()
    const snap = await read()
    assert.deepEqual(snap.data, expected)
    if (!rollback) assert.deepEqual((await (await api.get('/api/export?format=json')).json()).plan, expected)
    const input: Input = {
      kind: 'save',
      date: add(date, expected.items.length),
      key: randomUUID(),
      value: { ...fields, title: rollback ? 'R7' : 'R8', start: 840, end: 880 },
    }
    const result = perform(snap.data, input)
    assert.equal(result.error, undefined)
    const response = await api.post('/api/planner', {
      data: { action: 'write', input, preview: JSON.stringify(result.changes), version: snap.version },
    })
    assert.equal(response.status(), 200)
    const updated = (await read()).data
    assert.deepEqual(updated, JSON.parse(JSON.stringify(result.plan)))
    assert.equal(updated.items.filter((t: { running?: number }) => t.running != null).length, 1)
    return updated
  } finally {
    await api.dispose()
    if (server.exitCode === null) {
      const exit = once(server, 'exit')
      server.kill()
      await exit
    }
  }
}

export async function checkOperations(
  client: Client,
  root: string,
  url: string,
  a: Page,
  b: Page,
  origin: string,
  email: string,
  password: string,
) {
  await client.query('update planners set data=$1,version=version+1 where id=1', [plan])
  await client.query('update devices set subscription=$1', [
    { endpoint: 'https://example.test/device', keys: { auth: 'private-key' } },
  ])
  const path = origin + '/api/export?format='
  const formats = ['json', 'csv&from=' + date + '&to=' + date]
  for (const format of formats) {
    assert.equal(
      (await a.request.get(path + format, { headers: { Origin: 'https://example.test' } })).status(),
      403,
    )
    const r = await a.request.get(path + format)
    assert.equal(r.status(), 200)
    assert.match(r.headers()['cache-control'], /private, no-store/)
    assert.match(r.headers()['content-disposition'], /^attachment; filename="DoIT-/)
    assert.doesNotMatch(
      await r.text(),
      /example.test|private-key|googleSub|passwordHash|resetHash|subscription|vapid/i,
    )
  }
  for (const invalid of [
    'zip',
    'csv',
    'csv&from=2026-02-29&to=2026-03-01',
    'csv&from=2025-01-01&to=2026-12-01',
  ]) {
    assert.equal((await a.request.get(path + invalid)).status(), 400)
  }
  for (const page of [a, b]) {
    const btn = (name: string) => page.getByRole('button', { name, exact: true })
    if (page === b) await page.setViewportSize({ width: 360, height: 740 })
    await btn('Profil Adika').click()
    await btn('Ekspor data').click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Dari tanggal').fill(date)
    await dialog.getByLabel('Sampai tanggal').fill(add(date, -1))
    assert.ok(await btn('Unduh CSV').isDisabled())
    await dialog.getByLabel('Sampai tanggal').fill(date)
    assert.ok(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth))
    await page.screenshot({
      path: '.local/r8-' + (page === a ? 'desktop' : 'phone') + '.png',
      animations: 'disabled',
    })
    const format = page === a ? 'JSON' : 'CSV'
    await btn(format).click()
    const [download] = await Promise.all([page.waitForEvent('download'), btn('Unduh ' + format).click()])
    const text = readFileSync(await download.path(), 'utf8')
    if (page === a) assert.deepEqual(JSON.parse(text).plan, plan)
    else {
      assert.match(text, /"\t=1\+2,""tes"""/)
      assert.equal(text.trim().split('\r\n').length, 2)
    }
    await download.delete()
    await btn('Tutup').click()
  }
  console.log('S3 · private JSON/CSV downloads, 1280/360 px, origin, ranges, formula and secrets OK')
  const folder = join(root, 'backups'),
    key = randomBytes(32)
  const at = (offset: number) => Date.parse(add(date, offset) + 'T00:00:00+07:00')
  backup(url, folder, key, at(-30))
  backup(url, folder, key, at(-29))
  const unrelated = join(folder, 'keep.txt')
  writeFileSync(unrelated, 'keep')
  assert.throws(() => backup('invalid', folder, key))
  assert.equal(dates(folder).length, 2)
  const result = backup(url, folder, key)
  assert.deepEqual(backup(url, folder, key), result)
  assert.deepEqual(dates(folder), [add(date, -29), date])
  assert.ok(existsSync(unrelated))
  assert.throws(() => readArchive(folder, date, randomBytes(32)))
  const archive = join(folder, 'Dika-Tasks-' + date + '.dtb')
  const bytes = readFileSync(archive)
  assert.ok(!bytes.includes('PGDMP') && !bytes.includes(email))
  bytes[bytes.length - 1] ^= 1
  writeFileSync(archive, bytes)
  assert.throws(() => readArchive(folder, date, key))
  bytes[bytes.length - 1] ^= 1
  writeFileSync(archive, bytes)
  const started = Date.now()
  const { dump } = readArchive(folder, date, key)
  await withPostgres(async (copy, dir, _legacy, destination) => {
    restoreTemporary(destination, dir, dump)
    for (const table of ['planners', 'owners', 'devices', 'drizzle.__drizzle_migrations']) {
      const query = 'select * from ' + table + ' order by id'
      assert.ok(
        JSON.stringify((await copy.query(query)).rows) === JSON.stringify((await client.query(query)).rows),
        table,
      )
    }
    console.log(
      'M2 · daily/retention, wrong key, tamper, isolated restore OK · ms',
      Date.now() - started,
      '· delta 0',
    )
    await copy.query(
      'delete from devices; delete from google_flows; update owners set reset_hash=null,reset_expires=null',
    )
    const updated = await checkRelease(process.cwd(), destination, email, password, plan, false)
    console.log('M2 · login, export and write after restore OK')
    if (process.argv.includes('--rollback')) {
      const back = await checkRelease(
        resolve('.local/release-r7'),
        destination,
        email,
        password,
        updated,
        true,
      )
      await checkRelease(process.cwd(), destination, email, password, back, false)
      console.log('R8 → R7 web + paused worker → R8 · timer, history and writes OK')
    }
  })
  await a.getByRole('button', { name: 'Profil Adika' }).click()
  await a.getByRole('button', { name: 'Akun dan perangkat' }).click()
  await a.getByRole('button', { name: 'Cabut', exact: true }).click()
  await a.getByRole('button', { name: 'Ya, cabut' }).click()
  await b.getByRole('heading', { name: 'Masuk ke DoIT' }).waitFor()
  for (const format of formats) assert.equal((await b.request.get(path + format)).status(), 401)
  console.log('S2 · revoked session cannot export either format')
}
