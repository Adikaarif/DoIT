import { add, shortDate } from './time'
import { summarize } from './report'
import type { Plan } from './planner'
import { elapsed, percent } from './work'

export const prompts = {
  start: 'Pengingat mulai',
  ending: 'Pengingat sisa 5 menit',
  friction: 'Kendala dan keterbatasan',
  action: 'Perbaikan yang ingin dicoba',
}

export function journal(plan: Plan, from: string, today: string, minute: number) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(from) ||
    from > today ||
    !Number.isFinite(Date.parse(from)) ||
    add(from, 0) !== from
  )
    return null
  const end = add(from, 6)
  const to = end < today ? end : today
  const samples = new Set(plan.items.filter((t) => t.sample).map((t) => t.id))
  const source = samples.size
    ? {
        ...plan,
        items: plan.items.filter((t) => !t.sample),
        goals: Object.fromEntries(
          Object.entries(plan.goals ?? {}).map(([date, g]) => [
            date,
            { ...g, ids: g.ids.filter((id) => !samples.has(id)) },
          ]),
        ),
      }
    : plan
  function metrics(first: string, last: string) {
    const s = summarize(source, { from: first, to: last, minute: last === today ? minute : 1440 }, today)
    let active = 0,
      measured = 0,
      extra = 0
    for (const t of s.tasks) {
      if (t.running == null && t.activeMinutes == null) continue
      const work = elapsed(t, t.date === today ? minute : 1440)
      active += work.active
      extra += work.extra
      measured++
    }
    const ratio = (n: number, d: number) => (d ? n + '/' + d + ' (' + percent(n, d) + ')' : 'Belum ada data')
    return {
      'Tugas selesai': ratio(s.done, s.total),
      'Tujuan tercapai': s.goals ? ratio(s.achieved, s.goals) : 'Tanpa tujuan',
      'Tepat waktu · awal': ratio(s.original.onTime, s.original.count),
      'Tepat waktu · terakhir': ratio(s.latest.onTime, s.latest.count),
      'Kerja aktif': measured ? active + ' menit' : 'Belum ada data',
      'Selesai tanpa jam aktual': String(s.unknown),
      'Dijadwalkan ulang': String(s.moved),
      'Menit sementara': String(extra),
      'Hari dengan tujuan': ratio(s.goals, s.days.length),
      'Sesi terukur': ratio(measured, s.total),
    }
  }
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = add(from, i)
    return { date, values: date <= today ? metrics(date, date) : null, note: plan.practice?.entries[date] }
  })
  return { from, end, to, days, totals: metrics(from, to), recorded: days.filter((d) => d.note).length }
}

export function journalText(report: NonNullable<ReturnType<typeof journal>>) {
  const lines = (values: Record<string, string>) =>
    Object.entries(values).map(([name, value]) => name + ' · ' + value)
  return [
    'DoIT · Jurnal 7 hari · Latihan lokal',
    shortDate(report.from) + ' – ' + shortDate(report.end) + ' WIB',
    'Rekap sampai ' + shortDate(report.to) + ' · ' + report.recorded + '/7 hari dicatat',
    ...lines(report.totals),
    ...report.days.flatMap(({ date, values, note }) => [
      '',
      shortDate(date),
      ...(values ? lines(values) : ['Belum berlangsung']),
      ...(note
        ? Object.entries(prompts).map(([k, v]) => v + ' · ' + (note[k as keyof typeof prompts] || '—'))
        : values
          ? ['Belum ada catatan']
          : []),
    ]),
    '',
    'Tugas contoh dan menit sementara tidak masuk hitungan kerja aktif. Jumlah tugas selesai saja belum menunjukkan peningkatan produktivitas.',
  ].join('\r\n')
}
