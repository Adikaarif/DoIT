import { perform, type Input, agenda } from '../lib/planner'
import { clock } from '../lib/time'
import { chromium, type Page } from '@playwright/test'
import { spawn } from 'node:child_process'
import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { withPostgres } from './test-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { drizzle } from 'drizzle-orm/node-postgres'
import assert from 'node:assert/strict'
import { checkWorkUI } from './check-r4'
import { checkDayUI } from './check-r5'
import { checkInteraction } from './check-r6'
import { checkReports } from './check-r7'

withPostgres(async (client, _root, restored, uri) => {
  assert.equal(restored, false, 'Gunakan hanya data sintetis')
  const webPort = randomInt(31000, 39000)
  const origin = 'http://127.0.0.1:' + webPort
  Object.assign(process.env, {
    DATABASE_URL: uri,
    PUBLIC_ORIGIN: '',
    PORT: String(webPort),
    SMTP_HOST: '',
    PUSH_ENABLED: 'false',
    GOOGLE_CLIENT_ID: '',
    GOOGLE_CLIENT_SECRET: '',
  })
  await migrate(drizzle({ client }), { migrationsFolder: 'drizzle' })
  const { resetLink } = await import('../lib/owner')
  const { pool } = await import('../db/client')
  const server = spawn(
    process.execPath,
    ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(webPort)],
    {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: process.env,
    },
  )
  server.stderr.on('data', (d) => console.log(d.toString().slice(0, 110)))
  try {
    await new Promise<void>((ok, bad) => {
      const timer = setTimeout(() => bad(Error('startup timeout')), 18000)
      server.stdout.on('data', (d) => {
        if (/ready/i.test(d.toString())) {
          clearTimeout(timer)
          ok()
        }
      })
      server.once('exit', () => {
        clearTimeout(timer)
        bad(Error('server stopped'))
      })
    })
    const browser = await chromium.launch({ channel: 'chrome', headless: true })
    try {
      const pages: Page[] = []
      const email = 'owner@example.test'
      const password = randomBytes(24).toString('hex')
      const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
      for (const width of [1280, 390]) {
        const p = await browser.newPage({
          viewport: { width, height: 860 },
          hasTouch: width === 390 && process.argv.includes('--r6'),
        })
        pages.push(p)
        p.setDefaultTimeout(10000)
        p.on('pageerror', (e) => console.log(e.message.slice(0, 120)))
        await p.goto(origin)
        if (width === 1280) {
          await p.getByText('Siapkan akun pribadi').waitFor()
          const link = await resetLink(email, true)
          await p.goto(link!)
          await p.locator('input[name=password]').fill(password)
          await p.locator('input[name=repeat]').fill(password)
          await btn(p, 'Simpan kata sandi').click()
          await p.getByText('Kata sandi tersimpan.', { exact: false }).waitFor()
          assert.equal(p.url(), origin + '/')
        }
        await p.getByRole('heading', { name: 'Masuk ke DoIT' }).waitFor()
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        await p.locator('input[name=email]').fill(email)
        await p.locator('input[name=password]').fill(password)
        await btn(p, 'Masuk').click()
        await btn(p, 'Profil Adika').waitFor()
        console.log('UI ok', width)
      }
      const [a, b] = pages
      const path = origin + '/api/planner'
      const read = async (p: Page) => (await p.request.get(path)).json()
      const date = clock().date
      async function write(input: Input) {
        const snap = await read(a)
        const out = perform(snap.data, input)
        assert.equal(out.error, undefined)
        const resp = await a.request.post(path, {
          headers: { Origin: origin },
          data: { action: 'write', version: snap.version, input, preview: JSON.stringify(out.changes) },
        })
        assert.equal(resp.status(), 200)
      }
      await write({ date, kind: 'clear', key: randomUUID() })
      if (process.argv.includes('--r9')) {
        const { checkJournal } = await import('./check-r9')
        await checkJournal(client, a, b, origin, write)
        return
      }
      if (process.argv.includes('--r8')) {
        const { checkOperations } = await import('./check-r8')
        await checkOperations(client, _root, uri, a, b, origin, email, password)
        return
      }
      if (process.argv.includes('--r7')) {
        await checkReports(client, a, b, origin, write)
        return
      }
      if (process.argv.includes('--r6')) {
        await checkInteraction(a, b, origin, write)
        return
      }
      await btn(a, 'Agenda').click()
      if (process.argv.includes('--r5')) {
        await checkDayUI(client, a, b, origin, write)
        return
      }
      const id = randomUUID()
      const value = { title: 'R2 Test', icon: 1, start: 540, end: 600, fixed: false }
      await write({ date, kind: 'save', key: id, value })
      await btn(b, 'Selesaikan R2 Test').waitFor()
      await write({ date, kind: 'save', key: randomUUID(), id, value: { ...value, title: 'R2 Edit' } })
      await btn(b, 'Selesaikan R2 Edit').waitFor()
      await btn(a, 'Selesaikan R2 Edit').waitFor()
      await btn(a, 'Tambah tugas').first().click()
      const draft = a.getByPlaceholder('Apa yang ingin kamu kerjakan?')
      await draft.fill('R2 Draft')
      await a.context().setOffline(true)
      await btn(b, 'Selesaikan R2 Edit').click()
      await b.getByLabel('Cara mencatat waktu').selectOption('unknown')
      await btn(b, 'Konfirmasi selesai').click()
      await btn(b, 'Batalkan selesai R2 Edit').waitFor()
      await a.context().setOffline(false)
      await btn(a, 'Tinjau ulang').click()
      assert.equal(await draft.inputValue(), 'R2 Draft')
      await btn(a, 'Tutup').click()
      await btn(a, 'Batalkan selesai R2 Edit').waitFor()
      await write({ date, kind: 'delete', key: randomUUID(), id })
      await btn(b, 'Batalkan selesai R2 Edit').waitFor({ state: 'detached' })
      assert.equal(agenda((await read(b)).data, date).length, 0)
      console.log('AC12–13 · two sessions CRUD + offline draft OK')
      if (process.argv.includes('--r4')) await checkWorkUI(client, a, b, origin, write)
      await btn(a, 'Profil Adika').click()
      await btn(a, 'Akun dan perangkat').click()
      await btn(a, 'Cabut').waitFor()
      await btn(a, 'Cabut').click()
      await btn(a, 'Ya, cabut').click()
      await b.getByRole('heading', { name: 'Masuk ke DoIT' }).waitFor()
      assert.equal((await b.request.get(path)).status(), 401)
      assert.equal((await a.request.get(path)).status(), 200)
      await btn(a, 'Tutup').click()
      await btn(a, 'Profil Adika').click()
      await btn(a, 'Keluar').click()
      await a.getByRole('heading', { name: 'Masuk ke DoIT' }).waitFor()
      await btn(a, 'Lupa kata sandi?').click()
      await a.getByText('npm.cmd run owner:recover').waitFor()
      console.log('Login, reset, two sessions, sync, revoke, logout, recovery fallback OK')
    } finally {
      await browser.close()
    }
  } finally {
    await pool.end()
    if (server.exitCode === null) {
      const exit = once(server, 'exit')
      server.kill()
      await exit
    }
  }
}).catch((e) => {
  console.log(e.message.slice(0, 850))
  process.exitCode = 1
})
