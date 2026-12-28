import { useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import {
  ArrowRight,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  Clock3,
  CodeXml,
  Coffee,
  Dumbbell,
  Ellipsis,
  Leaf,
  LockKeyhole,
  Palette,
  Repeat2,
  SlidersHorizontal,
  Star,
  Target,
  Users,
  ArrowUpRight,
  Plus,
  History,
} from 'lucide-react'
import { type Plan, type Task, agenda, stats, closed } from '@/lib/planner'
import { elapsed, paused, percent, target, initialTarget } from '@/lib/work'
import { days, display, add, time, range, duration, weekday, shortDate } from '@/lib/time'

export const icons = [CodeXml, BookOpen, Dumbbell, Users, Palette, Leaf, Coffee, BriefcaseBusiness]
export const iconNames = [
  'Kode',
  'Buku',
  'Olahraga',
  'Pertemuan',
  'Desain',
  'Santai',
  'Istirahat',
  'Pekerjaan',
]
export function Tile({ index }: { index: number }) {
  const Icon = icons[index]
  return (
    <span className={'tile color' + index}>
      <Icon size={23} strokeWidth={2} />
    </span>
  )
}
export function Calendar({
  date,
  today,
  plan,
  select,
}: {
  date: string
  today: string
  plan: Plan
  select: (d: string) => void
}) {
  const [cursor, setCursor] = useState(date.slice(0, 7) + '-01')
  const first = add(cursor, -weekday(cursor))
  const next = add(cursor, 32).slice(0, 7) + '-01'
  const count = add(first, 35) >= next ? 35 : 42
  return (
    <section className="box calendar">
      <div className="line">
        <h3>{display(cursor, { month: 'long', year: 'numeric' })}</h3>
        <div className="arrows">
          <button
            className="square"
            aria-label="Bulan sebelumnya"
            onClick={() => setCursor(add(cursor, -1).slice(0, 7) + '-01')}
          >
            <ChevronLeft />
          </button>
          <button className="square" aria-label="Bulan berikutnya" onClick={() => setCursor(next)}>
            <ChevronRight />
          </button>
        </div>
      </div>
      <div className="dates">
        {days.map((w) => (
          <b key={w}>{w}</b>
        ))}
        {Array.from({ length: count }, (_, i) => {
          const d = add(first, i),
            ts = agenda(plan, d)
          return (
            <button
              key={d}
              title={display(d) + ' · ' + ts.length + ' tugas'}
              aria-label={display(d)}
              aria-pressed={date === d}
              className={(d < cursor || d >= next ? 'dim ' : '') + (d === today ? 'today' : '')}
              onClick={() => select(d)}
            >
              <span>{Number(d.slice(-2))}</span>
              {ts.length > 0 && <i />}
            </button>
          )
        })}
      </div>
    </section>
  )
}
export function Progress({ ts, evaluate, today }: { ts: Task[]; evaluate: () => void; today: boolean }) {
  const s = stats(ts)
  const reduced = useReducedMotion()
  return (
    <section className="box progress">
      <h3>Progres {today ? 'hari ini' : 'harian'}</h3>
      <div className="progress-body">
        <div className="donut">
          <svg viewBox="0 0 110 110">
            <circle cx="55" cy="55" r="46" />
            <motion.circle
              cx="55"
              cy="55"
              r="46"
              strokeLinecap="round"
              initial={reduced ? false : { pathLength: 0 }}
              animate={{ pathLength: s.percent / 100 }}
              transition={{ duration: reduced ? 0 : 0.45 }}
              style={{ opacity: s.percent ? 1 : 0 }}
            />
          </svg>
          <strong>{s.percent}%</strong>
        </div>
        <div className="legend">
          {[
            ['Selesai', s.done],
            ['Belum selesai', s.total - s.done - s.stopped],
            ['Dihentikan', s.stopped],
          ].map(([label, n]) => (
            <div key={label}>
              <i />
              {label}
              <b>{n}</b>
            </div>
          ))}
        </div>
      </div>
      <button className="eval-link" onClick={evaluate}>
        Lihat evaluasi <ArrowRight size={17} />
      </button>
    </section>
  )
}
export type ViewProps = {
  star: (t: Task) => void
  supporting: string[]
  date: string
  today: string
  minute: number
  ts: Task[]
  open: (t: Task) => void
  toggle: (t: Task) => void
  control: (t: Task) => void
  create: () => void
}
export function Focus({ date, today, minute, ts, open, control, create, toggle }: ViewProps) {
  const live = date === today,
    past = date < today
  const current = live
    ? (ts.find((t) => t.running != null) ?? ts.find((t) => !closed(t) && t.start <= minute && t.end > minute))
    : undefined
  const next = ts.find((t) => t.id !== current?.id && !closed(t) && (!live || t.start > minute))
  const following = current ? next : next && ts.find((t) => !closed(t) && t.start >= next.end)
  const late = ts.find((t) => !closed(t) && t.end <= minute)
  const task = past ? undefined : current || next || late
  const done = ts.filter((t) => t.done !== undefined).length
  const badge = past
    ? 'Riwayat'
    : current
      ? minute >= current.end
        ? 'Waktu habis'
        : current.running != null
          ? 'Timer berjalan'
          : paused(current)
            ? 'Dijeda'
            : 'Menunggu dimulai'
      : next
        ? live
          ? 'Berikutnya'
          : 'Tugas pertama'
        : task
          ? 'Waktu habis'
          : ts.length
            ? 'Ringkasan hari'
            : 'Rencana harian'
  return (
    <section className="focus" data-running={current?.running != null}>
      <span className="pill">
        <i />
        {badge}
      </span>
      <h2>
        {task?.title ||
          (ts.length
            ? done + ' dari ' + ts.length + ' tugas selesai'
            : past
              ? 'Tidak ada tugas'
              : 'Belum ada tugas')}
      </h2>
      <div className="focus-time">
        <Clock3 size={16} />
        <strong>{task ? range(task) : shortDate(date)}</strong>
        {task && live && (current || next) && (
          <>
            <em />{' '}
            {current
              ? 'Sisa ' + (duration(Math.max(0, task.end - minute)) || '0 m')
              : 'Waktu kosong ' + duration(task.start - minute)}
            {current && current.actualStart != null && <b>{elapsed(current, minute).active} m aktif</b>}
          </>
        )}
      </div>
      {current ? (
        <div className="timer-buttons">
          <button className="hero-action focus-primary" onClick={() => control(current)}>
            {current.running != null ? <Pause size={16} /> : <Play size={16} />}{' '}
            {minute >= current.end
              ? 'Konfirmasi waktu'
              : current.running != null
                ? 'Jeda'
                : paused(current)
                  ? 'Lanjutkan'
                  : 'Mulai sekarang'}
          </button>
          {minute < current.end && (
            <button className="hero-action" onClick={() => toggle(current)}>
              <Check size={16} />
              Selesai
            </button>
          )}
          <button className="hero-action" onClick={() => open(current)}>
            Detail
          </button>
        </div>
      ) : task ? (
        <button className="hero-action focus-primary" onClick={() => open(task)}>
          Lihat tugas <ArrowUpRight size={16} />
        </button>
      ) : !past ? (
        <button className="hero-action focus-primary" onClick={create}>
          <Plus size={17} /> Tambah tugas
        </button>
      ) : null}
      {!past && following && (
        <button className="up-next" onClick={() => open(following)}>
          <span>Berikutnya · {range(following)}</span>
          <strong>{following.title}</strong>
          <ArrowRight size={17} />
        </button>
      )}
    </section>
  )
}
export function Agenda(props: ViewProps) {
  const { ts, today, date, minute, open, toggle, create } = props
  const [filter, setFilter] = useState('Semua')
  const view = ts.filter(
    (t) =>
      filter === 'Semua' ||
      (filter === 'Selesai'
        ? t.done !== undefined
        : filter === 'Berbintang'
          ? t.starred
          : filter === 'Pendukung'
            ? props.supporting.includes(t.id)
            : filter === 'Dihentikan'
              ? t.stopped !== undefined
              : !closed(t)),
  )
  return (
    <section className="agenda-card" aria-labelledby="agenda-title">
      <div className="line agenda-heading">
        <h3 id="agenda-title">
          Agenda {date === today ? 'hari ini' : date < today ? 'sebelumnya' : 'harian'}{' '}
          <span className="count">{ts.length}</span>
        </h3>
        <label className="filter">
          <SlidersHorizontal size={15} />
          {filter}
          <ChevronRight size={15} />
          <select value={filter} aria-label="Filter agenda" onChange={(e) => setFilter(e.target.value)}>
            {['Semua', 'Belum selesai', 'Selesai', 'Dihentikan', 'Berbintang', 'Pendukung'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      </div>
      {!view.length && (
        <div className="empty">
          <CalendarDays />
          <h3>{ts.length ? 'Tidak ada tugas yang cocok' : 'Belum ada tugas'}</h3>
          {ts.length ? (
            <button className="link" onClick={() => setFilter('Semua')}>
              Lihat semua
            </button>
          ) : date >= today ? (
            <button className="link" onClick={create}>
              + Buat tugas pertama
            </button>
          ) : (
            <p>Jadwal pada tanggal ini kosong.</p>
          )}
        </div>
      )}
      <div className="timeline">
        {view.map((t) => {
          const live = date === today,
            done = t.done !== undefined,
            stopped = t.stopped !== undefined || t.skipped != null
          const active = live && !closed(t) && minute >= t.start && minute < t.end,
            late = !closed(t) && (date < today || (live && minute >= t.end))
          return (
            <motion.div
              layout="position"
              transition={{ duration: 0.23 }}
              key={t.id}
              className={
                'row ' + (active ? 'active' : done ? 'complete' : late ? 'expired' : stopped ? 'stopped' : '')
              }
            >
              <div className="slot">
                <strong>{time(t.start)}</strong>
                <span>{time(t.end)}</span>
              </div>
              <div className="track">
                <i />
              </div>
              <article className="event">
                <button className="event-name" onClick={() => open(t)}>
                  <Tile index={t.icon} />
                  <span className="text">
                    <strong>
                      {props.supporting.includes(t.id) && (
                        <Target className="support-icon" size={15} aria-label="Pendukung tujuan" />
                      )}
                      {t.title}
                    </strong>
                    <small>
                      <Clock3 />
                      {duration(t.end - t.start)}
                      {t.fixed ? (
                        <>
                          <em />
                          <LockKeyhole />
                          Tetap
                        </>
                      ) : (
                        <>
                          <em />
                          Fleksibel
                        </>
                      )}
                      {t.rule && (
                        <>
                          <em />
                          <Repeat2 />
                          <span className="repeat-label">Berulang</span>
                        </>
                      )}
                    </small>
                  </span>
                </button>
                {(active || stopped || late || t.running != null || paused(t)) && (
                  <button onClick={() => open(t)} className="status">
                    {t.skipped != null
                      ? 'Dilewati'
                      : stopped
                        ? 'Dihentikan'
                        : late
                          ? 'Waktu habis'
                          : t.running != null
                            ? 'Timer aktif'
                            : paused(t)
                              ? 'Dijeda'
                              : 'Menunggu dimulai'}
                  </button>
                )}
                <button
                  className="star-button"
                  disabled={date < today}
                  aria-pressed={!!t.starred}
                  aria-label={'Bintang ' + t.title}
                  title={t.starred ? 'Lepas bintang' : 'Tandai penting'}
                  onClick={() => props.star(t)}
                >
                  <Star size={18} />
                </button>
                <button
                  className="square more"
                  title="Detail dan tindakan"
                  aria-label={'Detail ' + t.title}
                  onClick={() => open(t)}
                >
                  <Ellipsis />
                </button>
                <button
                  disabled={!live || stopped}
                  aria-label={(done ? 'Batalkan selesai ' : 'Selesaikan ') + t.title}
                  aria-pressed={done}
                  className="check"
                  onClick={() => toggle(t)}
                >
                  {done && (
                    <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.14 }}>
                      <Check size={15} strokeWidth={3.5} />
                    </motion.span>
                  )}
                </button>
              </article>
            </motion.div>
          )
        })}
      </div>
    </section>
  )
}
export function Results({ ts, open }: Pick<ViewProps, 'ts' | 'open'>) {
  return (
    <section className="evaluation">
      <h3 className="compare">Rencana dan hasil</h3>
      {!ts.length ? (
        <div className="box empty">
          <History />
          Belum ada tugas untuk dievaluasi.
        </div>
      ) : (
        ts.map((t) => (
          <button key={t.id} onClick={() => open(t)} className="box compare-row">
            <span className="line">
              <strong>
                {shortDate(t.date)} · {t.title}
              </strong>
              <ChevronRight size={17} />
            </span>
            <span className="comparison">
              <span>
                Awal<b>{range(t.original)}</b>
              </span>
              <span>
                Terakhir<b>{range(t)}</b>
              </span>
              <span>
                Hasil
                <b>
                  {t.done !== undefined
                    ? t.actualEnd == null
                      ? 'Belum diketahui'
                      : (t.actualEnd <= t.original.end ? 'Tepat waktu' : 'Terlambat') +
                        ' · ' +
                        time(t.actualEnd)
                    : t.skipped != null
                      ? 'Dilewati'
                      : t.stopped !== undefined
                        ? 'Dihentikan · ' + time(t.stopped)
                        : 'Belum selesai'}
                </b>
              </span>
            </span>
            {t.done !== undefined && <small>Selesai · Dicentang pukul {time(t.done)}</small>}
            {t.done != null && t.actualEnd != null && (
              <small>
                Awal · {t.actualEnd <= t.original.end ? 'Tepat waktu' : 'Terlambat'} · Terakhir ·{' '}
                {t.actualEnd <= t.end ? 'Tepat waktu' : 'Terlambat'}
              </small>
            )}
            {t.done != null && (
              <small>
                {t.activeMinutes == null
                  ? 'Durasi · Belum diketahui'
                  : t.goal === 'duration'
                    ? t.activeMinutes +
                      ' / ' +
                      target(t) +
                      ' m · ' +
                      percent(t.activeMinutes, target(t)) +
                      ' · ' +
                      Math.abs(target(t) - t.activeMinutes) +
                      ' m ' +
                      (t.activeMinutes > target(t) ? 'lebih' : 'tersisa')
                    : t.activeMinutes +
                      ' m aktif · ' +
                      Math.abs(t.activeMinutes - initialTarget(t)) +
                      ' m ' +
                      (t.activeMinutes > initialTarget(t) ? 'di atas' : 'di bawah') +
                      ' estimasi awal'}
              </small>
            )}
            {t.history.length > 0 && (
              <small>{Array.from(new Set(t.history.map((h) => h.action))).join(' · ')}</small>
            )}
          </button>
        ))
      )}
    </section>
  )
}
