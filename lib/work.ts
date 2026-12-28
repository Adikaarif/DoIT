import { z } from 'zod'
import type { Task } from './planner'
import { time, range } from './time'

const minute = z.number().int().min(0).max(1439)
const span = z.object({ start: minute, end: minute })
export const workAction = z.object({
  op: z.enum(['start', 'pause', 'finish', 'snooze', 'skip', 'continue', 'ack', 'correct', 'undo']),
  start: minute.optional(),
  end: minute.optional(),
  active: minute.optional(),
  breaks: z.array(span).max(720).optional(),
  delay: z.union([z.literal(5), z.literal(10), z.literal(15)]).optional(),
  switch: z.enum(['pause', 'finish', 'move']).optional(),
  move: span.optional(),
  resume: z.enum(['keep', 'add', 'custom']).optional(),
  early: z.boolean().optional(),
  correction: z.uuid().optional(),
})
type Span = z.infer<typeof span>
type Actual = {
  actualStart?: number
  actualEnd?: number
  activeMinutes?: number
  segments?: Span[]
  manualMinutes?: number
}
type Correction = { id: string; at: number; date: string; before: Actual; after: Actual; undo?: string }
export type Work = Actual & {
  running?: number
  confirmedThrough?: number
  skipped?: number
  snooze?: number
  acknowledged?: number
  initialTarget?: number
  corrections?: Correction[]
  reportedDate?: string
  reopened?: { at: number; done: number; actual: Actual; correctionCount: number }[]
}
export const initialTarget = (t: Task) => t.initialTarget ?? t.target ?? t.original.end - t.original.start
export const target = (t: Task) => t.target ?? initialTarget(t)
export const paused = (t: Task) =>
  t.running == null && t.actualStart != null && t.done == null && t.stopped == null
export const lastStop = (t: Task) => t.segments?.at(-1)?.end ?? t.actualStart ?? 0
export function elapsed(t: Task, now: number) {
  const limit = Math.max(t.confirmedThrough ?? 0, t.end, t.running ?? 0)
  const extra = t.running == null ? 0 : Math.max(0, now - limit)
  const active = (t.activeMinutes ?? 0) + (t.running == null ? 0 : Math.max(0, now - extra - t.running))
  return {
    active,
    extra,
    remaining: Math.max(0, target(t) - active),
    pause: paused(t) ? Math.max(0, now - lastStop(t)) : 0,
  }
}
export const reached = (t: Task, now: number) =>
  t.goal === 'duration' &&
  t.running != null &&
  now < t.end &&
  t.acknowledged !== target(t) &&
  elapsed(t, now).remaining === 0
export const percent = (n: number, total: number) =>
  total ? ((100 * n) / total).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + '%' : '—'
export function punctual(tasks: Task[], today: string, minute: number, original: boolean) {
  let count = 0,
    onTime = 0
  for (const t of tasks) {
    const end = original ? t.original.end : t.end
    if (t.done != null) {
      if (t.actualEnd == null) continue
      if (t.actualEnd <= end) onTime++
    } else if (t.date > today || (t.date === today && minute <= end)) continue
    count++
  }
  return { count, onTime }
}
export function breaksOf(t: Actual) {
  const list: Span[] = []
  if (t.actualStart == null || !t.segments) return list
  let start = t.actualStart
  for (const s of t.segments) {
    if (s.start > start) list.push({ start, end: s.start })
    start = s.end
  }
  if (t.actualEnd != null && start < t.actualEnd) list.push({ start, end: t.actualEnd })
  return list
}
export function actual(t: Actual): Actual {
  const { actualStart, actualEnd, activeMinutes, segments, manualMinutes } = t
  return { actualStart, actualEnd, activeMinutes, segments, manualMinutes }
}
export function summary(t: Actual) {
  return (
    (t.actualStart == null ? '—' : time(t.actualStart)) +
    ' – ' +
    (t.actualEnd == null ? '—' : time(t.actualEnd)) +
    ' · ' +
    (t.activeMinutes == null ? 'Belum diketahui' : t.activeMinutes + ' m') +
    (t.manualMinutes != null
      ? ' manual'
      : breaksOf(t)
          .map((b) => ' · Jeda ' + range(b))
          .join(''))
  )
}
export function undoable(t: Task) {
  const log = (t.corrections ?? []).slice(t.reopened?.at(-1)?.correctionCount ?? 0)
  return log.filter((c) => !c.undo && !log.some((r) => r.undo === c.id)).at(-1)
}
type Action = z.infer<typeof workAction>
function measured(w: Action, t: Task, at: number): Actual {
  const { start, end, active } = w
  if (end != null && end > at) throw Error('Jam selesai belum tiba.')
  if (start == null) {
    if (w.breaks?.length) throw Error('Isi kedua jam untuk mencatat jeda.')
    const prior = actual(t)
    const finish = end ?? prior.actualEnd
    if (finish != null && prior.actualStart != null && finish < prior.actualStart)
      throw Error('Periksa jam selesai.')
    if ((active ?? prior.activeMinutes ?? 0) > (finish ?? at) - (prior.actualStart ?? 0))
      throw Error('Durasi aktif melebihi rentang aktual.')
    if (end != null && prior.segments?.length && end !== prior.actualEnd)
      throw Error('Gunakan koreksi detail untuk mengubah jam sesi.')
    return {
      ...prior,
      actualEnd: finish,
      ...(active != null ? { activeMinutes: active, manualMinutes: active } : {}),
    }
  }
  if (end == null || end <= start) throw Error('Jam selesai harus setelah mulai.')
  const segments: Span[] = []
  let cursor = start
  for (const b of [...(w.breaks ?? [])].sort((a, b) => a.start - b.start)) {
    if (b.start < cursor || b.end <= b.start || b.end > end)
      throw Error('Periksa rentang jeda. Jeda tidak boleh bertumpuk atau di luar sesi.')
    if (b.start > cursor) segments.push({ start: cursor, end: b.start })
    cursor = b.end
  }
  if (cursor < end) segments.push({ start: cursor, end })
  return {
    actualStart: start,
    actualEnd: end,
    segments,
    activeMinutes: sum(segments),
    manualMinutes: undefined,
  }
}
const sum = (spans: Span[]) => spans.reduce((n, s) => n + s.end - s.start, 0)
export function suspend(t: Task, at: number): Task {
  if (t.running == null) return t
  if (at < t.running) throw Error('Waktu akhir mendahului mulai. Gunakan jam yang sesuai.')
  const segments = [...(t.segments ?? []), { start: t.running, end: at }]
  return { ...t, segments, running: undefined, confirmedThrough: undefined, activeMinutes: sum(segments) }
}
export function record(t: Task, w: Action, now: { date: string; minute: number }, id: string): Task {
  const at = t.date < now.date ? 1439 : now.minute
  if (t.date > now.date) throw Error('Tugas ini belum tiba harinya.')
  if (w.op === 'correct' || w.op === 'undo') {
    if (t.done == null && t.stopped == null) throw Error('Konfirmasi sesi terlebih dahulu.')
    const undo = w.op === 'undo' ? undoable(t) : undefined
    if (w.op === 'undo' && (!undo || w.correction !== undo.id))
      throw Error('Batalkan koreksi terakhir dahulu.')
    const before = actual(t)
    const after = undo ? undo.before : measured(w, t, at)
    if (summary(before) === summary(after)) throw Error('Belum ada perubahan waktu.')
    if (t.corrections?.some((c) => c.id === id)) throw Error('Koreksi sudah disimpan.')
    const event = { id, date: now.date, at: now.minute, before, after, undo: undo?.id }
    return { ...t, ...actual(after), corrections: [...(t.corrections ?? []), event] }
  }
  if (t.done != null || t.stopped != null || t.skipped != null) throw Error('Tugas sudah ditutup.')
  if (t.date < now.date && w.op !== 'finish') throw Error('Konfirmasi jam selesai untuk tanggal tugas.')
  switch (w.op) {
    case 'skip':
    case 'snooze':
      if (t.actualStart != null) throw Error('Tugas sudah dimulai.')
      if (w.op === 'skip') return { ...t, skipped: at, snooze: undefined }
      if (!w.delay || at < t.start || at + w.delay >= t.end)
        throw Error('Pilih pengingat sebelum tugas berakhir.')
      return { ...t, snooze: at + w.delay }
    case 'start': {
      const start = w.start ?? at
      if (t.running != null || start > at || start < lastStop(t) || start >= t.end || at >= t.end)
        throw Error('Periksa jam mulai dan batas jadwal.')
      return { ...t, running: start, actualStart: t.actualStart ?? start, snooze: undefined }
    }
    case 'continue':
      if (t.running == null || at < t.end) throw Error('Timer belum melewati batas.')
      return { ...t, confirmedThrough: at }
    case 'ack':
      if (!reached(t, at)) throw Error('Target belum tercapai.')
      return { ...t, acknowledged: target(t) }
    case 'pause':
      if (t.running == null) throw Error('Timer tidak berjalan.')
      return suspend(t, at)
    case 'finish': {
      const end = w.end ?? at
      if (end > at || (t.date < now.date && w.end == null && t.actualStart != null))
        throw Error('Konfirmasi jam selesai pada tanggal tugas.')
      let result: Task
      if (t.actualStart != null) {
        if (end < t.actualStart) throw Error('Selesai tidak boleh sebelum mulai.')
        const all = suspend(t, at)
        const segments = (all.segments ?? [])
          .filter((s) => s.start <= end)
          .map((s) => ({ ...s, end: Math.min(end, s.end) }))
        result = { ...all, segments, actualEnd: end, activeMinutes: sum(segments) }
      } else result = { ...t, ...measured(w, t, at) }
      if (
        result.goal === 'duration' &&
        result.activeMinutes != null &&
        result.activeMinutes < target(t) &&
        !w.early
      )
        throw Error('Konfirmasi penyelesaian sebelum target durasi tercapai.')
      return { ...result, done: now.minute, reportedDate: now.date, snooze: undefined }
    }
  }
}
export function checkWork(items: Task[]) {
  if (items.filter((t) => t.running != null).length > 1)
    throw Error('Jeda atau selesaikan timer lain terlebih dahulu.')
  const spans = items
    .filter((t) => !t.removed)
    .flatMap((t) =>
      [...(t.segments ?? []), ...(t.running == null ? [] : [{ start: t.running, end: 1440 }])]
        .filter((s) => s.start < s.end)
        .map((s) => ({ ...s, date: t.date })),
    )
  spans.sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start)
  if (spans.some((s, i) => i > 0 && s.date === spans[i - 1].date && s.start < spans[i - 1].end))
    throw Error('Waktu kerja aktif bertumpuk dengan sesi lain.')
}
