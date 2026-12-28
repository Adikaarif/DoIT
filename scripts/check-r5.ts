import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import type { Page } from '@playwright/test'
import { expect } from '@playwright/test'
import type { Client } from 'pg'
import { add, clock, display } from '../lib/time'
import { perform, type Input, type Plan } from '../lib/planner'

export async function checkDayUI(
  client: Client,
  a: Page,
  b: Page,
  origin: string,
  write: (input: Input) => Promise<void>,
) {
  const today = clock().date,
    tomorrow = add(today, 1)
  const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
  const close = async (p: Page) => p.getByRole('dialog').waitFor({ state: 'hidden' })
  const read = async () => {
    const { version, data }: { version: number; data: Plan } = await (
      await a.request.get(origin + '/api/planner')
    ).json()
    return { version, data }
  }
  const create = async (title: string, date: string, start: number, end: number, starred = false) => {
    const key = randomUUID()
    await write({ kind: 'save', date, key, value: { title, start, end, starred, fixed: false, icon: 1 } })
    return key
  }
  await create('Tulis proposal', today, 540, 600)
  await create('Kirim surel', today, 600, 630)
  await a.reload()
  await btn(a, 'Tujuan utama').click()
  await a.getByPlaceholder('Apa yang ingin kamu capai?').fill('Kirim proposal')
  await a.getByRole('checkbox', { name: /Tulis proposal/ }).check()
  await btn(a, 'Simpan tujuan').click()
  await close(a)
  await b.reload()
  await expect(btn(b, 'Tujuan utama')).toContainText('0/1 pendukung')
  await btn(b, 'Bintang Kirim surel').click()
  await expect(btn(b, 'Bintang Kirim surel')).toHaveAttribute('aria-pressed', 'true')
  await btn(b, 'Selesaikan Tulis proposal').click()
  await b.getByLabel('Cara mencatat waktu').selectOption('unknown')
  await btn(b, 'Konfirmasi selesai').click()
  await close(b)
  await expect(btn(a, 'Tujuan utama')).toContainText('1/1 pendukung', { timeout: 10000 })
  await expect(btn(a, 'Tujuan utama')).toContainText('Harian 1/2')
  await expect(btn(a, 'Tujuan utama')).toContainText('Tercapai')
  await btn(a, 'Batalkan selesai Tulis proposal').click()
  await expect(btn(a, 'Tujuan utama')).toContainText('Belum tercapai')
  await btn(a, 'Jam aktif dan kapasitas').click()
  await a.getByText('Pola mingguan', { exact: true }).click()
  await a.getByLabel('Sen mulai').fill('07:30')
  await btn(a, 'Khusus tanggal ini').click()
  await a.getByLabel('Khusus mulai').fill('09:30')
  await a.getByLabel('Jatah istirahat', { exact: false }).fill('60')
  await btn(a, 'Simpan jam aktif').click()
  await close(a)
  await b.reload()
  await expect(btn(b, 'Jam aktif dan kapasitas')).toContainText('30 menit di luar')
  await expect(btn(b, 'Bintang Kirim surel')).toHaveAttribute('aria-pressed', 'true')
  const data = (await read()).data
  assert.equal(data.weeks?.[0].hours[0].start, 450)
  assert.equal(data.reserves?.[today], 60)
  await b.screenshot({ path: '.local/r5-phone.png' })
  await btn(b, 'Tambah tugas').first().click()
  const mobile = b.getByRole('dialog')
  await mobile.getByLabel('Durasi tugas dalam menit').fill('45')
  await mobile.getByLabel('Tugas penting').click()
  await mobile.getByText('Pengaturan lanjutan').click()
  await mobile.getByLabel('Dukung tujuan', { exact: false }).check()
  await btn(b, 'Cari waktu kosong').click()
  await expect(mobile.locator('.slot-results')).toContainText('45 menit')
  assert.ok(await mobile.evaluate((el) => el.scrollWidth <= el.clientWidth))
  await mobile.screenshot({ path: '.local/r5-finder.png' })
  await btn(b, 'Batal').click()
  await close(b)
  await a.screenshot({ path: '.local/r5-desktop.png' })
  console.log('H1–3 · goal, progress, star, undo and date override across two sessions OK')
  const id = await create('Anggaran', tomorrow, 600, 630, true)
  await create('Tinjauan', tomorrow, 630, 675, true)
  await a.reload()
  await btn(a, 'Tambah tugas').first().click()
  const form = a.getByRole('dialog')
  await a.getByPlaceholder('Apa yang ingin kamu kerjakan?').fill('Pekerjaan baru')
  await form.getByLabel('Tanggal mulai').fill(tomorrow)
  await btn(a, '60 m').click()
  await btn(a, 'Cari waktu kosong').click()
  assert.equal(await form.locator('.slot-results .secondary').count(), 2)
  await btn(a, 'Cari di luar jam aktif').click()
  await form.getByRole('button', { name: /22:00.*23:00/ }).click()
  await expect(form.getByLabel('Mulai', { exact: true })).toHaveValue('22:00')
  await btn(a, 'Batal').click()
  await close(a)
  const before = await read()
  assert.equal(before.data.items.filter((t) => t.date === tomorrow).length, 2)
  const change: Input = {
    date: tomorrow,
    kind: 'save',
    key: randomUUID(),
    value: { title: 'Pekerjaan baru', start: 555, end: 615, fixed: false, icon: 0 },
    resolve: 'shift',
  }
  const preview = perform(before.data, change)
  assert.equal(preview.error, undefined)
  const post = () =>
    a.request.post(origin + '/api/planner', {
      headers: { Origin: origin },
      data: {
        action: 'write',
        input: change,
        preview: JSON.stringify(preview.changes),
        version: before.version,
      },
    })
  const queue = async () => (await client.query('select key,target from reminder_schedule order by key')).rows
  const jobs = await queue()
  // This connection is restricted to the disposable test cluster.
  await client.query(
    "create function fail_r5() returns trigger language plpgsql as $$ begin raise exception 'test rollback'; end $$; create trigger reject_r5 before insert on reminder_schedule for each row execute function fail_r5()",
  )
  try {
    assert.equal((await post()).status(), 503)
    assert.deepEqual(await read(), before)
    assert.deepEqual(await queue(), jobs)
  } finally {
    await client.query('drop trigger reject_r5 on reminder_schedule; drop function fail_r5()')
  }
  console.log('H4 and AC32 · draft cancellation, failed queue insert rolls back whole edit OK')
  const conflict = async () => {
    await btn(a, 'Tambah tugas').first().click()
    await a.getByPlaceholder('Apa yang ingin kamu kerjakan?').fill('Pekerjaan baru')
    await form.getByLabel('Tanggal mulai').fill(tomorrow)
    await form.getByLabel('Mulai', { exact: true }).fill('09:15')
    await form.getByLabel('Selesai', { exact: true }).fill('10:15')
    await btn(a, 'Simpan tugas').click()
    await btn(a, 'Geser otomatis').click()
    await expect(form.locator('.star-warning')).toHaveCount(2)
  }
  await conflict()
  await btn(a, 'Kurangi durasi').click()
  await expect(form.locator('.star-warning')).toHaveCount(1)
  await expect(form.locator('.star-warning')).toContainText('30 → 15')
  await btn(a, 'Tutup').click()
  await close(a)
  assert.deepEqual(await read(), before)
  await conflict()
  await form.screenshot({ path: '.local/r5-preview.png' })
  await btn(a, 'Terapkan').click()
  await close(a)
  const saved = await read()
  assert.equal(saved.data.items.find((t) => t.id === id)?.start, 615)
  assert.notDeepEqual(await queue(), jobs)
  assert.equal((await post()).status(), 409)
  await expect(a.getByText(display(tomorrow), { exact: true }).first()).toBeVisible()
  console.log('H2 · chain, shortened duration, cancel, commit, stale request and updated queue OK')
}
