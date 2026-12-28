import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { add } from '../lib/time'
import { perform, agenda, type Plan, type Task, type Input } from '../lib/planner'
import { bounds, delta, reportFor, summarize, windows } from '../lib/report'
import { incidents, distribution, median, durationHistory } from '../lib/insights'
import { scheduled } from '../lib/reminders'
import { percent } from '../lib/work'

const monday = '2026-12-28',
  today = add(monday, 2),
  cut = 1080
const make = (date: string, at = 550): Task => ({
  date,
  id: randomUUID(),
  title: 'Laporan mingguan',
  icon: 0,
  fixed: false,
  start: 480,
  end: 540,
  original: { start: 480, end: 540 },
  history: [],
  done: at,
  actualEnd: at,
  activeMinutes: 60,
})
const series = (date: string, n: number, at = 540) => Array.from({ length: n }, () => make(date, at))
function run(plan: Plan, input: Partial<Input>, date = today, minute = cut) {
  const result = perform(plan, { date, key: randomUUID(), kind: 'plan', ...input }, { date, minute })
  assert.ok(!result.error, result.error)
  return result.plan
}
test('E1 · equal Wednesday, previous full week, percentage points and zero denominators', () => {
  const items = [
    ...series(monday, 15),
    ...series(add(today, -7), 10, cut),
    ...series(add(today, -7), 5, cut + 1),
    ...series(add(today, -6), 15),
  ]
  const r = reportFor({ items, rules: [] }, today, 'week', today, cut)
  assert.deepEqual([r.current.done, r.previous.done, r.full?.done], [15, 10, 30])
  assert.equal(r.previous.original.count, 15)
  assert.equal(percent(r.current.done - r.previous.done, r.previous.done), '50%')
  assert.equal(percent(r.current.done, r.full!.done), '50%')
  assert.equal(Math.round(delta(8, 6, 10, 10)!), 20)
  assert.equal(delta(1, 0, 2, 0), null)
  assert.equal(r.current.window.from, monday)
  assert.equal(r.previous.window.to, add(today, -7))
})
test('E1 · short and leap months, completed and future ranges', () => {
  assert.deepEqual(windows('2024-03-31', 'month', '2024-03-31', cut).previous, {
    from: '2024-02-01',
    to: '2024-02-29',
    minute: 1440,
  })
  assert.equal(windows('2026-01-15', 'month', '2026-01-15', cut).previous.to, '2025-12-15')
  assert.equal(windows(monday, 'day', today, cut).previous.minute, 1440)
  assert.equal(bounds('2027-01-03', 'week').from, monday)
  const date = add(today, 1)
  const future = { ...make(date), done: undefined, actualEnd: undefined }
  assert.equal(reportFor({ items: [future], rules: [] }, date, 'day', today, cut).current.original.count, 0)
})
test('E1 · reconstruct additions, goal, removal, changes, and independent deadlines at cutoff', () => {
  const date = add(today, -1)
  const t = { ...make(date), done: undefined, actualEnd: undefined, activeMinutes: undefined }
  let plan: Plan = { items: [t], rules: [], goals: { [date]: { title: 'Target', ids: [t.id] } } }
  plan = run(plan, { kind: 'extend', id: t.id, extra: 30 }, date, 550)
  plan = run(plan, { kind: 'save', id: t.id, value: { ...t, start: 650, end: 680 } }, date, 610)
  plan = run(plan, { kind: 'delete', id: t.id }, date, 670)
  plan = run(plan, { kind: 'save', value: t }, date, 700)
  plan = run(plan, { planning: { op: 'goal', editing: true, value: null } }, date, 710)
  const at = (m: number) => summarize(plan, { from: date, to: date, minute: m })
  assert.equal(at(549).latest.count, 1)
  assert.equal(at(550).latest.count, 0)
  assert.equal(at(550).original.count, 1)
  assert.equal(at(550).goals, 1)
  assert.equal(at(550).extended, 1)
  assert.equal(at(550).moved, 0)
  assert.equal(at(625).moved, 1)
  assert.equal(at(690).total, 0)
  assert.equal(at(725).total, 1)
  assert.equal(at(725).goals, 0)
})
test('E1 · actual finish wins over reporting time, unknown time and re-opened tasks', () => {
  const date = add(today, -1)
  const t = { ...make(date, 540), done: 700 }
  const unknown = { ...make(date), actualEnd: undefined, manualMinutes: 60 }
  const undone = {
    ...make(date),
    done: undefined,
    actualEnd: undefined,
    reopened: [{ done: 570, at: 620, actual: { actualEnd: 540 }, correctionCount: 0 }],
  }
  const r = reportFor({ items: [t, unknown, undone], rules: [] }, today, 'day', today, 600)
  assert.equal(r.previous.done, 3)
  assert.deepEqual(r.previous.original, { count: 2, onTime: 2 })
  assert.equal(r.previous.unknown, 1)
  assert.equal(r.full!.done, 2)
})
test('E2 · aggregate by session, separate main goal achievement and calendar consistency', () => {
  const a = make(monday, 540),
    d = add(monday, 1),
    b = make(d, 535)
  const items = [a, b, ...series(d, 2, 570)]
  const goals = {
    [monday]: { title: 'A', ids: [a.id] },
    [d]: { title: 'B', ids: [b.id] },
    [today]: { title: 'C', ids: [] },
  }
  const w = bounds(monday, 'week')
  const r = summarize({ items, rules: [], goals }, w)
  assert.deepEqual(r.latest, { onTime: 2, count: 4 })
  assert.deepEqual(
    r.days.map((x) => x.latest.count),
    [1, 3, 0, 0, 0, 0, 0],
  )
  assert.equal(percent(r.achieved, r.goals), '66,7%')
  assert.equal(percent(r.goals, r.days.length), '42,9%')
  const none = summarize({ items, rules: [] }, w)
  assert.equal(percent(none.achieved, none.goals), '—')
  assert.equal(percent(none.goals, none.days.length), '0%')
})
test('E3 · edit one past event even at same minute, note only, no changes to work or queue', () => {
  const t = { ...make(monday), done: undefined, actualEnd: undefined, activeMinutes: undefined }
  let p: Plan = { items: [t], rules: [] }
  for (let i = 1; i <= 4; i++)
    p = run(p, { kind: 'save', id: t.id, value: { ...t, start: 480 + i, end: 540 + i } }, monday, 420)
  const initial = p.items[0],
    original = structuredClone(initial)
  const jobs = scheduled(p, Date.parse(monday + 'T06:00:00+07:00'))
  const reason = (event: string, cause?: 'Terdistraksi' | 'Kegiatan mendadak', note?: string) => {
    p = run(p, { date: monday, id: t.id, planning: { op: 'reason', event, cause, note } })
  }
  const stats = () => distribution(incidents(p.items[0], today, cut))
  assert.equal(stats().missing, 5)
  reason('edit-0', undefined, 'Terdistraksi')
  assert.equal(stats().filled, 0)
  reason('edit-1', 'Terdistraksi')
  reason('edit-2', 'Kegiatan mendadak')
  reason('late', 'Terdistraksi')
  assert.equal(stats().missing, 2)
  assert.equal(percent(stats().counts[0].count, stats().filled), '66,7%')
  reason('edit-1', 'Kegiatan mendadak', 'Catatan')
  assert.equal(stats().counts[0].cause, 'Kegiatan mendadak')
  assert.equal(stats().filled, 3)
  assert.deepEqual(scheduled(p, Date.parse(monday + 'T06:00:00+07:00')), jobs)
  assert.deepEqual(initial, original)
  const { reasons, ...task } = p.items[0]
  assert.deepEqual(task, original)
  assert.equal(reasons?.['edit-0'].note, 'Terdistraksi')
  assert.ok(
    perform(
      p,
      {
        kind: 'plan',
        date: monday,
        key: randomUUID(),
        id: t.id,
        planning: { op: 'reason', event: 'edit-7', note: 'x' },
      },
      { date: today, minute: cut },
    ).error,
  )
})
test('E3 · one late event across two deadlines, stop separate, unknown finish excluded', () => {
  const t = { ...make(monday), end: 545, stopped: 570, done: undefined, actualEnd: undefined }
  assert.deepEqual(
    incidents(t, today, cut).map((e) => e.id),
    ['late', 'stop'],
  )
  assert.equal(incidents({ ...t, stopped: undefined, done: 600 }, today, cut).length, 0)
})
test('E4 · same routine or normalized exact name and goal, unique completed sessions only', () => {
  const t = { ...make(today), rule: 'x', activeMinutes: 75 }
  const same = { ...make(monday), rule: 'x', title: 'Nama lama', activeMinutes: 90 }
  const manual = {
    ...make(monday),
    title: ' laporan    MINGGUAN  ',
    actualEnd: undefined,
    manualMinutes: 105,
    activeMinutes: 105,
  }
  const p: Plan = {
    rules: [],
    items: [
      t,
      same,
      manual,
      { ...make(today), goal: 'duration' },
      { ...make(today), title: 'Laporan' },
      { ...make(today), sample: true },
      { ...make(today), activeMinutes: undefined },
      { ...make(today), done: undefined },
      { ...make(today), removed: true },
    ],
  }
  const s = durationHistory(p, today, cut).match(t)!
  assert.equal(s.count, 3)
  assert.equal(s.minutes, 90)
  assert.equal(s.from, monday)
  assert.equal(reportFor(p, today, 'day', today, cut).suggestions[0].minutes, 90)
})
test('E5 · progressive median, retain outliers and fractional minutes without mutating order', () => {
  const p: Plan = { items: [], rules: [] },
    subject = make(today)
  const medians = [60, 70, 80, 90, 300].map((activeMinutes) => {
    p.items.push({ ...make(monday), activeMinutes })
    return durationHistory(p, today, cut).match(subject)?.minutes
  })
  assert.deepEqual(medians, [undefined, undefined, 70, 75, 80])
  assert.equal(median([60, 60, 65, 70, 170]), 65)
  assert.equal(median([60, 60, 70, 170]), 65)
  assert.equal(median([70, 71, 120, 30]), 70.5)
})
