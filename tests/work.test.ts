import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { agenda, perform, stats, type Input, type Plan, type Task } from '../lib/planner'
import { elapsed, initialTarget, percent, punctual, reached, target, undoable, breaksOf } from '../lib/work'
import { scheduled } from '../lib/reminders'

const date = '2026-12-28'
const task: Task = {
  date,
  id: 'one',
  title: 'Latihan',
  icon: 0,
  fixed: false,
  start: 540,
  end: 600,
  original: { start: 540, end: 600 },
  history: [],
}
const second: Task = { ...task, id: 'two', start: 600, end: 660, original: { start: 600, end: 660 } }
const p = (...items: Task[]): Plan => ({ items, rules: [] })
const attempt = (plan: Plan, minute: number, work: Input['work'], more: Partial<Input> = {}) =>
  perform(plan, { date, key: randomUUID(), kind: 'work', work, id: task.id, ...more }, { date, minute })
const run = (...args: Parameters<typeof attempt>) => {
  const out = attempt(...args)
  assert.ok(!out.error, out.error)
  return out.plan
}
const first = (plan: Plan) => agenda(plan, date).find((t) => t.id === 'one')!
const started = run(p(task), 540, { op: 'start' })
const both = run(p(task, second), 540, { op: 'start' })

test('AC20–24 · explicit provisional confirmation, rescheduling and original deadline', () => {
  const extension = attempt(started, 603, undefined, { kind: 'extend', extra: 15 })
  assert.equal(first(extension.plan).end, 618)
  assert.equal(first(started).end, 600)
  assert.ok(extension.changes.some((c) => c.after.includes('63 m aktif')))
  assert.deepEqual(
    scheduled(extension.plan, Date.parse(date + 'T10:03:00+07:00')).map((j) => j.target.toISOString()),
    ['2026-12-28T03:13:00.000Z'],
  )
  const moved = run(started, 603, undefined, { kind: 'move', value: { ...task, start: 630, end: 660 } })
  const again = run(moved, 610, undefined, { kind: 'move', value: { ...task, start: 690, end: 720 } })
  assert.equal(scheduled(again, Date.parse(date + 'T10:10:00+07:00')).length, 3)
  const working = run(again, 690, { op: 'start' })
  const done = run(working, 710, { op: 'finish' })
  assert.equal(first(done).history.length, 2)
  assert.equal(first(done).activeMinutes, 83)
  assert.equal(punctual(done.items, date, 710, true).onTime, 0)
  assert.equal(punctual(done.items, date, 710, false).onTime, 1)
  assert.equal(scheduled(done, Date.parse(date + 'T11:50:00+07:00')).length, 0)
  const stopped = run(both, 605, undefined, { kind: 'stop' })
  assert.equal(first(stopped).running, undefined)
  assert.equal(stats(stopped.items).done, 0)
})
test('AC48–50 · distinct report time, yesterday, two of four and empty day', () => {
  const list = [
    ...p(task, second).items,
    { ...second, id: 'third', start: 770, end: 820, original: { start: 770, end: 820 } },
    { ...second, id: 'fourth', start: 845, end: 930, original: { start: 845, end: 930 } },
  ]
  const one = run(p(...list), 620, { op: 'finish', start: 541, end: 599 })
  const two = run(one, 690, { op: 'finish', start: 603, end: 662 }, { id: second.id })
  assert.equal(stats(two.items).percent, 50)
  assert.equal(first(two).done, 620)
  assert.equal(first(two).actualEnd, 599)
  assert.deepEqual(punctual(two.items, date, 690, true), { count: 2, onTime: 1 })
  assert.equal(stats(agenda(two, '2026-12-29')).percent, 0)
  const corrected = perform(
    two,
    { kind: 'work', date, id: 'two', key: randomUUID(), work: { op: 'correct', start: 603, end: 660 } },
    { date: '2026-12-29', minute: 20 },
  )
  assert.equal(corrected.error, undefined)
  assert.equal(punctual(corrected.plan.items, date, 690, true).onTime, 2)
  assert.equal(stats(corrected.plan.items).done, 2)
})

test('W1 · no automatic timer, snooze, skip and actual start', () => {
  for (const delay of [5, 10, 15] as const) {
    const plan = run(p(task), 540, { op: 'snooze', delay })
    assert.equal(first(plan).actualStart, undefined)
    assert.equal(first(plan).start, 540)
    assert.equal(
      +scheduled(plan, Date.parse(date + 'T09:00:00+07:00'))[0].target,
      Date.parse(date + 'T09:00:00+07:00') + delay * 60000,
    )
  }
  const start = run(p(task), 550, { op: 'start', start: 545 })
  assert.equal(elapsed(first(start), 550).active, 5)
  assert.ok(attempt(p(task), 550, { op: 'start', start: 551 }).error)
  const skip = run(p(task), 540, { op: 'skip' })
  assert.equal(stats(skip.items).done, 0)
  assert.equal(scheduled(skip, Date.parse(date + 'T09:00:00+07:00')).length, 0)
})
test('W2 · only latest break extends, preview atomic, fixed conflicts protected', () => {
  const paused = run(started, 560, { op: 'pause' })
  assert.deepEqual(elapsed(first(paused), 575), { pause: 15, active: 20, remaining: 40, extra: 0 })
  assert.equal(first(run(paused, 575, { op: 'start' })).end, 600)
  assert.equal(first(run(paused, 575, { op: 'start', resume: 'custom' }, { extra: 30 })).end, 605)
  const plus = run(paused, 575, { op: 'start', resume: 'add' })
  assert.equal(first(plus).end, 615)
  const again = run(run(plus, 580, { op: 'pause' }), 585, { op: 'start', resume: 'add' })
  assert.equal(first(again).end, 620)
  assert.equal(first(again).original.end, 600)
  const blocked = p(first(paused), { ...second, fixed: true })
  const conflict = attempt(blocked, 575, { op: 'start', resume: 'add' }, { resolve: 'shift' })
  assert.equal(conflict.plan, blocked)
  assert.equal(conflict.conflicts.length, 1)
})
test('W2 · transfer once with explicit choice, no hidden partial changes', () => {
  const id = second.id
  assert.ok(attempt(both, 580, { op: 'start' }, { id }).error)
  for (const choice of ['pause', 'finish', 'move'] as const) {
    const next = run(both, 580, { op: 'start', switch: choice, move: { start: 670, end: 720 } }, { id })
    assert.equal(first(next).activeMinutes, 40)
    assert.equal(first(next).done, choice === 'finish' ? 580 : undefined)
    assert.equal(first(next).start, choice === 'move' ? 670 : 540)
    assert.deepEqual(
      next.items.filter((t) => t.running != null).map((t) => t.id),
      [id],
    )
  }
  assert.ok(attempt(both, 610, { op: 'start', switch: 'pause' }, { id }).error)
  assert.equal(first(both).running, 540)
})
test('W3 · provisional time, confirmation, quick and detailed correction, undo', () => {
  assert.deepEqual(elapsed(first(started), 690), { active: 60, extra: 90, pause: 0, remaining: 0 })
  assert.equal(elapsed(first(run(started, 690, { op: 'continue' })), 690).active, 150)
  const done = run(started, 690, { op: 'finish', end: 615 })
  assert.equal(first(done).activeMinutes, 75)
  assert.equal(first(done).done, 690)
  const quick = run(done, 690, { op: 'correct', active: 60 })
  assert.equal(first(quick).activeMinutes, 60)
  assert.deepEqual(breaksOf(first(quick)), [])
  const detail = run(quick, 690, { op: 'correct', start: 540, end: 600, breaks: [{ start: 570, end: 585 }] })
  assert.equal(first(detail).activeMinutes, 45)
  assert.equal(breaksOf(first(detail)).length, 1)
  assert.ok(
    attempt(detail, 690, {
      op: 'correct',
      start: 540,
      end: 600,
      breaks: [
        { start: 555, end: 570 },
        { start: 560, end: 580 },
      ],
    }).error,
  )
  const undo = (a: Plan) => run(a, 700, { op: 'undo', correction: undoable(first(a))!.id })
  const original = undo(undo(detail))
  assert.equal(first(original).activeMinutes, 75)
  assert.equal(first(original).corrections?.length, 4)
  assert.equal(stats(original.items).done, 1)
  assert.ok(attempt(p(first(done), second), 690, { op: 'finish', start: 600, end: 659 }, { id: 'two' }).error)
})
test('W4 · independently assessed deadlines, confirmed only, stopped overdue and future', () => {
  const four = Array.from({ length: 4 }, (_, i) => ({ ...task, id: String(i), done: 590, actualEnd: 590 }))
  const current = { ...task, end: 630 }
  const score = (t: Task, min = 610) =>
    [true, false].map((old) =>
      punctual(
        [...four, t, { ...second, start: 700, end: 800, original: { start: 700, end: 800 } }],
        date,
        min,
        old,
      ),
    )
  assert.deepEqual(score(current), [
    { count: 5, onTime: 4 },
    { count: 4, onTime: 4 },
  ])
  assert.equal(score(current, 630)[1].count, 4)
  assert.equal(score(current, 631)[1].count, 5)
  const done = run(p(current), 620, { op: 'finish', end: 620 })
  assert.deepEqual(score(first(done)), [
    { count: 5, onTime: 4 },
    { count: 5, onTime: 5 },
  ])
  const changed = run(done, 620, { op: 'correct', end: 600 })
  assert.equal(score(first(changed))[0].onTime, 5)
  const back = run(changed, 620, { op: 'undo', correction: undoable(first(changed))!.id })
  assert.equal(score(first(back))[0].onTime, 4)
  assert.equal(percent(4, 7), '57,1%')
})
test('W5 · defaults, custom and repeated target extension', () => {
  const base = p({ ...task, target: 45 })
  const extend = (plan: Plan, at: number, newTarget?: number) =>
    run(plan, at, undefined, { kind: 'extend', extra: 15, newTarget })
  assert.equal(target(task), 60)
  assert.equal(target(first(extend(base, 600))), 45)
  assert.equal(target(first(extend(base, 600, 60))), 60)
  const twice = first(extend(extend(base, 600, 50), 615))
  assert.equal(target(twice), 50)
  assert.equal(initialTarget(twice), 45)
  assert.ok(attempt(base, 600, undefined, { kind: 'extend', extra: 15, newTarget: 80 }).error)
})
test('W6 · early confirmation, threshold once, overtime retained', () => {
  const plan = run(p({ ...task, end: 660, goal: 'duration', target: 60 }), 540, { op: 'start' })
  assert.ok(attempt(plan, 585, { op: 'finish' }).error)
  const early = first(run(plan, 585, { op: 'finish', early: true }))
  assert.equal(percent(early.activeMinutes!, target(early)), '75%')
  assert.ok(reached(first(plan), 600))
  const ack = run(plan, 600, { op: 'ack' })
  assert.equal(reached(first(ack), 601), false)
  assert.equal(first(ack).running, 540)
  assert.equal(first(run(ack, 605, { op: 'finish' })).activeMinutes, 65)
})
test('W7 · missing duration is not zero, corrections add no completion', () => {
  const full = run(p(task), 620, { op: 'finish', start: 430, end: 475 })
  assert.equal(first(full).activeMinutes, 45)
  for (const active of [undefined, 45]) {
    const done = run(p(task), 620, { op: 'finish', active })
    assert.equal(first(done).activeMinutes, active)
    assert.equal(punctual(done.items, date, 900, false).count, 0)
    const updated = run(done, 650, { op: 'correct', end: 475, active: 45 })
    assert.equal(punctual(updated.items, date, 900, true).onTime, 1)
    assert.equal(stats(updated.items).done, 1)
  }
})
