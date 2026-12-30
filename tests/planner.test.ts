import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  perform,
  agenda,
  stats,
  alerts,
  examples,
  command,
  type Plan,
  type Input,
  type Fields,
} from '../lib/planner'
import { add, clock, range } from '../lib/time'
import { randomUUID } from 'node:crypto'
const date = '2026-12-28'
const now = { date, minute: 600 }
const blank: Plan = { items: [], rules: [] }
const item = (start: number, end: number, fixed = false, title = 'Tugas'): Fields => ({
  start,
  end,
  fixed,
  title,
  icon: 0,
})
const apply = (p: Plan, c: Partial<Input>, minute = 600) =>
  perform(p, { key: randomUUID(), date, kind: 'save', ...c }, { date, minute })
function run(p: Plan, c: Partial<Input>, minute = 600) {
  const r = apply(p, c, minute)
  assert.equal(r.error, undefined)
  return r.plan
}
const make = (...slots: Fields[]) => slots.reduce((p, value) => run(p, { value }), blank)
const times = (p: Plan, d = date) => agenda(p, d).map(range)
test('WIB midnight and adjacent slots', () => {
  assert.deepEqual(clock(Date.parse('2026-12-27T17:00:00Z')), { date, minute: 0 })
  const p = make(item(540, 600), item(600, 660))
  assert.equal(agenda(p, date).length, 2)
  assert.equal(agenda(p, add(date, 1)).length, 0)
  assert.throws(() =>
    command.parse({ date, kind: 'save', value: item(15, 10, false, '  '), key: randomUUID() }),
  )
  assert.ok(apply(p, { value: item(42, 42) }).error)
  assert.ok(apply(p, { date: '2026-12-20', value: item(1, 5) }).error)
})
test('editing and deleting keep the source plan and the original slot intact', () => {
  const p = make(item(540, 600), item(480, 500))
  const id = p.items[0].id
  const edited = run(p, { id, value: item(540, 615) })
  assert.deepEqual(times(edited), ['08:00 – 08:20', '09:00 – 10:15'])
  const removed = run(edited, { kind: 'delete', id })
  assert.equal(agenda(removed, date).length, 1)
  assert.equal(agenda(edited, date).length, 2)
  assert.equal(p.items[0].end, 600)
  const archived = removed.items.find((t) => t.id === id)!
  assert.equal(archived.original.end, 600)
  assert.equal(archived.history[0].after.end, 615)
  assert.equal(archived.removed, true)
})
test('late extension uses confirmation time and preserves the first plan', () => {
  const p = make(item(540, 600))
  const q = run(p, { kind: 'extend', id: p.items[0].id, extra: 15 }, 603)
  assert.equal(q.items[0].end, 618)
  assert.deepEqual(alerts(q.items[0], true), [613])
  assert.equal(q.items[0].original.end, 600)
})
test('stopping one occurrence never closes the next day or increments completion', () => {
  const p = run(blank, { value: item(540, 600), weekdays: [0, 1, 2, 3, 4, 5, 6] })
  const q = run(p, { kind: 'stop', id: agenda(p, date)[0].id })
  assert.equal(agenda(q, date)[0].stopped, 600)
  assert.equal(stats(agenda(q, date)).done, 0)
  assert.equal(agenda(q, add(date, 1))[0].stopped, undefined)
})
test('one task counts once per category even after several extensions', () => {
  let p = make(item(540, 600), item(1020, 1080))
  const [a, b] = agenda(p, date)
  p = run(p, { kind: 'extend', id: a.id, extra: 15 })
  p = run(p, { kind: 'extend', id: a.id, extra: 15 }, 615)
  p = run(p, { kind: 'move', id: a.id, value: item(660, 720) })
  p = run(p, { kind: 'toggle', id: a.id }, 710)
  p = run(p, { kind: 'stop', id: b.id }, 1080)
  assert.deepEqual(stats(agenda(p, date)), {
    total: 2,
    done: 1,
    percent: 50,
    timely: null,
    stopped: 1,
    extended: 1,
    moved: 1,
  })
  assert.equal(agenda(p, date)[0].original.end, 600)
  assert.equal(stats([]).percent, 0)
})
test('completion right at deadline, undo, and alerts', () => {
  const p = make(item(540, 600))
  const id = p.items[0].id
  const q = run(p, { kind: 'toggle', id })
  assert.equal(stats(agenda(q, date)).timely, null)
  assert.equal(stats([{ ...q.items[0], actualEnd: 600 }]).timely, 1)
  assert.equal(stats(agenda(run(q, { kind: 'toggle', id }), date)).done, 0)
  assert.deepEqual(alerts(item(600, 605)), [595, 600])
  assert.deepEqual(alerts(item(600, 606)), [595, 600, 601])
  assert.deepEqual(alerts(item(555, 600), true), [595])
})
test('0.7 report time stays independent of actual completion and duration', () => {
  const p = make(item(540, 600))
  const report = { ...p.items[0], done: 590 }
  assert.equal(stats([report]).done, 1)
  assert.equal(stats([{ ...report, activeMinutes: 45 }]).timely, null)
  assert.equal(stats([{ ...report, done: 630, actualEnd: 601 }]).timely, 0)
  assert.equal(stats([{ ...report, done: 630, actualEnd: 599 }]).timely, 1)
  const completed = { ...report, actualEnd: 580 }
  const undone = run({ ...p, items: [completed] }, { kind: 'toggle', id: report.id })
  assert.equal(undone.items[0].actualEnd, undefined)
  assert.equal(completed.actualEnd, 580)
})
test('three resolution strategies do not mutate source and preserve original', () => {
  const p = make(item(540, 600), item(600, 630), item(630, 660))
  const c = { kind: 'extend' as const, id: p.items[0].id, extra: 15 }
  assert.ok(apply(p, c).error)
  const shifted = run(p, { ...c, resolve: 'shift' })
  assert.deepEqual(times(shifted), ['09:00 – 10:15', '10:15 – 10:45', '10:45 – 11:15'])
  assert.equal(shifted.items[1].original.start, 600)
  assert.equal(times(run(p, { ...c, resolve: 'shorten' }))[1], '10:15 – 10:30')
  assert.equal(
    times(run(p, { ...c, resolve: 'manual', manual: { [p.items[1].id]: { start: 660, end: 690 } } }))[2],
    '11:00 – 11:30',
  )
  assert.equal(times(p)[0], '09:00 – 10:00')
  assert.ok(apply(p, { ...c, extra: 30, resolve: 'shorten' }).error)
})
test('fixed task blocks chain unless there is enough space', () => {
  for (const fixedStart of [600, 630, 645]) {
    const p = make(
      item(540, 600),
      ...(fixedStart === 600 ? [] : [item(600, 630)]),
      item(fixedStart, 700, true),
      item(700, 730),
    )
    const c = { kind: 'extend' as const, id: p.items[0].id, extra: 15 }
    const shifted = apply(p, { ...c, resolve: 'shift' })
    assert.equal(!shifted.error, fixedStart === 645)
    assert.equal(!apply(p, { ...c, resolve: 'shorten' }).error, fixedStart !== 600)
    assert.equal(agenda(shifted.plan, date).at(-1)?.start, 700)
  }
})
test('weekly selection, completion, exception, split and end', () => {
  const start = add(date, 1)
  const p = run(blank, { date: start, value: item(900, 960), weekdays: [0, 2, 4] })
  const wed = add(date, 2),
    fri = add(date, 4)
  assert.equal(agenda(p, start).length, 0)
  const [w] = agenda(p, wed)
  const q = perform(
    p,
    { kind: 'toggle', date: wed, key: randomUUID(), id: w.id },
    { date: wed, minute: 945 },
  ).plan
  assert.equal(agenda(q, fri)[0].done, undefined)
  const r = run(q, {
    kind: 'save',
    date: fri,
    id: agenda(q, fri)[0].id,
    value: item(920, 980),
    following: true,
    weekdays: [0, 2, 4],
  })
  assert.equal(agenda(r, wed)[0].done, 945)
  assert.equal(agenda(r, add(date, 7))[0].start, 920)
  const x = run(r, { kind: 'delete', date: fri, id: agenda(r, fri)[0].id })
  assert.equal(agenda(x, fri).length, 0)
  const y = run(x, {
    kind: 'delete',
    date: add(date, 7),
    id: agenda(x, add(date, 7))[0].id,
    following: true,
  })
  assert.equal(agenda(y, add(date, 9)).length, 0)
  assert.equal(agenda(y, wed)[0].done, 945)
})
test('recurring overlap after a distant start or one-off exceptions', () => {
  const later = add(date, 350)
  const p = run(blank, { date: later, value: item(480, 540, true) })
  const c = { value: item(510, 560), weekdays: [0, 1, 2, 3, 4, 5, 6] }
  const issue = apply(p, c)
  assert.equal(issue.conflicts[0].date, later)
  const q = run(blank, { date: later, value: item(480, 540), weekdays: [0] })
  assert.match(apply(q, c).error!, /setiap/)
  const alt = run(blank, { date: later, value: item(530, 600) })
  const adjusted = run(alt, { ...c, resolve: 'shorten' })
  assert.deepEqual(times(adjusted, later), ['08:30 – 09:20', '09:20 – 10:00'])
  assert.equal(times(adjusted, date).length, 1)
})
test('a recurring change affects the agreed weekdays only and preserves the original', () => {
  const p = run(blank, { value: item(600, 660), weekdays: [0, 1, 2, 3, 4, 5, 6] })
  const c = { date: add(date, 7), value: item(570, 615), weekdays: [0, 4] }
  const r = apply(p, { ...c, resolve: 'shift' })
  assert.equal(r.error, undefined)
  assert.equal(r.changes.length, 4)
  assert.equal(times(r.plan, date)[0], '10:00 – 11:00')
  assert.equal(times(r.plan, add(date, 14))[1], '10:15 – 11:15')
  assert.equal(times(r.plan, add(date, 15))[0], '10:00 – 11:00')
  assert.equal(agenda(r.plan, add(date, 18))[1].original.start, 600)
  assert.equal(times(run(p, { ...c, resolve: 'shorten' }), add(date, 11))[1], '10:15 – 11:00')
  const locked = run(blank, { value: item(600, 660, true), weekdays: [0] })
  assert.ok(apply(locked, { ...c, resolve: 'shift' }).error)
})
test('clear demo leaves independently created tasks intact', () => {
  const p = run(examples(now), { value: item(50, 100) })
  const q = run(p, { kind: 'clear' })
  assert.equal(q.items.length, 1)
  assert.equal(q.items[0].start, 50)
})

test('completed slots can be reused without changing history or hiding active conflicts', () => {
  const original = make(item(540, 600, true, 'Selesai'))
  const id = original.items[0].id
  const finished = run(original, { kind: 'toggle', id })
  const next = run(finished, { value: item(540, 600, false, 'Baru') })
  assert.deepEqual(next.items.find(t => t.id === id), finished.items[0])
  assert.equal(stats(agenda(next, date)).done, 1)
  const blocked = apply(next, { value: item(550, 570) })
  assert.match(blocked.error!, /Jadwal bentrok dengan Baru/)
  assert.deepEqual(blocked.conflicts.map(t => t.title), ['Baru'])
  assert.ok(apply(next, { kind: 'toggle', id }).error)
  const shifted = run(next, { value: item(530, 560), resolve: 'shift' })
  assert.equal(shifted.items.find(t => t.title === 'Baru')?.start, 560)
  assert.deepEqual(shifted.items.find(t => t.id === id), finished.items[0])
  assert.ok(apply(original, { value: item(550, 590) }, 700).error)
})

test('completed occurrences release only their own date for one-off and recurring tasks', () => {
  const series = run(blank, { value: item(540, 600), weekdays: [0] })
  const id = agenda(series, date)[0].id
  const finished = run(series, { kind: 'toggle', id })
  run(finished, { value: item(585, 620) })
  assert.ok(apply(finished, { date: add(date, 7), value: item(585, 620) }).error)
  const once = make(item(540, 600))
  const done = run(once, { kind: 'toggle', id: once.items[0].id })
  run(done, { value: item(540, 600), weekdays: [0] })
})
