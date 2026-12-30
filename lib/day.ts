import { z } from 'zod'
import type { Task } from './planner'
import { weekday } from './time'
import { elapsed } from './work'
import { causes } from './insights'

const minute = z.number().int().min(0).max(1439)
const hours = z.object({ start: minute, end: minute }).refine((s) => s.start < s.end)
export type Span = z.infer<typeof hours>
const goal = z.object({
  title: z.string().trim().min(1).max(120),
  ids: z.array(z.string().min(1).max(90)).max(1440),
})
export type Goal = z.infer<typeof goal>
const note = z.string().trim().max(500)
const observation = z
  .object({
    start: note,
    ending: note,
    friction: note,
    action: note,
  })
  .refine((value) => Object.values(value).some(Boolean))
export type Observation = z.infer<typeof observation>
export const planning = z.discriminatedUnion('op', [
  z.object({ op: z.literal('journal'), from: z.iso.date(), value: observation.nullable() }),
  z.object({
    op: z.literal('reason'),
    event: z.string().max(30),
    cause: z.enum(causes).optional(),
    note: z.string().trim().max(500).optional(),
  }),
  z.object({ op: z.literal('goal'), value: goal.nullable(), editing: z.boolean() }),
  z.object({
    op: z.literal('hours'),
    week: z.array(hours).length(7).optional(),
    override: hours.nullable(),
    reserve: minute,
  }),
  z.object({ op: z.literal('star'), starred: z.boolean() }),
])
export type Planning = z.infer<typeof planning>
export type DayData = {
  practice?: { from: string; entries: Record<string, Observation> }
  goals?: Record<string, Goal>
  weeks?: { from: string; hours: Span[] }[]
  overrides?: Record<string, Span>
  reserves?: Record<string, number>
}
const defaults = Array.from({ length: 7 }, () => ({ start: 420, end: 1320 }))
export const weekFor = (p: DayData, date: string) =>
  p.weeks?.findLast((w) => w.from <= date)?.hours ?? defaults
export const hoursFor = (p: DayData, date: string) => p.overrides?.[date] ?? weekFor(p, date)[weekday(date)]
export function setHours(
  p: DayData,
  change: Extract<Planning, { op: 'hours' }>,
  date: string,
  today: string,
) {
  if (change.week)
    p.weeks = [...(p.weeks ?? []).filter((w) => w.from < today), { from: today, hours: change.week }]
  p.overrides = { ...p.overrides }
  if (change.override) p.overrides[date] = change.override
  else delete p.overrides[date]
  p.reserves = { ...p.reserves }
  if (change.reserve) p.reserves[date] = change.reserve
  else delete p.reserves[date]
}
export function goalProgress(g: Goal | undefined, tasks: Task[]) {
  const linked = tasks.filter((t) => g?.ids.includes(t.id))
  const done = linked.filter((t) => t.done != null).length
  return { done, total: linked.length, achieved: linked.length > 0 && done === linked.length }
}
export const lengthOf = (s: Span) => s.end - s.start
function union(spans: Span[]) {
  const result: Span[] = []
  for (const { start, end } of [...spans].sort((a, b) => a.start - b.start)) {
    if (end <= start) continue
    const last = result.at(-1)
    if (last && start <= last.end) last.end = Math.max(last.end, end)
    else result.push({ start, end })
  }
  return result
}
function split(spans: Span[], hours: Span) {
  let inside = 0,
    outside = 0
  for (const s of union(spans)) {
    const overlap = Math.max(0, Math.min(s.end, hours.end) - Math.max(s.start, hours.start))
    inside += overlap
    outside += lengthOf(s) - overlap
  }
  return { inside, outside }
}
export function capacity(p: DayData, tasks: Task[], date: string, today: string, minute: number) {
  const hours = hoursFor(p, date)
  const planned = split(tasks, hours)
  const free = lengthOf(hours) - planned.inside
  const reserve = p.reserves?.[date] ?? 0
  const recorded: Span[] = []
  let unplaced = 0,
    missing = 0
  for (const t of tasks) {
    if (t.manualMinutes != null || (!t.segments && t.activeMinutes != null)) {
      unplaced += t.activeMinutes ?? 0
    } else recorded.push(...(t.segments ?? []))
    if (t.running != null) {
      const now = date < today ? 1439 : minute
      recorded.push({ start: t.running, end: now - elapsed(t, now).extra })
    } else if (t.done != null && t.activeMinutes == null) missing++
  }
  return {
    hours,
    planned,
    free,
    reserve,
    available: Math.max(0, free - reserve),
    actual: split(recorded, hours),
    unplaced,
    missing,
  }
}
// Input is the agenda sorted by start time. Each connected group shares its available width.
export function timelineLanes(tasks: Span[]) {
  const lanes = tasks.map(() => ({ column: 0, count: 1 }))
  let first = 0
  while (first < tasks.length) {
    const ends: number[] = []
    let last = first
    let until = tasks[first].end
    while (last === first || (last < tasks.length && tasks[last].start < until)) {
      const task = tasks[last]
      const free = ends.findIndex((end) => end <= task.start)
      const column = free < 0 ? ends.length : free
      ends[column] = task.end
      lanes[last++].column = column
      until = Math.max(until, task.end)
    }
    for (let i = first; i < last; i++) lanes[i].count = ends.length
    first = last
  }
  return lanes
}

export function gaps(occupied: Span[], bounds: Span) {
  const result: Span[] = []
  let cursor = bounds.start
  for (const slot of occupied) {
    if (cursor >= bounds.end) break
    if (slot.start > cursor) result.push({ start: cursor, end: Math.min(slot.start, bounds.end) })
    cursor = Math.max(cursor, slot.end)
  }
  if (cursor < bounds.end) result.push({ start: cursor, end: bounds.end })
  return result
}
// One suggestion per uninterrupted gap. Expanding also considers gaps crossing a boundary.
export function findSlots(tasks: Span[], hours: Span, duration: number, from: number, expanded = false) {
  const occupied = union(tasks)
  const within = gaps(occupied, { start: Math.max(from, hours.start), end: hours.end })
  const longest = within.reduce((best, gap) => (lengthOf(gap) > best ? lengthOf(gap) : best), 0)
  const options: Span[] = []
  const offer = (start: number, end: number) => {
    if (duration > 0 && start + duration <= end && !options.some((s) => s.start === start))
      options.push({ start, end: start + duration })
  }
  for (const gap of within) offer(gap.start, gap.end)
  if (expanded) {
    for (const gap of gaps(occupied, { start: from, end: 1439 })) {
      if (gap.start < hours.start) offer(gap.start, gap.end)
      if (gap.end > hours.end) offer(Math.max(gap.start, Math.min(hours.end, gap.end - duration)), gap.end)
    }
  }
  return { options, longest }
}
export function starWarning(old: Task | undefined, next: Span & { starred?: boolean }) {
  if (!old || !(old.starred || next.starred)) return
  const shift = next.start - old.start
  const delta = lengthOf(next) - lengthOf(old)
  if (!shift && !delta) return
  return [
    shift ? (shift > 0 ? 'Mundur ' : 'Maju ') + Math.abs(shift) + ' menit' : '',
    delta ? 'Durasi ' + lengthOf(old) + ' → ' + lengthOf(next) + ' menit' : '',
  ]
    .filter(Boolean)
    .join(' · ')
}
