import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import type { Client } from 'pg'
import { expect, type Page } from '@playwright/test'
import { add, clock } from '../lib/time'
import type { Input, Plan } from '../lib/planner'

export async function checkJournal(
  client: Client,
  a: Page,
  b: Page,
  origin: string,
  write: (input: Input) => Promise<void>,
) {
  const { date } = clock()
  const from = add(date, -6)
  const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
  const open = async (p: Page) => {
    await btn(p, 'Profil Adika').click()
    await btn(p, 'Jurnal 7 hari').click()
    await p.getByText('Latihan lokal', { exact: true }).waitFor()
  }
  const shot = async (p: Page, name: string) => {
    const dialog = p.getByRole('dialog')
    assert.ok(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
    await p.screenshot({ path: '.local/r9-' + name + '.png', animations: 'disabled' })
  }
  const read = async () => (await (await a.request.get(origin + '/api/planner')).json()).data as Plan
  const queue = async () => (await client.query('select * from reminder_schedule order by key')).rows
  const value = { title: 'Tugas sintetis', icon: 0, start: 540, end: 600, fixed: false }
  await write({ date: add(date, 1), kind: 'save', key: randomUUID(), value })
  const jobs = await queue()
  assert.ok(jobs.length > 0)
  await a.reload()
  await open(a)
  await expect(a.locator('.journal-days button:disabled')).toHaveCount(6)
  await btn(a, 'Tutup').click()
  const items = Array.from({ length: 6 }, (_, i) => ({
    ...value,
    date: add(from, i),
    id: randomUUID(),
    original: { start: 540, end: 600 },
    done: 595,
    actualEnd: i === 0 ? undefined : 595,
    activeMinutes: 55,
    history: [],
  }))
  const original = await read()
  const source = { ...original, items: [...items, ...original.items] }
  await client.query('update planners set data=$1, version=version+1 where id=1', [source])
  for (let i = 0; i < 6; i++)
    await write({
      date: add(from, i),
      kind: 'plan',
      key: randomUUID(),
      planning: { op: 'journal', from, value: { start: 'Pesan uji', ending: '', friction: '', action: '' } },
    })
  await b.setViewportSize({ width: 360, height: 740 })
  for (const page of [a, b]) {
    await page.reload()
    await open(page)
    await expect(page.getByLabel('Tanggal awal latihan')).toHaveValue(from)
    await expect(page.locator('.journal-scores')).toContainText('5/5 (100%)')
    await expect(page.locator('.journal-scores')).toContainText('330 menit')
    await shot(page, page === a ? 'desktop' : 'phone')
    if (page === b) await btn(page, 'Catat hari ini').click()
    else await page.locator('.journal-days button').last().click()
    await page.getByText('Tinjauan hari ketujuh').waitFor()
    await expect(btn(page, 'Simpan catatan')).toBeDisabled()
  }
  await shot(b, 'review')
  await b.getByLabel('Pengingat mulai').fill('Draf ponsel')
  await a.getByLabel('Pengingat mulai').fill('09.00 terlihat 09.01')
  await a.getByLabel('Pengingat sisa 5 menit').fill('Dapat menyelesaikan catatan')
  await a.getByLabel('Kendala dan keterbatasan').fill('Sulit membedakan jeda')
  await a.getByLabel('Perbaikan yang ingin dicoba').fill('Coba jam khusus')
  await btn(a, 'Simpan catatan').click()
  await a.getByRole('dialog').waitFor({ state: 'hidden' })
  await b.getByText('Catatan berubah di perangkat lain.', { exact: false }).waitFor()
  await expect(b.getByLabel('Pengingat mulai')).toHaveValue('Draf ponsel')
  await expect(btn(b, 'Simpan catatan')).toBeDisabled()
  await btn(b, 'Ganti draf dengan versi terbaru').click()
  await expect(b.getByLabel('Pengingat mulai')).toHaveValue('09.00 terlihat 09.01')
  await b.getByLabel('Kendala dan keterbatasan').fill('Catatan terkoreksi')
  await b.context().setOffline(true)
  await btn(b, 'Simpan catatan').click()
  await b.getByRole('dialog').getByRole('alert').waitFor()
  await b.context().setOffline(false)
  await expect(b.getByLabel('Kendala dan keterbatasan')).toHaveValue('Catatan terkoreksi')
  await btn(b, 'Simpan catatan').click()
  await b.getByRole('dialog').waitFor({ state: 'hidden' })
  await b.reload()
  await open(b)
  await b.getByText('7/7 hari dicatat', { exact: false }).waitFor()
  const [download] = await Promise.all([b.waitForEvent('download'), btn(b, 'Unduh rekap TXT').click()])
  const report = readFileSync(await download.path(), 'utf8')
  assert.match(report, /Latihan lokal/)
  assert.match(report, /Catatan terkoreksi/)
  assert.doesNotMatch(report, /Tugas sintetis/)
  await download.delete()
  const json = await (await a.request.get(origin + '/api/export?format=json')).json()
  assert.equal(json.plan.practice.entries[date].friction, 'Catatan terkoreksi')
  await b.locator('.journal-days button').last().click()
  await btn(b, 'Hapus').click()
  await btn(b, 'Batal').click()
  await expect(b.getByLabel('Kendala dan keterbatasan')).toHaveValue('Catatan terkoreksi')
  await btn(b, 'Hapus').click()
  await btn(b, 'Ya, hapus').click()
  await b.getByRole('dialog').waitFor({ state: 'hidden' })
  const { practice, ...after } = await read()
  assert.equal(Object.keys(practice!.entries).length, 6)
  assert.deepEqual(after, JSON.parse(JSON.stringify(source)))
  assert.deepEqual(await queue(), jobs)
  console.log(
    'R9 rehearsal · 7 synthetic dates, 1280/360, sync, stale and offline drafts, TXT/JSON, cancel and delete, planner and queue unchanged OK',
  )
}
