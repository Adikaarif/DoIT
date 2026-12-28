import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { type Plan, type Task, perform } from '../lib/planner'
import { journal, journalText } from '../lib/journal'
import { add } from '../lib/time'
import { productData, sessionsCsv } from '../lib/export'

const from = '2026-12-29',
  today = add(from, 6)
const now = { date: today, minute: 615 }
const task = (date = from): Task => ({
  id: randomUUID(),
  date,
  title: 'Judul pribadi',
  icon: 0,
  start: 540,
  end: 600,
  original: { start: 540, end: 600 },
  fixed: false,
  history: [],
})
const value = {
  start: '09.00, terlihat 09.02',
  ending: 'Terbantu',
  friction: 'Draf uji',
  action: 'Atur jam aktif',
}
const write = (plan: Plan, date: string, note: typeof value | null = value) =>
  perform(
    plan,
    { key: randomUUID(), kind: 'plan', date, planning: { op: 'journal', from, value: note } },
    now,
  )

test('G1 · periode lintas tahun, tujuh hari unik, tanggal kosong, hanya sampai hari ini', () => {
  const plan = { items: [], rules: [] }
  const view = journal(plan, from, add(from, 1), 610)!
  assert.equal(view.end, '2027-01-04')
  assert.equal(view.days.filter((d) => d.values).length, 2)
  assert.equal(view.totals['Tepat waktu · awal'], 'Belum ada data')
  assert.equal(view.totals['Kerja aktif'], 'Belum ada data')
  assert.equal(view.totals['Tujuan tercapai'], 'Tanpa tujuan')
  assert.equal(journal(plan, '2026-02-30', today, 0), null)
  assert.equal(journal(plan, add(today, 1), today, 0), null)
})
test('G1 · dua batas memakai penyebut terpisah, tanpa demo dan tanpa rata-rata harian', () => {
  const finished = { ...task(), done: 590, actualEnd: 590, activeMinutes: 45 }
  const extended = { ...task(today), end: 630 }
  const unknown = { ...task(today), done: 590, activeMinutes: 25 }
  const plan: Plan = {
    items: [finished, extended, unknown, { ...task(), sample: true }, task(add(from, 1)), task(add(from, 1))],
    rules: [],
    goals: { [from]: { title: 'A', ids: [finished.id] }, [today]: { title: 'B', ids: [extended.id] } },
  }
  const s = journal(plan, from, today, 615)!.totals
  assert.equal(s['Tugas selesai'], '2/5 (40%)')
  assert.equal(s['Tujuan tercapai'], '1/2 (50%)')
  assert.equal(s['Hari dengan tujuan'], '2/7 (28,6%)')
  assert.equal(s['Sesi terukur'], '2/5 (40%)')
  assert.equal(s['Tepat waktu · awal'], '1/4 (25%)')
  assert.equal(s['Tepat waktu · terakhir'], '1/3 (33,3%)')
  assert.equal(s['Selesai tanpa jam aktual'], '1')
  assert.equal(s['Kerja aktif'], '70 menit')
})
test('G1 · waktu sementara, jeda, nol menit dan pengecualian berulang', () => {
  const stopped = { ...task(), activeMinutes: 0, stopped: 545 }
  const base = task()
  const plan: Plan = {
    items: [
      stopped,
      { ...task(today), running: 560, activeMinutes: 10 },
      { ...task(add(from, 1)), rule: 'r', removed: true },
    ],
    rules: [{ ...base, id: 'r', days: [0, 1, 2, 3, 4, 5, 6], from }],
  }
  const s = journal(plan, from, today, 615)!
  assert.equal(s.days[0].values!['Kerja aktif'], '0 menit')
  assert.equal(s.totals['Tugas selesai'], '0/8 (0%)')
  assert.equal(s.totals['Kerja aktif'], '50 menit')
  assert.equal(s.totals['Menit sementara'], '15')
})
test('G1 · satu catatan per tanggal, koreksi dan hapus tanpa mengubah riwayat tugas', () => {
  const source: Plan = { items: [task()], rules: [] }
  let plan = source
  for (let i = 0; i < 7; i++) plan = write(plan, add(from, i)).plan
  assert.equal(source.practice, undefined)
  assert.equal(plan.items, source.items)
  const updated = write(plan, from, { ...value, friction: 'Perbaikan' }).plan
  const report = journal(updated, from, today, 615)!
  assert.equal(report.recorded, 7)
  assert.equal(report.days[0].note?.friction, 'Perbaikan')
  assert.equal(plan.practice?.entries[from].friction, 'Draf uji')
  const text = journalText(report)
  assert.match(text, /7\/7 hari dicatat/)
  assert.match(text, /Perbaikan/)
  assert.doesNotMatch(text, /Judul pribadi/)
  assert.deepEqual(productData(updated, 12).plan.practice, updated.practice)
  assert.doesNotMatch(sessionsCsv(updated, from, today), /Draf uji/)
  assert.equal(journal(write(updated, from, null).plan, from, today, 615)!.recorded, 6)
})
test('G1 · menolak di luar rentang, masa depan, kosong dan lebih dari 500 karakter', () => {
  const plan = { items: [], rules: [] }
  for (const result of [
    write(plan, add(from, -1)),
    write(plan, add(today, 1)),
    write(plan, today, { ...value, action: 'a'.repeat(501) }),
    write(plan, from, { start: ' ', ending: '', action: '', friction: '' }),
    perform(
      plan,
      {
        key: randomUUID(),
        date: today,
        kind: 'plan',
        planning: { op: 'journal', from: add(from, -1), value },
      },
      now,
    ),
    perform(
      plan,
      { key: randomUUID(), date: today, kind: 'plan', planning: { op: 'journal', from: today, value } },
      { ...now, date: from },
    ),
  ]) {
    assert.ok(result.error)
    assert.equal(result.plan, plan)
  }
})
