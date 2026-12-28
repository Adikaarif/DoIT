import type { Task, Plan, Fields } from './planner'
import { initialTarget } from './work'
import { range, time } from './time'

export const causes = [
  'Estimasi terlalu singkat',
  'Pekerjaan lebih sulit dari perkiraan',
  'Terdistraksi',
  'Kegiatan mendadak',
  'Perubahan prioritas',
  'Kendala teknis',
  'Menunggu pihak lain',
  'Kondisi fisik',
  'Lainnya',
] as const
export type Reason = { cause?: (typeof causes)[number]; note?: string }
export const kinds = ['Terlambat', 'Diperpanjang', 'Dijadwalkan ulang', 'Dihentikan'] as const
export type Incident = {
  task: Task
  id: string
  kind: (typeof kinds)[number]
  detail: string
  reason?: Reason
}

export function incidents(t: Task, today: string, minute: number) {
  const list: Incident[] = []
  function record(id: string, kind: Incident['kind'], detail: string) {
    list.push({ task: t, id, kind, detail, reason: t.reasons?.[id] })
  }
  for (const [i, h] of t.history.entries()) {
    record(
      'edit-' + i,
      h.action,
      (h.date && h.date !== t.date ? h.date + ' · ' : '') +
        time(h.at) +
        ' · ' +
        range(h.before) +
        ' → ' +
        range(h.after),
    )
  }
  // The same missed task counts once even if it missed both deadlines.
  const end = Math.min(t.original.end, t.end)
  const late =
    t.done != null
      ? t.actualEnd != null && t.actualEnd > end
      : t.date < today || (t.date === today && minute > end)
  if (late)
    record(
      'late',
      'Terlambat',
      'Batas ' +
        (end === t.original.end ? 'awal' : 'terakhir') +
        ' ' +
        time(end) +
        (t.actualEnd != null ? ' · Selesai ' + time(t.actualEnd) : ''),
    )
  if (t.stopped != null) record('stop', 'Dihentikan', time(t.stopped))
  return list
}

export function distribution(events: Incident[]) {
  const filled = events.filter((e) => e.reason?.cause).length
  const counts = causes
    .map((cause) => ({ cause, count: events.filter((e) => e.reason?.cause === cause).length }))
    .filter((c) => c.count)
    .sort((a, b) => b.count - a.count)
  return { counts, filled, missing: events.length - filled }
}

type Subject = Pick<Fields, 'title' | 'goal'> & { rule?: string }
const normalized = (t: Subject) => t.title.trim().replace(/\s+/g, ' ').toLocaleLowerCase('id-ID')
export function median(numbers: number[]) {
  const sorted = [...numbers].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}
export function durationHistory(plan: Plan, until: string, minute: number) {
  const families = new Map(plan.rules.map((r) => [r.id, r.family ?? r.id]))
  const byTitle = new Map<string, Task[]>(),
    byRule = new Map<string, Task[]>()
  const key = (t: Subject) => (t.goal ?? 'result') + '|' + normalized(t)
  const family = (id: string) => families.get(id) ?? id
  function append(index: Map<string, Task[]>, k: string, t: Task) {
    const list = index.get(k) ?? []
    list.push(t)
    index.set(k, list)
  }
  for (const t of plan.items) {
    if (t.removed || t.sample || t.done == null || t.activeMinutes == null || t.date > until) continue
    if (t.date === until && (t.actualEnd ?? t.done) > minute) continue
    append(byTitle, key(t), t)
    if (t.rule) append(byRule, family(t.rule), t)
  }
  function match(t: Subject) {
    const union = new Map<string, Task>()
    for (const s of byTitle.get(key(t)) ?? []) union.set(s.id, s)
    if (t.rule) for (const s of byRule.get(family(t.rule)) ?? []) union.set(s.id, s)
    if (union.size < 3) return
    const sessions = [...union.values()]
    const dates = sessions.map((s) => s.date).sort()
    const minutes = median(sessions.map((s) => s.activeMinutes!))
    return {
      title: t.title,
      goal: t.goal ?? 'result',
      count: sessions.length,
      from: dates[0],
      until: dates.at(-1)!,
      minutes,
      estimate: median(sessions.map(initialTarget)),
      signature: [...union.keys()].sort().join('|'),
    }
  }
  return {
    match,
    groups(subjects: Subject[]) {
      const unique = new Map<string, NonNullable<ReturnType<typeof match>>>()
      const checked = new Set<string>()
      for (const t of subjects) {
        const k = key(t) + '|' + (t.rule ? family(t.rule) : '')
        if (checked.has(k)) continue
        checked.add(k)
        const suggestion = match(t)
        if (suggestion) unique.set(suggestion.signature, suggestion)
      }
      return [...unique.values()].sort((a, b) => b.count - a.count)
    },
  }
}
export type Suggestion = NonNullable<ReturnType<ReturnType<typeof durationHistory>['match']>>
