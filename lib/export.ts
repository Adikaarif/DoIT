import { agenda, type Plan, type Task } from './planner'
import { add, clock, localDay, time, zone } from './time'
import { elapsed, initialTarget, paused, target } from './work'
import { weekFor } from './day'

export function validPeriod(from: string, to: string) {
  const days = (+localDay(to) - +localDay(from)) / 86400000
  return from.length === 10 && to.length === 10 && days >= 0 && days < 366
}

export function productData(plan: Plan, revision: number, now = Date.now()) {
  const { items, rules, membership, goals, weeks, overrides, reserves, practice } = plan
  return {
    application: 'DoIT',
    formatVersion: 1,
    revision,
    exportedAt: new Date(now).toISOString(),
    zone,
    defaults: { week: weekFor({}, clock(now).date), reserve: 0, goal: 'result' },
    plan: { items, rules, membership, goals, weeks, overrides, reserves, ...(practice && { practice }) },
  }
}

function row(...cells: (string | number | undefined)[]) {
  return (
    cells
      .map((cell) => {
        const text = String(cell ?? '')
          .replace(/[\x00-\x1f]+/g, ' ')
          .trimStart()
        const prefix = /^[=+@-]/.test(text.normalize('NFKC')) ? '\t' : ''
        return '"' + prefix + text.replaceAll('"', '""') + '"'
      })
      .join(',') + '\r\n'
  )
}
function status(t: Task) {
  if (t.done != null) return 'Selesai'
  if (t.stopped != null) return 'Dihentikan'
  if (t.skipped != null) return 'Dilewati'
  if (t.running != null) return 'Berjalan'
  return paused(t) ? 'Dijeda' : 'Terjadwal'
}
const actual = (m?: number) => (m == null ? '' : time(m))

export function sessionsCsv(plan: Plan, from: string, to: string, now = Date.now()) {
  if (!validPeriod(from, to)) throw Error('Rentang tidak valid')
  const today = clock(now)
  let csv =
    '\ufeff' +
    row(
      'Aplikasi',
      'ID sesi',
      'Tanggal',
      'Zona',
      'Tugas',
      'Jenis tujuan',
      'Mulai awal',
      'Selesai awal',
      'Mulai terakhir',
      'Selesai terakhir',
      'Mulai aktual',
      'Selesai aktual',
      'Target awal (menit)',
      'Target terakhir (menit)',
      'Aktif (menit)',
      'Sementara (menit)',
      'Hasil',
      'Kelengkapan aktual',
      'Perpanjangan',
      'Penjadwalan ulang',
    )
  for (let date = from; ; date = add(date, 1)) {
    for (const t of agenda(plan, date)) {
      const timer = t.running == null ? null : elapsed(t, date < today.date ? 1440 : today.minute)
      const active = timer?.active ?? t.activeMinutes
      const completeness = timer
        ? 'Berjalan'
        : t.actualStart != null && t.actualEnd != null && active != null
          ? 'Lengkap'
          : active == null && t.actualStart == null && t.actualEnd == null
            ? 'Belum dicatat'
            : active != null && t.actualStart == null && t.actualEnd == null
              ? 'Durasi saja'
              : 'Sebagian'
      const extended = t.history.filter((h) => h.action === 'Diperpanjang').length
      csv += row(
        'DoIT',
        t.id,
        date,
        zone,
        t.title,
        t.goal === 'duration' ? 'Durasi' : 'Hasil',
        time(t.original.start),
        time(t.original.end),
        time(t.start),
        time(t.end),
        actual(t.actualStart),
        actual(t.actualEnd),
        initialTarget(t),
        target(t),
        active,
        timer?.extra,
        status(t),
        completeness,
        extended,
        t.history.length - extended,
      )
    }
    if (date === to) break
  }
  return csv
}
