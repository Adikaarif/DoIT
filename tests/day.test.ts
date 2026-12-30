import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { agenda, perform, stats, type Plan, type Input, type Task } from '../lib/planner'
import { hoursFor, goalProgress, capacity, findSlots, timelineLanes, gaps } from '../lib/day'
import { add } from '../lib/time'
import { scheduled } from '../lib/reminders'

const date = '2026-12-28',
  tomorrow = add(date, 1)
const now = { date, minute: 600 }
const empty: Plan = { items: [], rules: [] }
const task = (start: number, end: number, id: string, starred = false): Task => ({
  title: id,
  id,
  date,
  start,
  end,
  original: { start, end },
  icon: 0,
  fixed: false,
  starred,
  history: [],
})
const a = task(540, 600, 'A'),
  b = task(600, 630, 'B', true),
  c = task(630, 660, 'C', true)
const base: Plan = { items: [a, b, c], rules: [] }
const apply = (p: Plan, i: Partial<Input>) => perform(p, { date, key: randomUUID(), kind: 'plan', ...i }, now)
function run(p: Plan, i: Partial<Input>) {
  const r = apply(p, i)
  assert.ok(!r.error, r.error)
  return r.plan
}
const goal = (ids: string[], editing = false): Input['planning'] => ({
  op: 'goal',
  editing,
  value: { title: 'Tujuan uji', ids },
})
const progress = (p: Plan) => goalProgress(p.goals?.[date], agenda(p, date))
const hours = { start: 420, end: 1320 }
const week = Array.from({ length: 7 }, () => hours)
const queue = (p: Plan) => scheduled(p, Date.parse(date + 'T08:00:00+07:00'))
test('H1 · one goal per date, no duplicates, removal, independent progress and undo', () => {
  const original = { ...base, items: [...base.items, task(660, 675, 'D')] }
  const p = run(original, { planning: goal(['A', 'B', 'B']) })
  assert.deepEqual(queue(p), queue(original))
  assert.ok(apply(p, { planning: goal([]) }).error)
  assert.ok(apply(p, { date: tomorrow, planning: goal(['A']) }).error)
  const next = run(p, { date: tomorrow, planning: goal([]) })
  const done = run(run(next, { kind: 'toggle', id: 'A' }), { kind: 'toggle', id: 'B' })
  assert.deepEqual(progress(done), { done: 2, total: 2, achieved: true })
  assert.equal(stats(done.items).percent, 50)
  const undone = run(done, { kind: 'toggle', id: 'A' })
  assert.equal(progress(undone).achieved, false)
  assert.equal(progress(run(done, { planning: goal([], true) })).achieved, false)
  const more = run(done, { kind: 'save', value: task(710, 730, 'E'), supporting: true })
  assert.deepEqual(progress(more), { done: 2, total: 3, achieved: false })
  const removed = run(more, { kind: 'delete', id: more.items.at(-1)!.id })
  assert.deepEqual(progress(removed), progress(done))
  assert.ok(removed.goals?.[tomorrow])
  assert.equal(original.items.length, 4)
  assert.equal(progress(run(removed, { planning: { op: 'goal', editing: true, value: null } })).total, 0)
})
test('H1–2 · daily links survive a series split, star is local to one occurrence', () => {
  const initial = run(empty, { kind: 'save', value: a, weekdays: [0, 1, 2, 3, 4, 5, 6] })
  const id = agenda(initial, date)[0].id
  const tomorrowId = agenda(initial, tomorrow)[0].id
  const p = run(run(initial, { planning: goal([id]) }), { date: tomorrow, planning: goal([tomorrowId]) })
  const marked = run(p, { id, planning: { op: 'star', starred: true } })
  assert.ok(agenda(marked, date)[0].starred)
  assert.equal(agenda(marked, tomorrow)[0].starred, false)
  const updated = run(marked, {
    kind: 'save',
    id,
    value: { ...a, end: 590 },
    following: true,
    weekdays: [0, 1],
  })
  for (const day of [date, tomorrow]) assert.deepEqual(updated.goals?.[day].ids, [agenda(updated, day)[0].id])
  const gone = run(updated, { kind: 'delete', id: agenda(updated, date)[0].id, following: true })
  assert.deepEqual(gone.goals?.[tomorrow].ids, [])
})
test('H2 · a star on a future occurrence survives rescheduling the series', () => {
  const routine = run(empty, { kind: 'save', value: a, weekdays: [0, 1, 2] })
  const marked = run(routine, {
    date: tomorrow,
    id: agenda(routine, tomorrow)[0].id,
    planning: { op: 'star', starred: true },
  })
  const proposal = apply(marked, {
    kind: 'save',
    id: agenda(marked, date)[0].id,
    following: true,
    weekdays: [0, 1, 2],
    value: { ...a, start: 550 },
  })
  assert.equal(proposal.error, undefined)
  assert.equal(proposal.changes.filter((x) => x.important).length, 1)
  assert.deepEqual(
    [0, 1, 2].map((day) => !!agenda(proposal.plan, add(date, day))[0].starred),
    [false, true, false],
  )
  assert.equal(agenda(proposal.plan, tomorrow)[0].original.start, 540)
})
test('H2 · independent star, chained warnings, shortening, fixed and cancelled preview', () => {
  const p = run(base, { planning: goal(['A']) })
  const unmarked = run(p, { id: 'B', planning: { op: 'star', starred: false } })
  assert.deepEqual(p.goals, unmarked.goals)
  assert.deepEqual(queue(p), queue(unmarked))
  const extend: Partial<Input> = { kind: 'extend', id: 'A', extra: 20 }
  const shift = apply(p, { ...extend, resolve: 'shift' })
  assert.equal(shift.changes.filter((v) => v.important).length, 2)
  assert.match(shift.changes[1].important!, /Mundur 20/)
  assert.deepEqual(
    shift.changes.map((v) => v.after),
    ['09:00 – 10:20', '10:20 – 10:50', '10:50 – 11:20'],
  )
  const shorten = apply(p, { ...extend, resolve: 'shorten' })
  assert.equal(shorten.changes.filter((v) => v.important).length, 1)
  assert.match(shorten.changes[1].important!, /30 → 10/)
  assert.equal(
    apply(unmarked, { ...extend, resolve: 'shorten' }).changes.some((v) => v.important),
    false,
  )
  assert.ok(apply(unmarked, { ...extend, resolve: 'shift' }).changes.at(-1)?.important)
  assert.deepEqual(queue(p), queue(base))
  const locked = { ...p, items: [a, { ...b, fixed: true }, c] }
  for (const resolve of ['shift', 'shorten'] as const)
    assert.equal(apply(locked, { ...extend, resolve }).plan, locked)
  const manual = apply(locked, { ...extend, resolve: 'manual', manual: { B: { start: 660, end: 690 } } })
  assert.ok(manual.changes[1].important)
  assert.equal(agenda(manual.plan, date).at(-1)?.fixed, true)
  assert.ok(
    apply(p, { kind: 'save', id: 'B', value: { ...b, start: 605, starred: false } }).changes[0].important,
  )
})
test('H3 · weekly baseline, exception, restoration and prior dates', () => {
  const p = run(base, { planning: { op: 'hours', week, override: { start: 600, end: 1320 }, reserve: 60 } })
  assert.equal(hoursFor(p, date).start, 600)
  assert.equal(hoursFor(p, add(date, 7)).start, 420)
  const restored = run(p, { planning: { op: 'hours', override: null, reserve: 0 } })
  assert.deepEqual(hoursFor(restored, date), hours)
  assert.deepEqual(queue(base), queue(p))
  assert.ok(apply(p, { planning: { op: 'hours', override: { start: 600, end: 600 }, reserve: 0 } }).error)
  const later = perform(
    p,
    {
      date: tomorrow,
      key: randomUUID(),
      kind: 'plan',
      planning: {
        op: 'hours',
        override: null,
        reserve: 0,
        week: week.map(() => ({ start: 540, end: 1080 })),
      },
    },
    { date: tomorrow, minute: 0 },
  )
  assert.equal(hoursFor(later.plan, add(date, 7)).start, 540)
  assert.equal(hoursFor(later.plan, date).start, 600)
})
test('H3 · free time and reserve, union, both boundaries and actual intervals excluding pauses', () => {
  const tasks = [
    task(390, 435, 'A'),
    task(465, 720, 'B'),
    task(765, 900, 'C'),
    {
      ...task(945, 1410, 'D'),
      target: 445,
      segments: [
        { start: 1290, end: 1310 },
        { start: 1330, end: 1345 },
      ],
      activeMinutes: 35,
    },
  ]
  const plan = { reserves: { [date]: 60 } }
  const cap = capacity(plan, tasks, date, date, 1410)
  assert.deepEqual(cap.planned, { inside: 780, outside: 120 })
  assert.deepEqual(cap.actual, { inside: 20, outside: 15 })
  assert.equal(cap.free, 120)
  assert.equal(cap.available, 60)
  const more = capacity(
    plan,
    [...tasks, task(435, 450, 'E'), { ...task(0, 90, 'F'), manualMinutes: 30, activeMinutes: 30 }],
    date,
    date,
    1410,
  )
  assert.equal(more.free, 105)
  assert.equal(more.unplaced, 30)
  assert.deepEqual(more.actual, cap.actual)
  assert.equal(capacity(plan, [...tasks, tasks[0]], date, date, 1410).free, 120)
})
test('H4 · contiguous only, from current time, optional expansion and boundary slots', () => {
  const tasks = [
    { start: 930, end: 1000 },
    { start: 1045, end: 1305 },
  ]
  const within = findSlots(tasks, hours, 60, 900)
  assert.equal(within.longest, 45)
  assert.deepEqual(within.options, [])
  const expanded = findSlots(tasks, hours, 60, 900, true)
  assert.deepEqual(expanded.options, [{ start: 1320, end: 1380 }])
  assert.deepEqual(findSlots(tasks, hours, 45, 900).options, [{ start: 1000, end: 1045 }])
  assert.equal(findSlots(tasks, hours, 45, 900, true).options.length, 2)
  assert.deepEqual(findSlots([{ start: 420, end: 1290 }], hours, 120, 600, true).options, [
    { start: 1319, end: 1439 },
  ])
  assert.deepEqual(findSlots([], hours, 60, 1410, true).options, [])
})
test('H1 · work transactions preserve goals and hours across repeated progress changes', () => {
  const items = Array.from({ length: 10 }, (_, i) => ({
    ...task(i * 20, i * 20 + 15, String(i)),
    done: i === 3 || i === 4 ? undefined : i * 20 + 15,
  }))
  const marked = run({ items, rules: [] }, { planning: goal(['0', '1', '2', '3', '4']) })
  const p = run(marked, { planning: { op: 'hours', override: hours, reserve: 60 } })
  assert.deepEqual(progress(p), { done: 3, total: 5, achieved: false })
  assert.equal(stats(p.items).percent, 80)
  const completed = run(p, { kind: 'work', id: '3', work: { op: 'finish', active: 10 } })
  assert.equal(stats(completed.items).percent, 90)
  assert.equal(progress(completed).done, 4)
  const undo = run(completed, { kind: 'toggle', id: '3' })
  assert.deepEqual(undo.reserves, p.reserves)
  assert.deepEqual(progress(undo), progress(p))
})

test('timeline shares overlapping slots and avoids false gaps inside a longer block', () => {
  const slots = [
    { start: 540, end: 600 },
    { start: 545, end: 555 },
    { start: 555, end: 590 },
    { start: 600, end: 630 },
  ]
  assert.deepEqual(timelineLanes(slots), [
    { column: 0, count: 2 },
    { column: 1, count: 2 },
    { column: 1, count: 2 },
    { column: 0, count: 1 },
  ])
  assert.deepEqual(gaps(slots, { start: 540, end: 660 }), [{ start: 630, end: 660 }])
})
