import { useState } from 'react'
import { CalendarClock, CheckCircle2, ChevronRight, Clock3, Search, Star, Target } from 'lucide-react'
import { agenda, type Plan, type Task } from '@/lib/planner'
import {
  capacity,
  findSlots,
  goalProgress,
  hoursFor,
  lengthOf,
  weekFor,
  type Planning,
  type Span,
} from '@/lib/day'
import { days, duration, minutes, range, shortDate, time, weekday } from '@/lib/time'
import { percent } from '@/lib/work'

type DayProps = { plan: Plan; date: string; today: string; minute: number; tasks: Task[] }
export function DayOverview({
  plan,
  date,
  today,
  minute,
  tasks,
  report,
  open,
}: DayProps & { report: boolean; open: (panel: 'goal' | 'hours') => void }) {
  const goal = plan.goals?.[date]
  const { total, done, achieved } = goalProgress(goal, tasks)
  const c = capacity(plan, tasks, date, today, minute)
  const past = date < today
  const progress = tasks.filter((t) => t.done != null).length
  return (
    <>
      <div className="day-strip">
        <button className="day-card" aria-label="Tujuan utama" onClick={() => open('goal')}>
          <span className={'day-icon' + (achieved ? ' success' : '')}>
            {achieved ? <CheckCircle2 /> : <Target />}
          </span>
          <span className="day-copy">
            <small>Tujuan utama{goal && (achieved ? ' · Tercapai' : ' · Belum tercapai')}</small>
            <strong>{goal?.title ?? (past ? 'Tanpa tujuan' : 'Tetapkan tujuan')}</strong>
            <span>
              {goal
                ? total
                  ? done + '/' + total + ' pendukung · ' + percent(done, total)
                  : 'Belum ada pendukung'
                : past
                  ? 'Tanpa pendukung'
                  : 'Pilih tugas pendukung'}{' '}
              · Harian {progress}/{tasks.length}
            </span>
          </span>
          <ChevronRight size={17} />
        </button>
        <button className="day-card" aria-label="Jam aktif dan kapasitas" onClick={() => open('hours')}>
          <span className="day-icon hours">
            <CalendarClock />
          </span>
          <span className="day-copy">
            <small>
              Jam aktif · {range(c.hours)}
              {plan.overrides?.[date] ? ' · Khusus' : ''}
            </small>
            <strong>{duration(c.free)} kosong</strong>
            <span>
              {duration(c.planned.inside)} terisi · {duration(c.planned.outside)} di luar
            </span>
          </span>
          <ChevronRight size={17} />
        </button>
      </div>
      {report && (
        <div className="box capacity-report">
          <b>Waktu terjadwal dan kerja aktual</b>
          <div className="day-table">
            <span /> <span>Dalam jam aktif</span>
            <span>Di luar</span>
            <span>Jadwal</span>
            <b>{duration(c.planned.inside)}</b>
            <b>{duration(c.planned.outside)}</b>
            <span>Aktual</span>
            <b>{duration(c.actual.inside)}</b>
            <b>{duration(c.actual.outside)}</b>
          </div>
          <small>
            Aktual hanya menghitung rentang terkonfirmasi tanpa jeda.{' '}
            {c.unplaced > 0 && duration(c.unplaced) + ' manual belum bisa dibagi menurut jam. '}
            {c.missing > 0 && c.missing + ' tugas selesai tanpa durasi.'}
          </small>
        </div>
      )}
    </>
  )
}

function Hours({ label, value, set }: { label: string; value: Span; set: (next: Span) => void }) {
  return (
    <div className="hours-row">
      <b>{label}</b>
      {(['start', 'end'] as const).map((key) => (
        <input
          key={key}
          aria-label={label + (key === 'start' ? ' mulai' : ' selesai')}
          type="time"
          required
          value={Number.isFinite(value[key]) ? time(value[key]) : ''}
          onChange={(e) => set({ ...value, [key]: e.target.value ? minutes(e.target.value) : NaN })}
        />
      ))}
    </div>
  )
}
type FormProps = DayProps & {
  panel: 'hours' | 'goal'
  save: (v: Planning) => Promise<void>
  busy: boolean
  close: () => void
}
export function DayForm({ plan, tasks, date, today, minute, panel, save, busy, close }: FormProps) {
  const goal = plan.goals?.[date]
  const [title, rename] = useState(goal?.title ?? '')
  const [ids, choose] = useState(goal?.ids ?? [])
  const [removing, remove] = useState(false)
  const [week, setWeek] = useState(weekFor(plan, date))
  const [custom, special] = useState(!!plan.overrides?.[date])
  const [slot, change] = useState(hoursFor(plan, date))
  const [reserve, setReserve] = useState(String(plan.reserves?.[date] ?? 0))
  const [error, say] = useState('')
  const day = weekday(date)
  const past = date < today
  const preview = custom ? slot : week[day]
  const valid = week.every((x) => x.start < x.end) && preview.start < preview.end
  const c = capacity(
    { overrides: { [date]: valid ? preview : hoursFor(plan, date) }, reserves: { [date]: Number(reserve) } },
    tasks,
    date,
    today,
    minute,
  )
  const submit = async () => {
    if (panel === 'hours' && !valid) return say('Jam selesai harus setelah jam mulai.')
    if (panel === 'goal' && !removing && !title.trim()) return say('Isi tujuan utama.')
    try {
      await save(
        panel === 'goal'
          ? { op: 'goal', editing: !!goal, value: removing ? null : { title, ids } }
          : {
              op: 'hours',
              week: week !== weekFor(plan, date) ? week : undefined,
              override: custom ? slot : null,
              reserve: Number(reserve),
            },
      )
    } catch (e) {
      say((e as Error).message)
    }
  }
  return (
    <form
      className="day-form"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <small>{shortDate(date)} · WIB</small>
      {panel === 'goal' ? (
        removing ? (
          <p className="warning">Hapus tujuan “{goal?.title}”? Semua tugas tetap ada dalam jadwal.</p>
        ) : (
          <>
            <label>
              Tujuan utama
              <input
                readOnly={past}
                required
                maxLength={120}
                value={title}
                placeholder={past ? 'Tanpa tujuan' : 'Apa yang ingin kamu capai?'}
                onChange={(e) => rename(e.target.value)}
              />
            </label>
            <div className="line">
              <b>Tugas pendukung</b>
              <small>{ids.length} dipilih</small>
            </div>
            <div className="support-list">
              {tasks.length ? (
                tasks.map((t) => (
                  <label key={t.id}>
                    <input
                      type="checkbox"
                      disabled={past}
                      checked={ids.includes(t.id)}
                      onChange={(e) =>
                        choose(e.target.checked ? [...ids, t.id] : ids.filter((id) => id !== t.id))
                      }
                    />
                    <span>
                      {t.title} {t.starred && <Star size={14} className="gold" />}
                      <small>
                        {range(t)}
                        {t.done != null ? ' · Selesai' : ''}
                      </small>
                    </span>
                  </label>
                ))
              ) : (
                <p>Belum ada tugas. Kamu bisa menautkannya saat menambah tugas.</p>
              )}
            </div>
          </>
        )
      ) : (
        <>
          <div className="hours-summary">
            <b>
              {duration(c.free)} kosong dari {duration(lengthOf(c.hours))}
            </b>
            <span>
              {duration(c.planned.inside)} terisi · {duration(c.planned.outside)} di luar jam aktif
            </span>
          </div>
          {!past && (
            <>
              <div className="segments">
                <button type="button" aria-pressed={!custom} onClick={() => special(false)}>
                  Ikuti pola
                </button>
                <button
                  type="button"
                  aria-pressed={custom}
                  onClick={() => {
                    if (!custom) change(week[day])
                    special(true)
                  }}
                >
                  Khusus tanggal ini
                </button>
              </div>
              {custom ? (
                <Hours label="Khusus" value={slot} set={change} />
              ) : (
                <span>
                  {days[day]} · {range(week[day])}
                </span>
              )}
              <details className="work-settings">
                <summary>Pola mingguan</summary>
                <p>Pola berlaku mulai hari ini. Tanggal khusus dan jadwal tugas tetap sama.</p>
                {week.map((s, i) => (
                  <Hours
                    key={i}
                    label={days[i]}
                    value={s}
                    set={(v) => setWeek(week.map((x, j) => (j === i ? v : x)))}
                  />
                ))}
              </details>
            </>
          )}
          <label>
            Jatah istirahat tanggal ini (menit, opsional)
            <input
              type="number"
              min={0}
              max={1439}
              value={reserve}
              readOnly={past}
              onChange={(e) => setReserve(e.target.value)}
            />
          </label>
          <small>
            Jika disisihkan, {duration(c.available)} masih bisa dijadwalkan.{' '}
            {c.free < c.reserve && 'Waktu kosong kurang ' + duration(c.reserve - c.free) + '. '}Jatah diambil
            dari celah jadwal dan tidak mengunci waktu.
          </small>
        </>
      )}
      {error && (
        <span className="warning" role="alert">
          {error}
        </span>
      )}
      <div className="actions">
        {panel === 'goal' && goal && !past && !removing && (
          <button type="button" className="link" onClick={() => remove(true)}>
            Hapus tujuan
          </button>
        )}
        <button type="button" className="secondary" onClick={removing ? () => remove(false) : close}>
          {past ? 'Tutup rincian' : 'Batal'}
        </button>
        {!past && (
          <button type="submit" disabled={busy} className={removing ? 'danger' : 'primary'}>
            {removing ? 'Ya, hapus' : panel === 'goal' ? 'Simpan tujuan' : 'Simpan jam aktif'}
          </button>
        )}
      </div>
    </form>
  )
}

export function SlotFinder({
  plan,
  date,
  minute,
  today,
  length,
  omit,
  select,
}: Omit<DayProps, 'tasks'> & { length: number; omit?: string; select: (v: Span) => void }) {
  const [mode, set] = useState<'manual' | 'within' | 'all'>('manual')
  const valid = date >= today && length > 0 && length <= 1439
  if (mode === 'manual' || !valid)
    return (
      <button type="button" className="link find-slot" disabled={!valid} onClick={() => set('within')}>
        <Search size={16} />
        Cari waktu kosong
      </button>
    )
  const tasks = agenda(plan, date).filter((t) => t.id !== omit)
  const hours = hoursFor(plan, date)
  const free = capacity(plan, tasks, date, today, minute).free
  const { options, longest } = findSlots(tasks, hours, length, date === today ? minute : 0, mode === 'all')
  return (
    <section className="slot-results">
      <b>
        <Clock3 size={16} /> {duration(length)} · Jam aktif {range(hours)}
      </b>
      <small>Total kosong dalam jam aktif · {duration(free)}</small>
      {longest < length && (
        <small role="status">Belum cukup waktu dalam jam aktif. Celah terpanjang {duration(longest)}.</small>
      )}
      <div>
        {options.map((s) => (
          <button
            className="secondary"
            type="button"
            key={s.start}
            onClick={() => {
              select(s)
              set('manual')
            }}
          >
            {range(s)}
            {(s.start < hours.start || s.end > hours.end) && ' · Luar'}
          </button>
        ))}
      </div>
      {mode === 'all' && !options.length && (
        <small>Di luar jam aktif juga tidak ada rentang yang cukup.</small>
      )}
      <button className="link" type="button" onClick={() => set(mode === 'all' ? 'within' : 'all')}>
        {mode === 'all' ? 'Hanya jam aktif' : 'Cari di luar jam aktif'}
      </button>
      <button className="link" type="button" onClick={() => set('manual')}>
        Atur manual
      </button>
    </section>
  )
}
