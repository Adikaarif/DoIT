import { z } from 'zod'
import { planning, setHours, starWarning, lengthOf, type DayData } from './day'
import { incidents, type Reason } from './insights'
import {
  actual,
  checkWork,
  elapsed,
  initialTarget,
  record,
  summary,
  suspend,
  target,
  workAction,
  type Work,
} from './work'
import { add, clock, weekday, range, time, days, shortDate } from './time'

const minute = z.number().int().min(0).max(1439)
const fields = z.object({
  title: z.string().trim().min(1).max(120),
  start: minute,
  end: minute,
  fixed: z.boolean(),
  starred: z.boolean().optional(),
  icon: z.number().int().min(0).max(7),
  goal: z.enum(['result', 'duration']).optional(),
  target: z.number().int().min(1).max(1439).optional(),
})
const slot = fields.pick({ start: true, end: true })
export const command = z.object({
  date: z.iso.date(),
  id: z.string().max(90).optional(),
  key: z.uuid(),
  kind: z.enum(['save', 'delete', 'toggle', 'stop', 'extend', 'move', 'clear', 'work', 'plan']),
  planning: planning.optional(),
  supporting: z.boolean().optional(),
  work: workAction.optional(),
  newTarget: minute.min(1).optional(),
  value: fields.optional(),
  weekdays: z.array(z.number().int().min(0).max(6)).max(7).default([]),
  following: z.boolean().default(false),
  extra: z.number().int().positive().max(1440).optional(),
  resolve: z.enum(['shift', 'shorten', 'manual']).optional(),
  manual: z.record(z.string().max(90), slot).optional(),
})
export type Input = z.input<typeof command>
export type Fields = z.infer<typeof fields>
type Slot = Pick<Fields, 'start' | 'end'>
type Change = {
  action: 'Diperpanjang' | 'Dijadwalkan ulang'
  at: number
  date?: string
  before: Slot
  after: Slot
}
export type Task = Fields &
  Work & {
    id: string
    date: string
    original: Slot
    history: Change[]
    reasons?: Record<string, Reason>
    // Minutes since midnight WIB. The 0.7 checkbox only records the report time.
    done?: number
    stopped?: number
    removed?: boolean
    rule?: string
    sample?: boolean
  }
type PatternEdit = Slot & { from: string; until?: string; weekday: number; at: number; date?: string }
type Rule = Fields & {
  family?: string
  id: string
  from: string
  until?: string
  days: number[]
  adjustments?: PatternEdit[]
}
type Membership = { at: number; added: string[]; removed: Task[]; goal: string[] | null }
export type Plan = DayData & { items: Task[]; rules: Rule[]; membership?: Record<string, Membership[]> }
export type Preview = {
  name: string
  before: string
  after: string
  alert?: string
  important?: string
  minutes?: string
}
export type Result = { plan: Plan; changes: Preview[]; conflicts: Task[]; error?: string; date: string }
export function template(t: Fields): Fields {
  return fields.parse(t)
}
function active(r: Rule, d: string) {
  return r.from <= d && (!r.until || d < r.until) && r.days.includes(weekday(d))
}
const sortTasks = (a: Task, b: Task) => a.start - b.start || a.end - b.end
export function agenda(p: Plan, date: string): Task[] {
  const list = p.items.filter((t) => t.date === date)
  for (const r of p.rules) {
    if (!active(r, date) || list.some((t) => t.rule === r.id)) continue
    let t: Task = {
      ...template(r),
      date,
      rule: r.id,
      id: r.id + '_' + date,
      history: [],
      original: slot.parse(r),
    }
    for (const a of r.adjustments || []) {
      if (a.weekday === weekday(date) && a.from <= date && (!a.until || date < a.until))
        t = change(t, { ...template(t), ...slot.parse(a) }, a.at, a.date)
    }
    list.push(t)
  }
  return list.filter((t) => !t.removed).sort(sortTasks)
}
export const overlaps = (a: Slot, b: Slot) => a.start < b.end && b.start < a.end
export const closed = (t: Task) => t.done != null || t.stopped != null || t.skipped != null
export function stats(tasks: Task[]) {
  const done = tasks.filter((t) => t.done !== undefined)
  const confirmed = done.filter((t) => t.actualEnd != null)
  return {
    total: tasks.length,
    done: done.length,
    percent: tasks.length ? Math.round((done.length / tasks.length) * 100) : 0,
    timely: confirmed.length ? confirmed.filter((t) => t.actualEnd! <= t.original.end).length : null,
    extended: tasks.filter((t) => t.history.some((h) => h.action === 'Diperpanjang')).length,
    moved: tasks.filter((t) => t.history.some((h) => h.action === 'Dijadwalkan ulang')).length,
    stopped: tasks.filter((t) => t.stopped !== undefined).length,
  }
}
export function alerts(t: Fields, extended = false) {
  return [...(extended ? [] : [t.start - 5, t.start]), ...(t.end - t.start > 5 ? [t.end - 5] : [])]
}
export const reminderLabel = (at: number) => at < 0 ? time(1440 + at) + ' (hari sebelumnya)' : time(at)
export function reminderTimes(t: Task) {
  if (closed(t)) return []
  const change = t.history.at(-1)?.action
  const times = alerts(
    t,
    change === 'Diperpanjang' ||
      t.running != null ||
      t.snooze != null ||
      (t.actualStart != null && change !== 'Dijadwalkan ulang'),
  )
  if (t.snooze != null && !times.includes(t.snooze)) times.push(t.snooze)
  return times.sort((a, b) => a - b)
}
function put(p: Plan, t: Task) {
  p.items = p.items.filter((x) => x.id !== t.id)
  p.items.push(t)
}
function change(t: Task, v: Fields, at: number, date: string | undefined, extend = false): Task {
  const next = { ...t, ...template(v), initialTarget: initialTarget(t) }
  if (t.start !== next.start || t.end !== next.end) {
    next.snooze = undefined
    next.history = [
      ...t.history,
      {
        at,
        date,
        before: slot.parse(t),
        after: slot.parse(next),
        action: extend ? 'Diperpanjang' : 'Dijadwalkan ulang',
      },
    ]
  }
  return next
}
function preview(t: Task, old?: Task): Preview {
  return {
    name: t.title,
    before: old ? range(old) : 'Baru',
    after: range(t),
    important: starWarning(old, t),
    minutes: (old ? lengthOf(old) + ' → ' : '') + lengthOf(t) + ' menit',
    alert:
      (old ? (reminderTimes(old).map(reminderLabel).join(' · ') || 'Tidak ada') + ' → ' : '') +
      (reminderTimes(t).map(reminderLabel).join(' · ') || 'Tidak ada'),
  }
}
function valid(s: Slot) {
  return s.start >= 0 && s.start < s.end && s.end < 1440
}
// Completed tasks remain in the agenda for history, but no longer reserve time.
const reservesTime = (t: Task) => t.done == null
const busy = (tasks: Task[]) => tasks.some((t, i) => i > 0 && overlaps(t, tasks[i - 1]))
// Between boundaries of recurrence rules a single week covers the entire pattern.
// One-off exceptions are checked separately on their actual dates.
function patternDates(plan: Plan, r: Rule) {
  const boundaries = new Set([r.from])
  for (const rule of plan.rules)
    for (const period of [rule, ...(rule.adjustments || [])]) {
      if (period.from > r.from) boundaries.add(period.from)
      if (period.until && period.until > r.from) boundaries.add(period.until)
    }
  const starts = [...boundaries].sort()
  return starts
    .flatMap((from, i) =>
      r.days
        .map((w) => ({
          date: add(from, (7 + w - weekday(from)) % 7),
          until: starts[i + 1],
        }))
        .filter((x) => !x.until || x.date < x.until),
    )
    .sort((a, b) => a.date.localeCompare(b.date))
}

function updateDay(source: Plan, c: Command, now: ReturnType<typeof clock>): Result {
  const today = now.date
  const d = c.date,
    action = c.planning
  if (action?.op === 'journal') {
    if (d > today || d < action.from || d > add(action.from, 6))
      throw Error('Pilih tanggal yang sudah berjalan dalam tujuh hari latihan.')
    const entries = { ...source.practice?.entries }
    if (action.value) entries[d] = action.value
    else delete entries[d]
    const practice = Object.keys(entries).length ? { from: action.from, entries } : undefined
    return { plan: { ...source, practice }, changes: [], conflicts: [], date: d }
  }
  if (!action || (action.op !== 'reason' && d < today)) throw Error('Pilih hari ini atau tanggal mendatang.')
  const plan = { ...source, items: [...source.items] }
  const tasks = agenda(plan, d)
  if (action.op === 'reason') {
    const task = tasks.find((t) => t.id === c.id)
    if (!task || !incidents(task, today, now.minute).some((e) => e.id === action.event))
      throw Error('Kejadian tidak tersedia. Periksa riwayat terbaru.')
    const reasons = { ...task.reasons }
    if (action.cause || action.note)
      reasons[action.event] = { cause: action.cause, note: action.note || undefined }
    else delete reasons[action.event]
    put(plan, { ...task, reasons })
  } else if (action.op === 'goal') {
    if (Boolean(plan.goals?.[d]) !== action.editing)
      throw Error('Hanya satu tujuan per tanggal. Buka kembali tujuan utama.')
    plan.goals = { ...plan.goals }
    if (action.value) {
      const ids = [...new Set(action.value.ids)]
      if (ids.some((id) => !tasks.some((t) => t.id === id)))
        throw Error('Pilih pendukung dari tanggal yang sama.')
      plan.goals[d] = { title: action.value.title, ids }
    } else delete plan.goals[d]
  } else if (action.op === 'star') {
    const task = tasks.find((t) => t.id === c.id)
    if (!task) throw Error('Tugas sudah berubah. Buka kembali jadwal.')
    put(plan, { ...task, starred: action.starred })
  } else setHours(plan, action, d, today)
  return { plan, changes: [], conflicts: [], date: d }
}

// Goal links belong to a date, including when a recurring series gets a new ID.
function reconcileGoals(source: Plan, plan: Plan, c: Command) {
  if (!source.goals && !c.supporting) return
  const prior = c.id && agenda(source, c.date).find((t) => t.id === c.id)
  const series = prior && c.following ? prior.rule : undefined
  const goals = { ...source.goals }
  for (const [date, goal] of Object.entries(goals)) {
    if (c.kind !== 'clear' && date !== c.date && !(series && date > c.date)) continue
    const tasks = agenda(plan, date)
    const ids = new Set(
      goal.ids.map((id) =>
        series && id === series + '_' + date && c.kind === 'save' ? c.key + '_' + date : id,
      ),
    )
    if (c.kind === 'save' && c.supporting != null && date === c.date) {
      const id = series || (!c.id && c.weekdays.length) ? c.key + '_' + date : (c.id ?? c.key)
      if (c.supporting && !tasks.some((t) => t.id === id))
        throw Error('Rutinitas tidak jatuh pada tanggal tujuan.')
      if (c.supporting) ids.add(id)
      else ids.delete(id)
    }
    goals[date] = { ...goal, ids: tasks.filter((t) => ids.has(t.id)).map((t) => t.id) }
  }
  if (c.supporting && !goals[c.date]) throw Error('Tetapkan tujuan utama untuk tanggal ini dahulu.')
  plan.goals = goals
}
// Only today's membership can change after a comparison cutoff. Store inverse changes,
// without retaining deleted titles, notes or correction logs in the comparison data.
function rememberMembership(source: Plan, plan: Plan, { date, minute }: ReturnType<typeof clock>) {
  const before = agenda(source, date),
    after = agenda(plan, date)
  const added = after.filter((t) => !t.sample && !before.some((b) => b.id === t.id)).map((t) => t.id)
  const removed = before
    .filter((t) => !t.sample && !after.some((a) => a.id === t.id))
    .map((t) => ({
      id: t.id,
      date,
      title: '',
      icon: 0,
      fixed: t.fixed,
      start: t.start,
      end: t.end,
      original: t.original,
      history: t.history,
      done: t.done,
      stopped: t.stopped,
      skipped: t.skipped,
      actualEnd: t.actualEnd,
      activeMinutes: t.activeMinutes,
      target: t.target,
      initialTarget: t.initialTarget,
      goal: t.goal,
    }))
  const goal = source.goals?.[date]?.ids ?? null
  if (
    !added.length &&
    !removed.length &&
    JSON.stringify(goal) === JSON.stringify(plan.goals?.[date]?.ids ?? null)
  )
    return
  plan.membership = {
    ...source.membership,
    [date]: [...(source.membership?.[date] ?? []), { at: minute, added, removed, goal }],
  }
}
export function perform(source: Plan, input: Input, now = clock()): Result {
  const parsed = command.safeParse(input)
  const fail = (error: string): Result => ({
    plan: source,
    changes: [],
    conflicts: [],
    date: input.date,
    error,
  })
  if (!parsed.success) return fail('Periksa jam, target dan isian tugas.')
  const c = parsed.data
  try {
    const result =
      c.kind === 'plan'
        ? updateDay(source, c, now)
        : c.kind === 'work'
          ? work(source, c, now)
          : schedule(source, c, now)
    if (!result.error) {
      if (['save', 'delete', 'clear'].includes(c.kind)) reconcileGoals(source, result.plan, c)
      if (
        c.date === now.date &&
        (c.kind === 'save' || c.kind === 'delete' || (c.kind === 'plan' && c.planning?.op === 'goal'))
      )
        rememberMembership(source, result.plan, now)
      checkWork(result.plan.items)
      const running = source.items.find((x) => x.running != null)
      if (running?.date === now.date && running.id === c.id && ['extend', 'move', 'stop'].includes(c.kind)) {
        const { active, extra } = elapsed(running, now.minute)
        if (extra)
          result.changes.push({
            name: 'Konfirmasi waktu sementara · ' + running.title,
            before: active + ' m aktif',
            after: active + extra + ' m aktif hingga ' + time(now.minute),
          })
      }
    }
    return result
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Periksa waktu aktual.')
  }
}
type Command = z.infer<typeof command>
function work(source: Plan, c: Command, now: ReturnType<typeof clock>): Result {
  const w = c.work
  const t = agenda(source, c.date).find((t) => t.id === c.id)
  if (!t || !w) throw Error('Buka kembali detail tugas.')
  const active = source.items.find((x) => x.running != null)
  const plan = { ...source, items: [...source.items] }
  const result: Result = { plan, changes: [], conflicts: [], date: c.date }
  const reschedule = (item: Task, start: number, end: number, extend = false) => {
    if (end >= 1440 || start < 0 || end <= start) throw Error('Periksa jam pada tanggal yang sama.')
    const value = {
      ...template(item),
      start,
      end,
      target: extend ? (c.newTarget ?? target(item)) : target(item),
    }
    if (extend && c.newTarget != null && c.newTarget > end - start && c.newTarget !== target(item))
      throw Error('Target melebihi rentang jadwal.')
    const r = schedule(
      plan,
      { ...c, id: item.id, kind: 'move', value, following: false, weekdays: [] },
      now,
      extend,
    )
    if (r.error) return { ...r, plan: source }
    plan.items = r.plan.items
    result.changes.push(...r.changes)
  }
  if (w.op === 'start') {
    if (active && active.id !== t.id) {
      if (active.date !== now.date || elapsed(active, now.minute).extra > 0)
        throw Error('Konfirmasi waktu sementara tugas sebelumnya dahulu.')
      if (!w.switch) throw Error('Pilih tindakan untuk timer sebelumnya.')
      const prior = record(
        active,
        { op: w.switch === 'finish' ? 'finish' : 'pause', early: w.early },
        now,
        c.key,
      )
      put(plan, prior)
      if (w.switch === 'move') {
        if (!w.move) throw Error('Isi jadwal baru untuk tugas sebelumnya.')
        const conflict = reschedule(prior, w.move.start, w.move.end)
        if (conflict) return conflict
      }
    }
    if (w.resume && w.resume !== 'keep') {
      if (t.actualStart == null || t.running != null) throw Error('Tugas belum dijeda.')
      const end = w.resume === 'add' ? t.end + elapsed(t, now.minute).pause : now.minute + (c.extra ?? 0)
      if (end !== t.end) {
        const conflict = reschedule(t, t.start, end, end > t.end)
        if (conflict) return conflict
      }
    }
  }
  const current = agenda(plan, c.date).find((x) => x.id === t.id)!
  const next = record(current, w, now, c.key)
  put(plan, next)
  if (w.op === 'correct' || w.op === 'undo')
    result.changes.push({ name: t.title, before: summary(t), after: summary(next) })
  return result
}
function schedule(source: Plan, c: Command, now: ReturnType<typeof clock>, resumeExtension = false): Result {
  const d = c.date,
    at = now.minute
  const plan: Plan = { ...source, items: [...source.items], rules: [...source.rules] }
  const changes: Preview[] = [],
    conflicts: Task[] = []
  const result = { plan, changes, conflicts, date: d }
  const fail = (error: string): Result => ({ ...result, plan: source, error })
  if (c.kind === 'clear') {
    if (plan.items.some((t) => t.sample && t.running != null)) return fail('Jeda timer contoh lebih dahulu.')
    return { ...result, plan: { ...plan, items: plan.items.filter((t) => !t.sample) } }
  }
  if (source.items.some((t) => t.id === c.key) || source.rules.some((r) => r.id === c.key))
    return fail('Permintaan sudah tersimpan. Muat ulang jadwal.')
  if (d < now.date) return fail('Riwayat hanya bisa dilihat. Pilih hari ini atau tanggal mendatang.')
  const tasks = agenda(plan, d),
    old = tasks.find((t) => t.id === c.id)
  if ((c.id || c.kind !== 'save') && !old) return fail('Tugas sudah berubah. Buka kembali jadwal.')
  if (old && ['toggle', 'stop', 'extend'].includes(c.kind) && d !== now.date)
    return fail('Tindakan ini tersedia pada hari tugas.')
  if (old && c.kind === 'toggle') {
    if (old.stopped != null || old.skipped != null) return fail('Tugas sudah ditutup.')
    if (old.done != null) {
      const hit = tasks.find((t) => reservesTime(t) && overlaps(old, t))
      if (hit) return fail('Pindahkan atau selesaikan ' + hit.title + ' sebelum membatalkan penyelesaian.')
    }
    put(
      plan,
      old.done === undefined
        ? record(old, { op: 'finish' }, now, c.key)
        : {
            ...old,
            ...actual({}),
            done: undefined,
            reportedDate: undefined,
            acknowledged: undefined,
            reopened: [
              ...(old.reopened ?? []),
              { at, done: old.done, actual: actual(old), correctionCount: old.corrections?.length ?? 0 },
            ],
          },
    )
    return result
  }
  if (old && c.kind === 'stop') {
    if (closed(old) || at < old.end) return fail('Waktu tugas belum habis atau tugas sudah ditutup.')
    put(plan, { ...suspend(old, at), stopped: at })
    return result
  }
  const rule = old?.rule ? plan.rules.find((r) => r.id === old.rule) : undefined
  if (old?.running != null && c.kind !== 'extend' && c.kind !== 'move')
    return fail('Jeda timer sebelum mengedit atau menghapus tugas.')
  if (old && c.kind === 'move' && closed(old)) return fail('Tugas sudah ditutup.')
  if (rule && c.following && old && ['delete', 'save'].includes(c.kind)) {
    if (plan.items.some((t) => t.rule === rule.id && t.date >= d && t.actualStart != null))
      return fail('Sesi sudah dimulai. Ubah pola dari tanggal berikutnya.')
    plan.rules = plan.rules.map((r) => (r.id === rule.id ? { ...r, until: d } : r))
    plan.items = plan.items.filter((t) => t.rule !== rule.id || t.date < d || closed(t))
    if (plan.items.some((t) => t.rule === rule.id && t.date >= d && closed(t)))
      return fail('Sesi sudah ditutup. Ubah rutinitas mulai tanggal berikutnya.')
  }
  if (old && c.kind === 'delete') {
    if (!rule || !c.following) put(plan, { ...old, removed: true })
    return result
  }
  const extend = c.kind === 'extend'
  if (extend && (!old || closed(old) || at < old.end || !c.extra)) return fail('Perpanjangan belum tersedia.')
  const v =
    extend && old ? { ...template(old), end: at + c.extra!, target: c.newTarget ?? target(old) } : c.value
  if (!v || !valid(v)) return fail('Jam selesai harus setelah jam mulai pada hari yang sama.')
  if (v.target != null && v.target > v.end - v.start && (!old || target(old) !== v.target))
    return fail('Target tidak boleh melebihi durasi jadwal.')
  if ((!old && c.weekdays.length) || (rule && c.following && c.kind === 'save')) {
    const repeat = [...new Set(c.weekdays)]
    if (!repeat.length) return fail('Pilih minimal satu hari.')
    const r: Rule = { ...v, id: c.key, from: d, days: repeat, family: rule?.family ?? rule?.id }
    // A star set on one occurrence must not spread when editing the series time.
    const keepStars = rule && old && v.starred === old.starred
    if (keepStars) r.starred = rule.starred
    plan.rules.push(r)
    const first = add(d, Math.min(...repeat.map((w) => (7 + w - weekday(d)) % 7)))
    const weekly = patternDates(plan, r)
    for (const { date, until } of weekly) {
      const base = { items: [], rules: plan.rules.filter((x) => x.id !== r.id) }
      const tasks = agenda(base, date)
      const hit = tasks.find((t) => overlaps(t, r))
      if (!hit) continue
      conflicts.push(hit)
      const label =
        'setiap ' +
        days[weekday(date)] +
        ' mulai ' +
        shortDate(date) +
        (until ? ' sebelum ' + shortDate(until) : '')
      if (!c.resolve) return fail('Rutinitas bentrok dengan ' + hit.title + ' ' + label + '.')
      const fixed = perform(
        base,
        {
          ...c,
          kind: 'save',
          supporting: undefined,
          id: undefined,
          date,
          following: false,
          weekdays: [],
          value: v,
        },
        now,
      )
      if (fixed.error) return fail(label + ' · ' + fixed.error)
      for (const t of fixed.plan.items.filter((t) => t.rule)) {
        const adj: PatternEdit = {
          ...slot.parse(t),
          from: date,
          until,
          weekday: weekday(date),
          at,
          date: now.date,
        }
        plan.rules = plan.rules.map((q) =>
          q.id === t.rule ? { ...q, adjustments: [...(q.adjustments || []), adj] } : q,
        )
      }
      changes.push(...fixed.changes.map((x) => ({ ...x, name: x.name + ' · ' + label })))
    }
    const exceptions = new Set(plan.items.filter((t) => active(r, t.date)).map((t) => t.date))
    for (const date of exceptions) {
      const without = { ...plan, rules: plan.rules.filter((x) => x.id !== r.id) }
      const actual = agenda(without, date).filter(reservesTime)
      if (busy(actual))
        return fail(
          'Perubahan berbenturan dengan pengecualian pada ' + shortDate(date) + '. Sesuaikan jam pola.',
        )
      const hit = actual.find((t) => overlaps(r, t))
      if (!hit) continue
      conflicts.push(hit)
      if (!c.resolve) return fail('Rutinitas bentrok dengan ' + hit.title + ' pada ' + shortDate(date) + '.')
      const fixed = perform(
        without,
        {
          ...c,
          kind: 'save',
          supporting: undefined,
          id: undefined,
          date,
          following: false,
          weekdays: [],
          value: v,
        },
        now,
      )
      if (fixed.error) return fail(shortDate(date) + ' · ' + fixed.error)
      plan.items = fixed.plan.items.filter((t) => t.id !== c.key)
      changes.push(...fixed.changes.map((x) => ({ ...x, name: x.name + ' · ' + shortDate(date) })))
    }
    if (!changes.length || old)
      changes.push(preview({ ...v, date: first, id: r.id, original: slot.parse(v), history: [] }, old))
    if (old && first === d && !plan.items.some((t) => t.rule === r.id && t.date === d)) {
      put(plan, { ...change(old, v, at, now.date), rule: r.id, id: r.id + '_' + d })
    }
    if (rule && old) {
      for (const prior of source.items) {
        if (prior.rule !== rule.id || prior.date <= d || prior.removed || !active(r, prior.date)) continue
        const starred = keepStars ? prior.starred : v.starred
        if (!starred && !prior.starred && !r.starred && !prior.reasons) continue
        const next = {
          ...change(prior, { ...v, starred }, at, now.date),
          rule: r.id,
          id: r.id + '_' + prior.date,
        }
        put(plan, next)
        const warning = preview(next, prior)
        if (warning.important) changes.push({ ...warning, name: next.title + ' · ' + shortDate(prior.date) })
      }
    }
    return { ...result, date: first }
  }
  const main: Task = old
    ? change(c.kind === 'move' ? suspend(old, at) : old, v, at, now.date, extend || resumeExtension)
    : { ...v, id: c.key, date: d, history: [], original: slot.parse(v) }
  const others = tasks.filter((t) => t.id !== old?.id && reservesTime(t))
  if (reservesTime(main)) conflicts.push(...others.filter((t) => overlaps(main, t)))
  if (conflicts.length && !c.resolve) return fail('Jadwal bentrok dengan ' + conflicts[0].title + '.')
  put(plan, main)
  changes.push(preview(main, old))
  if (conflicts.length) {
    const hit = conflicts[0],
      delta = main.end - hit.start
    if (c.resolve === 'manual') {
      for (const t of others) {
        const s = c.manual?.[t.id]
        if (!s || (s.start === t.start && s.end === t.end)) continue
        if (!valid(s) || closed(t) || t.running != null)
          return fail('Periksa jam dan status ' + t.title + '.')
        const next = change(t, { ...template(t), ...s }, at, now.date)
        put(plan, next)
        changes.push(preview(next, t))
      }
    } else {
      if (hit.fixed || closed(hit))
        return fail(hit.title + ' · ' + range(hit) + ' terkunci. Atur jam secara manual.')
      for (const t of others.slice(others.indexOf(hit))) {
        if (t.fixed || closed(t) || t.running != null) {
          if (agenda(plan, d).some((x) => x.id !== t.id && reservesTime(x) && overlaps(t, x)))
            return fail('Terhalang ' + t.title + ' · ' + range(t))
          break
        }
        const s = { start: t.start + delta, end: c.resolve === 'shift' ? t.end + delta : t.end }
        if (!valid(s))
          return fail(
            c.resolve === 'shift' ? 'Pergeseran melewati batas hari.' : 'Durasi tugas berikutnya akan habis.',
          )
        const next = change(t, { ...template(t), ...s }, at, now.date)
        put(plan, next)
        changes.push(preview(next, t))
        if (c.resolve === 'shorten') break
      }
    }
  }
  const final = agenda(plan, d).filter(reservesTime)
  if (busy(final)) {
    const blocked = final.filter((t, i) => final.some((x, j) => j !== i && overlaps(t, x)))
    return fail('Masih bertumpuk · ' + blocked.map((t) => t.title + ' ' + range(t)).join(', '))
  }
  if (
    c.resolve === 'shift' &&
    final
      .map((t) => t.id)
      .filter((id) => id !== main.id)
      .join() !== others.map((t) => t.id).join()
  )
    return fail('Pergeseran melewati tugas tetap.')
  return result
}

export function examples(now = clock()): Plan {
  const start = Math.min(Math.max(Math.floor(now.minute / 30) * 30, 0), 1379)
  const items: Task[] = []
  function sample(start: number, end: number, title: string, icon: number, done = false, fixed = false) {
    if (start < 0 || end > 1439) return
    items.push({
      id: 'sample-' + icon,
      title,
      start,
      end,
      fixed,
      icon,
      date: now.date,
      sample: true,
      original: { start, end },
      history: [],
      ...(done ? { done: end - 3 } : {}),
    })
  }
  sample(start - 110, start - 80, 'Olahraga ringan', 2, true)
  sample(start - 70, start - 10, 'Membaca buku', 1, true)
  sample(start, start + 60, 'Belajar Next.js', 0)
  sample(start + 75, start + 120, 'Rapat tim', 3, false, true)
  sample(start + 150, start + 240, 'Desain antarmuka', 4)
  sample(start + 260, start + 290, 'Jalan santai', 5)
  return { items, rules: [] }
}
