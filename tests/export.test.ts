import test from 'node:test'
import assert from 'node:assert/strict'
import type { Plan, Task } from '../lib/planner'
import { productData, sessionsCsv, validPeriod } from '../lib/export'

const date = '2026-12-28'
const task: Task = {
  id: 'A',
  title: 'Tugas',
  start: 540,
  end: 630,
  original: { start: 540, end: 600 },
  icon: 0,
  fixed: false,
  date,
  history: [],
}
const single = (changes: Partial<Task>) =>
  sessionsCsv({ items: [{ ...task, ...changes }], rules: [] }, date, date)

test('JSON v1 keeps product history separate from account and device fields', () => {
  const source = {
    items: [{ ...task, reasons: { late: { note: 'privat' } } }],
    rules: [],
    weeks: [],
    goals: {},
    overrides: {},
    reserves: {},
    membership: {},
    practice: { from: date, entries: {} },
  }
  const extra = { ...source, email: 'secret', subscription: 'secret', latest: 'secret' }
  const json = productData(extra, 4)
  assert.equal(json.formatVersion, 1)
  assert.equal(json.revision, 4)
  assert.deepEqual(json.plan, source)
  assert.ok(!JSON.stringify(json).includes('secret'))
})
test('CSV quotes fields and neutralizes spreadsheet prefixes, delimiters and controls', () => {
  for (const prefix of ['=', '+', '-', '@', '＝', '＋', '－', '＠']) {
    const csv = single({ title: ' \r\n\t' + prefix + '1,"x";\r\n=3' })
    assert.equal(csv.split('\r\n').length, 3)
    assert.ok(csv.includes('"\t' + prefix + '1,""x""; =3"'))
  }
})
test('CSV includes recurring sessions once, excluding removed occurrences and respecting edits', () => {
  const plan: Plan = {
    rules: [
      { title: 'Pola', from: date, id: 'p', days: [0, 1, 2], start: 540, end: 600, icon: 0, fixed: false },
    ],
    items: [
      { ...task, rule: 'p', removed: true },
      { ...task, date: '2026-12-29', rule: 'p', done: 620, activeMinutes: 30 },
    ],
  }
  const lines = sessionsCsv(plan, date, '2026-12-30').trimEnd().split('\r\n')
  assert.equal(lines.length, 3)
  assert.match(lines[1], /"Tugas".*"10:00","09:00","10:30","","","60","60","30","","Selesai","Durasi saja"/)
  assert.match(lines[2], /p_2026-12-30.*Pola/)
})
test('CSV preserves unknown actuals, midnight, zero and provisional minutes', () => {
  assert.match(single({ done: 600 }), /"Selesai","Belum dicatat"/)
  assert.match(
    single({ actualStart: 0, actualEnd: 0, done: 1, activeMinutes: 0 }),
    /"00:00","00:00","60","60","0","","Selesai","Lengkap"/,
  )
  assert.match(single({ date, running: 550, actualStart: 550 }), /"Berjalan","Berjalan"/)
  assert.match(
    sessionsCsv(
      { items: [{ ...task, running: 550 }], rules: [] },
      date,
      date,
      Date.parse(date + 'T10:40:00+07:00'),
    ),
    /"80","10","Berjalan"/,
  )
})
test('CSV date bounds are inclusive up to one leap year', () => {
  assert.ok(validPeriod('2024-01-01', '2024-12-31'))
  assert.ok(!validPeriod('2024-01-01', '2025-01-01'))
  assert.ok(!validPeriod('2024-01-02', '2024-01-01'))
  assert.throws(() => sessionsCsv({ items: [], rules: [] }, '', ''))
  assert.equal(sessionsCsv({ items: [], rules: [] }, '9999-12-31', '9999-12-31').split('\r\n').length, 2)
})
