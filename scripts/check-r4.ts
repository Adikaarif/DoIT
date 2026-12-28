import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import type { Client } from 'pg'
import { expect, type Page } from '@playwright/test'
import { clock } from '../lib/time'
import type { Plan, Input } from '../lib/planner'

export async function checkWorkUI(
  client: Client,
  a: Page,
  b: Page,
  origin: string,
  write: (i: Input) => Promise<void>,
) {
  const { date, minute } = clock()
  assert.ok(
    minute > 0 && minute < 1437,
    'Run this clock-dependent browser test outside the midnight boundary.',
  )
  const path = origin + '/api/planner'
  const fields = { icon: 0, fixed: false }
  const ids = [randomUUID(), randomUUID()]
  const split = Math.min(1438, minute + 30)
  await write({
    date,
    kind: 'save',
    key: ids[0],
    value: { ...fields, title: 'Sesi A', start: 0, end: split },
  })
  await write({
    date,
    kind: 'save',
    key: ids[1],
    value: { ...fields, title: 'Sesi B', start: split, end: 1439 },
  })
  const read = async () => (await a.request.get(path)).json() as Promise<{ data: Plan; version: number }>
  const before = await read()
  const inputs = ids.map((id) => ({ kind: 'work', date, key: randomUUID(), id, work: { op: 'start' } }))
  const start = (page: Page, i: number) =>
    page.request.post(path, {
      headers: { Origin: origin },
      data: { action: 'write', input: inputs[i], version: before.version, preview: '[]' },
    })
  const replies = await Promise.all([start(a, 0), start(b, 1)])
  assert.deepEqual(replies.map((r) => r.status()).sort(), [200, 409])
  const winner = replies.findIndex((r) => r.ok())
  assert.equal((await start(a, winner)).status(), 200)
  const snap = await read()
  assert.equal(snap.version, before.version + 1)
  assert.equal(snap.data.items.filter((t) => t.running != null).length, 1)
  await assert.rejects(
    client.query('update planners set data=$1 where id=1', [
      { ...snap.data, items: ids.map((id) => ({ id, running: 0 })) },
    ]),
    { code: '23514' },
  )
  console.log('AC25 · concurrent starts 200/409, replay, database constraint OK')
  const label = winner ? 'Sesi A' : 'Sesi B'
  const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
  const dialog = b.getByRole('dialog')
  const click = (name: string) => dialog.getByRole('button', { name, exact: true }).click()
  await b.reload()
  await btn(b, 'Detail ' + label).click()
  await click('Mulai sekarang')
  await dialog.getByText('Timer lain sedang berjalan').waitFor()
  await click('Jeda')
  await dialog.waitFor({ state: 'hidden' })
  const switched = await read()
  assert.equal(switched.data.items.find((t) => t.id === ids[winner])?.running, undefined)
  assert.ok(switched.data.items.find((t) => t.title === label)?.running != null)
  await btn(b, 'Detail ' + label).click()
  await click('Jeda')
  await dialog.waitFor({ state: 'hidden' })
  await btn(b, 'Detail ' + label).click()
  await click('Lanjutkan')
  await expect(dialog.getByLabel('Jadwal setelah jeda')).toHaveValue('keep')
  await click('Lanjutkan timer')
  await dialog.waitFor({ state: 'hidden' })
  await btn(b, 'Detail ' + label).click()
  await click('Selesai')
  await dialog.waitFor({ state: 'hidden' })
  await btn(a, 'Batalkan selesai ' + label).waitFor()
  console.log('W2 · cross-session switch, pause, resume, finish OK')
  await btn(a, 'Detail ' + label).click()
  await btn(a, 'Koreksi waktu').click()
  await a.getByLabel('Cara mencatat waktu').selectOption('detail')
  await a.getByLabel('Mulai aktual', { exact: true }).fill('00:00')
  await a.getByLabel('Selesai aktual', { exact: true }).fill('00:01')
  await btn(a, 'Pratinjau koreksi').click()
  await btn(a, 'Terapkan').click()
  await a.getByRole('dialog').waitFor({ state: 'hidden' })
  await b.reload()
  await btn(b, 'Detail ' + label).click()
  await click('Batalkan koreksi')
  await click('Terapkan')
  await dialog.waitFor({ state: 'hidden' })
  const final = (await read()).data.items.find((t) => t.title === label)!
  assert.equal(final.corrections?.length, 2)
  assert.equal(final.activeMinutes, final.corrections![0].before.activeMinutes)
  await btn(b, 'Evaluasi').click()
  await b.locator('.work-scores').waitFor()
  assert.ok(await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await b.screenshot({ path: '.local/r4-report.png' })
  await btn(b, 'Jadwal').click()
  await b.reload()
  await btn(b, 'Tambah tugas').first().click()
  await b.getByPlaceholder('Apa yang ingin kamu kerjakan?').fill('Latihan')
  await b.locator('.work-settings summary').click()
  await b.getByLabel('Jenis tujuan').selectOption('duration')
  await b.getByLabel('Sesuaikan target kerja aktif').check()
  await b.getByLabel('Target aktif (menit)').fill('20')
  assert.ok(
    await b.evaluate(
      () => document.querySelector('dialog')!.scrollWidth <= document.querySelector('dialog')!.clientWidth,
    ),
  )
  await b.screenshot({ path: '.local/r4-target.png' })
  await click('Tutup')
  console.log('W3 · correction preview on laptop, undo and dual scores on phone viewport, target controls OK')
}
