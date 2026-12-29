import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { expect, type Page, type Locator } from '@playwright/test'
import { add, clock, display } from '../lib/time'
import type { Input, Plan } from '../lib/planner'

export async function checkInteraction(a: Page, b: Page, origin: string, write: (i: Input) => Promise<void>) {
  const { date, minute } = clock(),
    tomorrow = add(date, 1)
  const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
  const dialog = (p: Page) => p.getByRole('dialog')
  const done = (p: Page) => dialog(p).waitFor({ state: 'hidden' })
  const read = async () => {
    const { version, data } = await (await a.request.get(origin + '/api/planner')).json()
    return { version, data: data as Plan }
  }
  const snap = async (p: Page, name: string) => {
    await p.screenshot({ path: '.local/r6-' + name + '.png', animations: 'disabled' })
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name)
  }
  const create = async (
    title: string,
    start: number,
    end: number,
    icon: number,
    day = date,
    starred = false,
  ) => {
    const key = randomUUID()
    await write({ key, kind: 'save', date: day, value: { title, start, end, icon, starred, fixed: false } })
    return key
  }
  const start = Math.min(1270, Math.max(0, minute - 15))
  const focus = await create('Susun proposal', start, start + 60, 0, date, true)
  const next = await create('Tinjau anggaran', start + 60, start + 90, 1)
  await create('Jalan sore', start + 120, start + 165, 2)
  await write({
    key: randomUUID(),
    date,
    kind: 'plan',
    planning: { op: 'goal', editing: false, value: { title: 'Kirim proposal', ids: [focus, next] } },
  })
  const id = await create('Proyek', 540, 600, 1, tomorrow)
  await create('Rapat', 690, 750, 3, tomorrow, true)
  await Promise.all([a.reload(), b.reload()])
  await expect(btn(a, 'Timeline')).toHaveAttribute('aria-pressed', 'true')
  await expect(btn(b, 'Agenda')).toHaveAttribute('aria-pressed', 'true')
  for (const page of [a, b]) {
    const layout = page.locator('.schedule-layout')
    await expect(layout.locator('.calendar')).toHaveCount(0)
    await expect(layout.locator(':scope > .day-strip:first-child + .content')).toBeVisible()
    const card = layout.locator('.schedule-card')
    await expect(card.getByRole('group', { name: 'Tampilan jadwal' })).toBeVisible()
    await expect(
      card.getByRole('region', { name: page === a ? 'Timeline harian' : /Agenda hari ini/ }),
    ).toBeVisible()
    await expect(layout.locator('.focus')).toBeVisible()
    await expect(layout.locator('.progress')).toBeVisible()
    await expect(layout.locator('.day-strip')).toBeVisible()
    const bounds = (await layout.boundingBox())!
    const content = (await layout.locator('.content').boundingBox())!
    assert.ok(Math.abs(content.x - bounds.x) < 1)
    assert.ok(Math.abs(content.width - bounds.width) < 1)
  }
  await snap(a, 'desktop')
  await snap(b, 'phone')
  if (minute >= start && minute < start + 60) {
    await expect(a.locator('.up-next')).toContainText('Tinjau anggaran')
    await btn(a, 'Mulai sekarang').click()
    await btn(a, 'Jeda').waitFor()
    const before = await read()
    await btn(a, 'Agenda').click()
    await btn(b, 'Timeline').click()
    await expect(b.locator('.focus')).toContainText('Timer berjalan', { timeout: 11000 })
    assert.deepEqual(await read(), before)
    await btn(a, 'Jeda').click()
    await btn(a, 'Lanjutkan').waitFor()
  } else {
    await btn(a, 'Agenda').click()
    await btn(b, 'Timeline').click()
  }
  await Promise.all([a.reload(), b.reload()])
  await expect(btn(b, 'Timeline')).toHaveAttribute('aria-pressed', 'true')
  await expect(btn(a, 'Agenda')).toHaveAttribute('aria-pressed', 'true')
  await btn(a, 'Timeline').click()
  console.log('U1 · independent defaults, saved switch and shared planner OK')
  const go = async (p: Page) => {
    await p.locator('.date-label').click()
    await dialog(p)
      .getByRole('button', { name: display(tomorrow), exact: true })
      .click()
    await p.locator('.time-name').filter({ hasText: 'Proyek' }).waitFor()
  }
  await Promise.all([go(a), go(b)])
  const block = (p: Page, resize = false) =>
    resize ? btn(p, 'Ubah durasi Proyek') : p.locator('.time-name').filter({ hasText: 'Proyek' })
  async function center(target: Locator) {
    await target.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    const rect = (await target.boundingBox())!
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
  }
  async function move(dy: number, resize = false) {
    const { x, y } = await center(block(a, resize))
    await a.mouse.move(x, y)
    await a.mouse.down()
    await a.mouse.move(x, y + dy, { steps: 8 })
    await expect(a.locator('.time-ghost')).toBeVisible()
    await a.mouse.up()
    await dialog(a).waitFor()
  }
  const original = await read()
  await move(120)
  await expect(dialog(a)).toContainText('10:00 – 11:00')
  await expect(block(b)).toContainText('09:00')
  await btn(a, 'Batalkan').click()
  assert.deepEqual(await read(), original)
  await move(120)
  await btn(a, 'Simpan perubahan').click()
  await done(a)
  await expect(block(b)).toContainText('10:00', { timeout: 11000 })
  await move(30, true)
  await expect(dialog(a)).toContainText('60 → 75')
  await btn(a, 'Simpan perubahan').click()
  await done(a)
  await block(a).click()
  await dialog(a).getByLabel('Selesai', { exact: true }).fill('11:17')
  await btn(a, 'Simpan perubahan').click()
  await done(a)
  await expect(block(b)).toContainText('11:17', { timeout: 11000 })
  const saved = await read()
  const t = saved.data.items.find((x) => x.id === id)!
  assert.equal(t.history.length, 3)
  assert.equal(t.end - t.start, 77)
  assert.deepEqual(t.original, { start: 540, end: 600 })
  await move(60)
  await btn(a, 'Geser otomatis').click()
  await expect(dialog(a).locator('.star-warning')).toContainText('Rapat')
  await btn(a, 'Batalkan').click()
  assert.deepEqual(await read(), saved)
  console.log('U2 · move, resize, 11:17 precision, star conflict, cancel and sync OK')
  const cdp = await b.context().newCDPSession(b)
  async function swipe(hold: boolean, resize = false) {
    const { x, y } = await center(block(b, resize))
    const touch = async (type: 'touchStart' | 'touchMove' | 'touchEnd', dy: number) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x, y: y + dy }],
      })
    await touch('touchStart', 0)
    if (hold) await b.locator('.time-ghost').waitFor()
    await touch('touchMove', -25)
    await touch('touchMove', -60)
    await touch('touchEnd', -60)
  }
  await swipe(false)
  await b.evaluate(async () => {
    const el = document.querySelector('.time-scroll')!
    let same = 0
    for (let i = 0; i < 100 && same < 5; i++) {
      const previous = el.scrollTop
      await new Promise(requestAnimationFrame)
      same = el.scrollTop === previous ? same + 1 : 0
    }
  })
  assert.equal(await dialog(b).count(), 0)
  for (const resize of [false, true]) {
    await swipe(true, resize)
    await expect(dialog(b)).toContainText(resize ? '10:00 – 10:47' : '09:30 – 10:47')
    await btn(b, 'Batalkan').click()
  }
  assert.deepEqual(await read(), saved)
  console.log('U2 · ordinary swipe, touch hold, move and resize OK')
  const gap = a.locator('.free-time').last()
  await gap.click({ position: { x: 50, y: 11 } })
  const title = (p: Page) => p.getByPlaceholder('Apa yang ingin kamu kerjakan?')
  async function checkIconButton(p: Page) {
    const icon = btn(p, 'Kode')
    await icon.click()
    await expect(icon).toHaveAttribute('aria-pressed', 'true')
    assert.deepEqual(
      await icon.evaluate((button) => {
        const outer = button.getBoundingClientRect()
        const inner = button.querySelector('.tile')!.getBoundingClientRect()
        return [
          outer.width,
          outer.height,
          inner.left - outer.left,
          inner.top - outer.top,
          outer.right - inner.right,
          outer.bottom - inner.bottom,
        ]
      }),
      [44, 44, 4, 4, 4, 4],
    )
  }
  await expect(dialog(a).getByLabel('Mulai', { exact: true })).toHaveValue('12:35')
  await expect(dialog(a).getByLabel('Tanggal mulai')).toHaveValue(tomorrow)
  assert.equal(await a.locator('.advanced[open]').count(), 0)
  await title(a).fill('Baca buku')
  await btn(a, '15 m').click()
  await btn(a, 'Ciutkan').click()
  await btn(a, 'Lanjut isi').click()
  await expect(title(a)).toHaveValue('Baca buku')
  await a.locator('.advanced summary').click()
  await checkIconButton(a)
  await a.locator('.advanced summary').click()
  await snap(a, 'panel')
  await btn(a, 'Simpan tugas').click()
  await done(a)
  await expect(a.locator('.time-name').filter({ hasText: 'Baca buku' })).toHaveCount(1)
  await b.reload()
  await go(b)
  await btn(b, 'Tambah tugas').first().click()
  await title(b).fill('Diskusi mingguan')
  await btn(b, 'Ciutkan').click()
  await btn(b, 'Lanjut isi').click()
  await expect(title(b)).toHaveValue('Diskusi mingguan')
  const pickerBounds = await dialog(b)
    .locator('form')
    .evaluate((form) => {
      const fields = Array.from(
        form.querySelectorAll<HTMLInputElement>(
          ":scope > label > input[type='date'], :scope > .pair > label > input[type='time']",
        ),
      )
      const frame = form.getBoundingClientRect()
      return fields.map((field) => {
        const { left, right, height } = field.getBoundingClientRect()
        const style = getComputedStyle(field)
        return {
          left,
          right,
          height,
          inside: left >= frame.left && right <= frame.right + 1,
          appearance: style.appearance,
          centered: style.textAlign === 'center',
        }
      })
    })
  assert.equal(pickerBounds.length, 3)
  assert.ok(
    pickerBounds.every((box) => box.inside && box.centered && box.height === 44 && box.appearance === 'none'),
  )
  assert.ok(pickerBounds[1].right < pickerBounds[2].left)
  await snap(b, 'sheet')
  await b.locator('.advanced summary').click()
  await checkIconButton(b)
  await btn(b, 'Tetap').click()
  await b.getByLabel('Jenis tujuan').selectOption('duration')
  await b.locator('.advanced summary').click()
  await b.setViewportSize({ width: 360, height: 420 })
  await snap(b, 'keyboard')
  await btn(b, 'Simpan tugas').click()
  await done(b)
  const extra = (await read()).data.items.find((t) => t.title === 'Diskusi mingguan')!
  assert.ok(extra.fixed && extra.goal === 'duration' && extra.date === tomorrow)
  console.log('U3 · gap, quick add, advanced choices, collapse and compact viewport OK')
  await b.setViewportSize({ width: 360, height: 780 })
  await b.emulateMedia({ reducedMotion: 'reduce' })
  await btn(b, 'Profil Adika').click()
  await b.getByRole('switch').click()
  await b.keyboard.press('Escape')
  await done(b)
  await expect(btn(b, 'Profil Adika')).toBeFocused()
  await b.reload()
  await expect(b.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(a.locator('html')).toHaveAttribute('data-theme', 'light')
  await btn(b, 'Agenda').click()
  await snap(b, 'dark')
  await b.setViewportSize({ width: 844, height: 390 })
  await snap(b, 'landscape')
  await a.reload()
  await go(a)
  await a.setViewportSize({ width: 640, height: 430 })
  await snap(a, 'reflow')
  await btn(a, 'Tambah tugas').first().click()
  await title(a).fill('   ')
  await btn(a, 'Simpan tugas').click()
  assert.equal(await title(a).evaluate((el) => (el as HTMLInputElement).checkValidity()), false)
  await title(a).fill('Belum tersimpan')
  await a.context().setOffline(true)
  await btn(a, 'Simpan tugas').click()
  await expect(dialog(a)).toContainText('belum tersimpan')
  await a.context().setOffline(false)
  await expect(title(a)).toHaveValue('Belum tersimpan')
  await btn(a, 'Simpan tugas').click()
  await done(a)
  assert.equal((await read()).data.items.filter((t) => t.title === 'Belum tersimpan').length, 1)
  console.log('U4 · dark theme, escape, focus return, reduced motion, reflow and retry OK')
  // Only the read response in this test tab uses a synthetic clock. The server clock stays untouched.
  await b.setViewportSize({ width: 360, height: 800 })
  await create('T'.repeat(120), 795, 840, 4, tomorrow)
  let simulated = date + 'T23:59:00'
  const filter = '**/api/planner?version=*'
  await b.route(filter, async (route) => {
    const response = await route.fetch()
    await route.fulfill({
      response,
      json: { ...(await response.json()), now: Date.parse(simulated + '+07:00') },
    })
  })
  await b.reload()
  await btn(b, 'Tambah tugas').first().click()
  await title(b).fill('Draf sebelum tengah malam')
  const beforeMidnight = await read()
  async function refreshAt(hhmm: string) {
    simulated = tomorrow + 'T' + hhmm + ':00'
    await b.evaluate(() => window.dispatchEvent(new Event('online')))
  }
  await refreshAt('00:00')
  await expect(dialog(b)).toContainText('Tanggal sudah lewat')
  await expect(dialog(b).getByLabel('Tanggal mulai')).toHaveValue(date)
  await expect(title(b)).toHaveValue('Draf sebelum tengah malam')
  await btn(b, 'Batal').click()
  await done(b)
  await expect(b.locator('.date-label')).toContainText(display(tomorrow))
  await refreshAt('10:40')
  await expect(b.locator('.focus')).toContainText('Sisa 37 menit')
  await expect(b.locator('.up-next')).toContainText('Rapat')
  await refreshAt('11:30')
  await expect(b.locator('.focus h2')).toHaveText('Rapat')
  await refreshAt('13:15')
  await expect(b.locator('.focus h2')).toHaveText('T'.repeat(120))
  await snap(b, 'long')
  assert.deepEqual(await read(), beforeMidnight)
  console.log('AC5–6, AC10 · clock refresh, midnight draft, long title, unchanged data OK')
}
