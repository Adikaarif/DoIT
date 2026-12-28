import { agenda, stats, type Plan, type Task } from './planner'
import { add, weekday } from './time'
import { punctual, initialTarget, target } from './work'
import { incidents, durationHistory } from './insights'

export type Period = 'day' | 'week' | 'month'
export type Window = { from: string; to: string; minute: number }
const month = (date: string) => date.slice(0, 7) + '-01'
export function bounds(date: string, period: Period) {
  const from = period === 'month' ? month(date) : period === 'week' ? add(date, -weekday(date)) : date
  const to = period === 'month' ? add(month(add(from, 32)), -1) : period === 'week' ? add(from, 6) : from
  return { from, to, minute: 1440 }
}
export function windows(date: string, period: Period, today: string, minute: number) {
  const current = bounds(date, period)
  const full = bounds(add(current.from, -1), period)
  const previous = { ...full }
  if (current.from <= today && today <= current.to) {
    current.to = today
    current.minute = minute
    const parallel =
      period === 'month'
        ? previous.from.slice(0, 8) + today.slice(-2)
        : period === 'week'
          ? add(today, -7)
          : add(today, -1)
    if (parallel <= full.to) {
      previous.to = parallel
      previous.minute = minute
    }
  }
  return { current, previous, full }
}

function asOf(t: Task, minute: number) {
  const history = t.history.filter((h) => (h.date && h.date < t.date) || h.at <= minute)
  const slot =
    history.length === t.history.length
      ? { start: t.start, end: t.end }
      : (history.at(-1)?.after ?? t.original)
  const reopened = t.reopened?.find((r) => r.at > minute)
  const result = reopened
    ? {
        ...t,
        ...reopened.actual,
        actualEnd: reopened.actual.actualEnd,
        activeMinutes: reopened.actual.activeMinutes,
        done: reopened.done,
      }
    : t
  const done =
    result.done != null &&
    (result.actualEnd ?? (t.reportedDate && t.reportedDate > t.date ? 1440 : result.done)) <= minute
  return {
    ...result,
    ...slot,
    history,
    done: done ? result.done : undefined,
    actualEnd: done ? result.actualEnd : undefined,
    stopped: t.stopped != null && t.stopped <= minute ? t.stopped : undefined,
    skipped: t.skipped != null && t.skipped <= minute ? t.skipped : undefined,
  }
}

function dayAt(plan: Plan, date: string, minute: number, today: string) {
  let tasks = agenda(plan, date)
  let goal = plan.goals?.[date]?.ids ?? null
  if (minute < 1440) {
    for (const edit of [...(plan.membership?.[date] ?? [])].reverse()) {
      if (edit.at <= minute) break
      tasks = tasks.filter((t) => !edit.added.includes(t.id)).concat(edit.removed)
      goal = edit.goal
    }
    tasks = tasks.map((t) => asOf(t, minute))
  }
  const accomplished = !!goal?.length && goal.every((id) => tasks.some((t) => t.id === id && t.done != null))
  return {
    date,
    tasks,
    goal: !!goal,
    accomplished,
    original: punctual(tasks, date > today ? today : date, minute, true),
    latest: punctual(tasks, date > today ? today : date, minute, false),
  }
}

export function summarize(plan: Plan, window: Window, today = window.to) {
  const days: ReturnType<typeof dayAt>[] = []
  for (let date = window.from; date <= window.to; date = add(date, 1)) {
    days.push(dayAt(plan, date, date === window.to ? window.minute : 1440, today))
  }
  const tasks = days.flatMap((d) => d.tasks)
  const totals = stats(tasks)
  const duration = tasks.filter((t) => t.done != null && t.activeMinutes != null)
  const timed = duration.filter((t) => t.goal === 'duration')
  const results = duration.filter((t) => t.goal !== 'duration')
  const goals = days.filter((d) => d.goal).length
  const scores = (kind: 'original' | 'latest') =>
    days.reduce((s, d) => ({ onTime: s.onTime + d[kind].onTime, count: s.count + d[kind].count }), {
      onTime: 0,
      count: 0,
    })
  return {
    window,
    days,
    tasks,
    ...totals,
    original: scores('original'),
    latest: scores('latest'),
    goals,
    achieved: days.filter((d) => d.accomplished).length,
    skipped: tasks.filter((t) => t.skipped != null).length,
    unknown: tasks.filter((t) => t.done != null && t.actualEnd == null).length,
    measured: duration.length,
    active: duration.reduce((sum, t) => sum + t.activeMinutes!, 0),
    timed: timed.reduce((s, t) => s + t.activeMinutes!, 0),
    target: timed.reduce((s, t) => s + target(t), 0),
    estimateGap: results.length
      ? results.reduce((s, t) => s + t.activeMinutes! - initialTarget(t), 0) / results.length
      : null,
  }
}
export type Summary = ReturnType<typeof summarize>
export function reportFor(plan: Plan, date: string, period: Period, today: string, minute: number) {
  const spans = windows(date, period, today, minute)
  const current = summarize(plan, spans.current, today)
  const previous = summarize(plan, spans.previous, today)
  const full = spans.current.minute < 1440 ? summarize(plan, spans.full) : undefined
  const events = current.tasks.flatMap((t) => incidents(t, today, minute))
  const until = current.window.to > today ? today : current.window.to
  const suggestions = durationHistory(plan, until, until === today ? minute : 1440).groups(
    current.tasks.filter((t) => !t.sample),
  )
  return { current, previous, full, events, suggestions }
}
export function delta(a: number, b: number, baseA?: number, baseB?: number) {
  if (baseA == null || baseB == null) return a - b
  if (!baseA || !baseB) return null
  return 100 * (a / baseA - b / baseB)
}
