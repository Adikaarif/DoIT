import { expect, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import type { Client } from 'pg'
import { add, clock } from '../lib/time'
import { type Task, type Plan, type Input } from '../lib/planner'

export async function checkReports(
  client: Client,
  a: Page,
  b: Page,
  origin: string,
  write: (i: Input) => Promise<void>,
) {
  const { date } = clock(),
    tomorrow = add(date, 1)
  const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
  const closed = async (p: Page) => p.getByRole('dialog').waitFor({ state: 'hidden' })
  const read = async () => {
    const { data, version } = await (await a.request.get(origin + '/api/planner')).json()
    return { data: data as Plan, version }
  }
  const queue = async () => (await client.query('select key,target from reminder_schedule order by key')).rows
  const shot = async (p: Page, name: string) => {
    await p.screenshot({ path: '.local/r7-' + name + '.png', animations: 'disabled' })
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name)
  }
  const title = 'Laporan mingguan'
  const items: Task[] = [70, 75, 80, 65, 85].map((activeMinutes, i) => ({
    id: randomUUID(),
    date: add(date, i - 5),
    title,
    icon: 0,
    fixed: false,
    start: 540,
    end: 600,
    original: { start: 540, end: 600 },
    done: 650,
    actualEnd: 610 + i,
    activeMinutes,
    manualMinutes: activeMinutes,
    history:
      i === 4
        ? [
            {
              at: 500,
              before: { start: 510, end: 570 },
              after: { start: 540, end: 600 },
              action: 'Dijadwalkan ulang',
            },
          ]
        : [],
  }))
  const yesterday = items[4]
  const reports = items.slice()
  for (let i = 2; i < 16; i++) {
    for (let j = 0; j < 3; j++) {
      const start = 700 + j * 60
      const dateOfTask = add(date, -i)
      const onTime = j < i % 4
      const actualEnd = start + (onTime ? 25 : 40)
      items.push({
        date: dateOfTask,
        id: randomUUID(),
        title: ['Baca buku', 'Olahraga', 'Belajar'][j],
        icon: j + 1,
        fixed: false,
        start,
        end: start + 45,
        original: { start, end: start + 30 },
        history: [
          {
            action: 'Diperpanjang',
            at: start + 30,
            date: dateOfTask,
            before: { start, end: start + 30 },
            after: { start, end: start + 45 },
          },
        ],
        done: actualEnd,
        actualEnd,
      })
    }
  }
  yesterday.original = { start: 510, end: 570 }
  const plan: Plan = {
    items,
    rules: [],
    goals: Object.fromEntries(reports.map((t) => [t.date, { title: 'Kirim laporan', ids: [t.id] }])),
  }
  // This client only points to the runner's disposable test cluster.
  await client.query('update planners set data=$1, version=version+1 where id=1', [plan])
  const current = randomUUID()
  await write({
    kind: 'save',
    date,
    key: current,
    value: { title, icon: 0, fixed: false, start: 540, end: 600 },
  })
  await write({
    kind: 'save',
    date: tomorrow,
    key: randomUUID(),
    value: { title: 'Rapat tetap', icon: 3, fixed: true, start: 600, end: 660 },
  })
  await Promise.all([a.reload(), b.reload()])
  const before = await read(),
    reminders = await queue()
  await btn(a, 'Evaluasi').click()
  await expect(a.locator('.findings')).toContainText('75 menit')
  await btn(a, 'Mingguan').click()
  await expect(a.locator('.trend')).toBeVisible()
  await btn(a, 'Periode sebelumnya').click()
  await expect(a.locator('.trend tbody tr')).toHaveCount(7)
  await btn(a, 'Periode berikutnya').click()
  await btn(a, 'Bulanan').click()
  await expect(a.locator('.comparisons')).toContainText('Seluruh periode sebelumnya')
  await shot(a, 'desktop')
  await btn(b, 'Evaluasi').click()
  await btn(b, 'Bulanan').click()
  await b.setViewportSize({ width: 360, height: 800 })
  await shot(b, 'phone')
  await b.locator('.metrics').first().scrollIntoViewIfNeeded()
  await shot(b, 'compare')
  await a.locator('.trend-card').scrollIntoViewIfNeeded()
  if (await a.getByLabel('Tanggal pada grafik').count())
    await a.getByLabel('Tanggal pada grafik').press('ArrowLeft')
  await shot(a, 'trend')
  assert.deepEqual(await read(), before)
  console.log('E1–2 · daily, weekly, monthly, previous and full comparison plus trend OK')
  await btn(a, 'Harian').click()
  await btn(a, 'Periode sebelumnya').click()
  await expect(a.locator('.report-head')).toContainText('1/1')
  await a.getByLabel('Jenis kejadian').selectOption('Dijadwalkan ulang')
  await a.locator('.causes summary').click()
  await a.locator('.event-entry').first().click()
  await a.getByLabel('Catatan tambahan').fill('Coba fokus pagi')
  await btn(a, 'Simpan alasan').click()
  await closed(a)
  await expect(a.locator('.causes')).toContainText('0 dari 1 terisi')
  await a.locator('.event-entry').first().click()
  await a.getByLabel('Alasan utama').selectOption('Perubahan prioritas')
  await btn(a, 'Simpan alasan').click()
  await closed(a)
  await expect(a.locator('.causes')).toContainText('1/1 (100%)')
  await expect(b.locator('.causes')).toContainText('Perubahan prioritas', { timeout: 11000 })
  assert.deepEqual(await queue(), reminders)
  const annotated = await read()
  assert.equal(annotated.data.items.find((t) => t.id === yesterday.id)?.history.length, 1)
  await a.locator('.causes').scrollIntoViewIfNeeded()
  await shot(a, 'reasons')
  console.log('E3 · edit past event, note only, cross-session stats, queue unchanged OK')
  await btn(b, 'Jadwal').click()
  const draft = async () => {
    await btn(b, 'Tambah tugas').first().click()
    const form = b.getByRole('dialog')
    await form.getByLabel('Tanggal mulai').fill(tomorrow)
    await form.getByLabel('Mulai', { exact: true }).fill('09:00')
    await btn(b, '60 m').click()
    await b.getByPlaceholder('Apa yang ingin kamu kerjakan?').fill('LAPORAN  mingguan')
    await expect(b.getByPlaceholder('Apa yang ingin kamu kerjakan?')).toBeFocused()
    await expect(form).toContainText('Median aktif · 75 menit')
    return form
  }
  const form = await draft()
  await btn(b, 'Abaikan').click()
  await expect(form.getByLabel('Selesai', { exact: true })).toHaveValue('10:00')
  await btn(b, 'Batal').click()
  await closed(b)
  await draft()
  await btn(b, 'Gunakan 75 menit').scrollIntoViewIfNeeded()
  await shot(b, 'suggestion')
  await btn(b, 'Gunakan 75 menit').click()
  await expect(form.getByLabel('Selesai', { exact: true })).toHaveValue('10:15')
  await btn(b, 'Simpan tugas').click()
  await expect(form).toContainText('Rapat tetap')
  await expect(form.getByRole('button', { name: /Geser otomatis/ })).toBeDisabled()
  await btn(b, 'Tutup').click()
  await closed(b)
  assert.deepEqual(await read(), annotated)
  assert.deepEqual(await queue(), reminders)
  await btn(b, 'Detail ' + title).click()
  await btn(b, 'Edit').click()
  await form.getByLabel('Mulai', { exact: true }).fill('08:30')
  await btn(b, 'Simpan perubahan').click()
  await closed(b)
  await btn(b, 'Catat alasan').click()
  await b.getByLabel('Alasan utama').selectOption('Kegiatan mendadak')
  await btn(b, 'Simpan alasan').click()
  await closed(b)
  assert.equal(
    (await read()).data.items.find((t) => t.id === current)?.reasons?.['edit-0'].cause,
    'Kegiatan mendadak',
  )
  console.log('E3–5 · annotate on save, use or ignore 75 min, fixed conflict, cancel OK')
}
