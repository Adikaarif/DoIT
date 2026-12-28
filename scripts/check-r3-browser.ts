import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { randomBytes, randomInt, randomUUID, createHash, X509Certificate } from 'node:crypto'
import { once } from 'node:events'
import { existsSync, readFileSync } from 'node:fs'
import { request } from 'node:http'
import { createServer } from 'node:https'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { chromium, expect } from '@playwright/test'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import * as webpush from 'web-push'
import { clock, add } from '../lib/time'
import { perform, type Input } from '../lib/planner'
import { withPostgres } from './test-postgres'

async function stop(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null) return
  const exit = once(child, 'exit')
  child.kill()
  await exit
}

withPostgres(async (client, root, restored, uri) => {
  assert.equal(restored, false)
  const host = '127.0.0.1'
  const port = randomInt(32000, 39000)
  const tls = randomInt(41000, 46000)
  const origin = 'https://' + host + ':' + tls
  const keyPath = join(root, 'key.pem'),
    certPath = join(root, 'cert.pem')
  const git = 'C:/Program Files/Git/usr'
  const win = existsSync(git + '/bin/openssl.exe')
  execFileSync(
    win ? git + '/bin/openssl.exe' : 'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-days',
      '1',
      '-keyout',
      keyPath,
      '-out',
      certPath,
      '-subj',
      '/CN=127.0.0.1',
      '-addext',
      'subjectAltName=IP:127.0.0.1',
      ...(win ? ['-config', git + '/ssl/openssl.cnf'] : []),
    ],
    { stdio: 'ignore', windowsHide: true },
  )
  const cert = readFileSync(certPath)
  const spki = createHash('sha256')
    .update(new X509Certificate(cert).publicKey.export({ type: 'spki', format: 'der' }))
    .digest('base64')
  const keys = webpush.generateVAPIDKeys()
  Object.assign(process.env, {
    DATABASE_URL: uri,
    PORT: String(port),
    PUBLIC_ORIGIN: origin,
    VAPID_PUBLIC: keys.publicKey,
    VAPID_PRIVATE: keys.privateKey,
    VAPID_CONTACT: 'mailto:test@example.test',
    PUSH_ENABLED: 'true',
    GOOGLE_CLIENT_ID: 'test',
    GOOGLE_CLIENT_SECRET: 'test',
    MAIL_FROM: 'test@example.test',
    SMTP_HOST: '127.0.0.1',
    SMTP_USER: 'test',
    SMTP_PASSWORD: 'test',
  })
  for (const role of ['web', 'worker']) {
    const check = (overrides: Record<string, string>) =>
      spawnSync(process.execPath, ['--import', 'tsx', 'scripts/preflight.ts', role], {
        windowsHide: true,
        env: { ...process.env, ...overrides },
      }).status
    assert.equal(check({}), 0)
    assert.equal(check({ PUBLIC_ORIGIN: 'http://127.0.0.1' }), 1)
    assert.equal(check({ VAPID_PRIVATE: '' }), 1)
    assert.equal(check({ RENDER: 'true' }), 1)
    assert.equal(check({ SMTP_PASSWORD: '' }), role === 'web' ? 1 : 0)
  }
  console.log('Cloud startup checks OK')
  await migrate(drizzle({ client }), { migrationsFolder: 'drizzle' })
  const { resetLink, resetPassword } = await import('../lib/owner')
  const { pool } = await import('../db/client')
  const proxy = createServer({ key: readFileSync(keyPath), cert }, (req, res) => {
    const upstream = request(
      {
        host,
        port,
        path: req.url,
        method: req.method,
        headers: { ...req.headers, 'x-forwarded-proto': 'https' },
      },
      (r) => {
        res.writeHead(r.statusCode!, r.headers)
        r.pipe(res)
      },
    )
    upstream.on('error', () => {
      res.writeHead(502)
      res.end()
    })
    req.pipe(upstream)
  })
  const server = spawn(
    process.execPath,
    ['node_modules/next/dist/bin/next', 'start', '-H', host, '-p', String(port)],
    { windowsHide: true },
  )
  const worker = spawn(process.execPath, ['--import', 'tsx', 'scripts/reminders.ts'], { windowsHide: true })
  try {
    proxy.listen(tls, host)
    await once(proxy, 'listening')
    const email = 'test@example.test',
      password = randomBytes(20).toString('hex')
    const token = (await resetLink(email, true))!.split('#reset=')[1]
    assert.ok(await resetPassword(token, password))
    await expect
      .poll(
        async () =>
          fetch('http://' + host + ':' + port + '/api/health')
            .then((r) => r.json())
            .then((v) => v.worker)
            .catch(() => ''),
        { timeout: 18000 },
      )
      .toBe('ready')
    const browser = await chromium.launch({
      channel: 'chrome',
      headless: true,
      args: ['--disable-background-networking', '--ignore-certificate-errors-spki-list=' + spki],
    })
    try {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
      await context.route('**/*', (r) =>
        new URL(r.request().url()).origin === origin ? r.continue() : r.abort(),
      )
      const page = await context.newPage()
      page.setDefaultTimeout(10000)
      const btn = (name: string) => page.getByRole('button', { name, exact: true })
      await context.grantPermissions([], { origin })
      await page.goto(origin)
      assert.ok(await page.evaluate(() => isSecureContext))
      assert.equal(await page.evaluate(() => Notification.permission), 'denied')
      await page.locator('input[name=email]').fill(email)
      await page.locator('input[name=password]').fill(password)
      await btn('Masuk').click()
      await btn('Pengingat').first().click()
      await expect(
        page.getByRole('dialog').getByRole('button', { name: 'Detail', exact: true }),
      ).toHaveAttribute('aria-pressed', 'true')
      await expect(page.locator('.push-preview')).toContainText('Belajar Laravel')
      await page.getByText('Izin ditolak.', { exact: false }).waitFor()
      await expect(btn('Aktifkan pengingat')).toBeDisabled()
      await btn('Privat').click()
      await expect(page.locator('.push-preview')).not.toContainText('Belajar Laravel')
      await page.getByText('Mode pengingat disimpan', { exact: false }).waitFor()
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      await page.reload()
      await btn('Pengingat').first().click()
      await expect(btn('Privat')).toHaveAttribute('aria-pressed', 'true')
      await btn('Tutup').click()
      console.log('HTTPS · 390px, denied permission, detail preview and saved private mode OK')
      const path = origin + '/api/planner'
      const post = (data: object) =>
        page.request.post(path, { headers: { origin }, data, ignoreHTTPSErrors: true })
      const read = async () => (await page.request.get(path, { ignoreHTTPSErrors: true })).json()
      const data = await read()
      await btn('Profil Adika').click()
      await expect(btn('Jurnal 7 hari')).toHaveCount(0)
      await btn('Tutup').click()
      const practiceDate = clock().date
      const journalWrite = await post({
        action: 'write',
        version: data.version,
        preview: '[]',
        input: {
          kind: 'plan',
          date: practiceDate,
          key: randomUUID(),
          planning: {
            op: 'journal',
            from: practiceDate,
            value: { start: 'Uji', ending: '', friction: '', action: '' },
          },
        },
      })
      assert.equal(journalWrite.status(), 403)
      assert.equal((await read()).version, data.version)
      console.log('R9 · local rehearsal hidden and rejected on simulated public origin')
      assert.equal(data.subscribed, false)
      assert.equal(data.pushMode, 'private')
      assert.equal((await post({ action: 'test' })).status(), 400)
      const subscription = {
        endpoint: 'https://fcm.googleapis.com/test-local',
        keys: { auth: 'a'.repeat(20), p256dh: 'b'.repeat(87) },
      }
      assert.equal(
        (
          await post({
            action: 'subscribe',
            subscription: { ...subscription, endpoint: origin },
            mode: 'private',
          })
        ).status(),
        400,
      )
      // No real push provider. There are only disabled sample tasks until unsubscribe.
      assert.equal((await post({ action: 'subscribe', subscription, mode: 'private' })).status(), 200)
      assert.equal((await read()).subscribed, true)
      assert.equal((await post({ action: 'unsubscribe' })).status(), 200)
      assert.equal((await read()).subscribed, false)
      const date = add(clock().date, 1)
      const id = randomUUID()
      const input: Input = {
        kind: 'save',
        key: id,
        date,
        value: { title: 'Uji HTTPS lokal', start: 540, end: 600, icon: 0, fixed: false },
      }
      const proposal = perform(data.data, input)
      assert.equal(
        (
          await post({
            action: 'write',
            input,
            preview: JSON.stringify(proposal.changes),
            version: data.version,
          })
        ).status(),
        200,
      )
      assert.equal((await client.query('select * from reminder_schedule where task_id=$1', [id])).rowCount, 2)
      await page.goto('about:blank')
      await page.goto(origin + '/#reminder=' + date + '&task=' + id)
      const detail = page.getByRole('dialog', { name: 'Detail tugas' })
      await expect(detail.getByRole('heading', { name: 'Uji HTTPS lokal', exact: true })).toBeVisible()
      await btn('Tutup').click()
      await context.grantPermissions(['notifications'], { origin })
      await page.evaluate(async () => {
        await navigator.serviceWorker.register('/sw.js')
        await navigator.serviceWorker.ready
      })
      const sw = context.serviceWorkers()[0]
      assert.ok(sw)
      const beat = async () =>
        +(await client.query('select checked_at from reminder_worker')).rows[0].checked_at
      await page.close()
      const last = await beat()
      await stop(server)
      // Inject a synthetic event into the installed worker, intercept display before it reaches the OS.
      // Use plain JS here so tsx cannot inject Node-only helpers into the service worker.
      const observed = await sw.evaluate(`(async () => {
        let shown, pending
        self.registration.showNotification = async (title, options) => { shown = title + ' ' + options.body }
        const event = new PushEvent('push', {data: JSON.stringify({
          title: 'DoIT', body: 'Saatnya mulai · 09:00–10:00', tag: 'local'
        })})
        event.waitUntil = p => { pending = p }
        self.dispatchEvent(event)
        await pending
        return shown
      })()`)
      assert.equal(observed, 'DoIT Saatnya mulai · 09:00–10:00')
      await wait(5500)
      assert.ok((await beat()) > last)
      console.log(
        'Subscription API, transactional queue, reminder link, simulated SW push with page closed and independent worker OK',
      )
    } finally {
      await browser.close()
    }
  } finally {
    proxy.close()
    proxy.closeAllConnections()
    await Promise.all([stop(server), stop(worker), pool.end()])
  }
}).catch((e) => {
  console.error(
    e.message.slice(0, 450),
    e.stack?.split('\n').find((s: string) => s.includes('check-r3-browser.ts:')),
  )
  process.exitCode = 1
})
