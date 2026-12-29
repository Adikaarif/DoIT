import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import type { Span } from '@/lib/day'
import {
  AlarmClock,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Clock3,
  LockKeyhole,
  Pencil,
  Plus,
  Repeat2,
  Star,
  Trash2,
  Unlock,
  X,
} from 'lucide-react'
import {
  agenda,
  reminderTimes,
  reminderLabel,
  closed,
  perform,
  template,
  type Input,
  type Task,
  type Plan,
  type Result,
  type Fields,
} from '@/lib/planner'
import { add, time, range, minutes, duration, shortDate, days } from '@/lib/time'
import { Tile, icons, iconNames } from './views'
import { WorkPanel, TargetChoice } from './work-panel'
import { SlotFinder } from './day-plan'
import { target } from '@/lib/work'
import { incidents, type Incident } from '@/lib/insights'
import { DurationHint, EventButton } from './insights'

export function Modal({
  children,
  close,
  title,
  panel = false,
}: {
  children: ReactNode
  close: () => void
  title: string
  panel?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [small, collapse] = useState(false)
  const reduced = useReducedMotion()
  const folded = panel && small
  useLayoutEffect(() => {
    const el = ref.current!
    if (folded) el.show()
    else el.showModal()
    const background = document.querySelectorAll<HTMLElement>('body > main,body > header')
    if (folded) background.forEach((node) => (node.inert = true))
    el.scrollTop = 0
    const viewport = window.visualViewport
    function fit() {
      if (viewport && panel) {
        el.style.setProperty('--screen', viewport.height + 'px')
        el.style.setProperty(
          '--offset',
          Math.max(0, innerHeight - viewport.height - viewport.offsetTop) + 'px',
        )
      }
    }
    fit()
    viewport?.addEventListener('resize', fit)
    viewport?.addEventListener('scroll', fit)
    if (panel && !folded)
      el.querySelector<HTMLInputElement>('input[type="text"]')?.focus({ preventScroll: true })
    return () => {
      viewport?.removeEventListener('resize', fit)
      viewport?.removeEventListener('scroll', fit)
      if (folded) background.forEach((node) => (node.inert = false))
      el.close()
    }
  }, [folded, title, panel])
  return (
    <dialog
      ref={ref}
      className={panel ? 'task-panel' + (folded ? ' folded' : '') : undefined}
      onKeyDown={(e) => {
        if (folded && e.key === 'Escape') collapse(false)
      }}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          if (panel) collapse(true)
          else close()
        }
      }}
      aria-label={title}
    >
      <motion.div
        initial={
          reduced
            ? false
            : {
                opacity: 0,
                y: panel && matchMedia('(min-width: 901px)').matches ? 0 : 28,
                x: panel && matchMedia('(min-width: 901px)').matches ? 42 : 0,
              }
        }
        animate={{ opacity: 1, y: 0, x: 0 }}
        transition={{ duration: reduced ? 0 : 0.22 }}
        className="modal"
      >
        <div className="line modal-top">
          <h3>{title}</h3>
          {panel && (
            <button
              className="link fold"
              type="button"
              aria-expanded={!small}
              onClick={() => collapse(!small)}
            >
              {small ? <ChevronUp size={18} /> : <ChevronDown size={18} />} {small ? 'Lanjut isi' : 'Ciutkan'}
            </button>
          )}
          <button className="square" type="button" onClick={close} aria-label="Tutup">
            <X />
          </button>
        </div>
        {children}
      </motion.div>
    </dialog>
  )
}
type Props = {
  annotate: (e: Incident) => void
  direct?: { slot: Span; review: boolean }
  finish: boolean
  task?: Task
  date: string
  plan: Plan
  today: string
  minute: number
  close: () => void
  commit: (input: Input, preview: Result) => Promise<void>
  busy: boolean
  stale: boolean
  refresh: () => void
}
function initial(plan: Plan, date: string, minute: number) {
  let start = Math.ceil((minute + 1) / 15) * 15
  for (const task of agenda(plan, date)) if (start < task.end && start + 30 > task.start) start = task.end
  return start > 1409 ? { start: 1380, end: 1410 } : { start, end: start + 30 }
}
function TimePair({ s, e, set }: { s: number; e: number; set: (start: number, end: number) => void }) {
  return (
    <div className="pair">
      <label>
        Mulai
        <input
          type="time"
          value={Number.isFinite(s) ? time(s) : ''}
          required
          onChange={(v) => set(v.target.value ? minutes(v.target.value) : NaN, e)}
        />
      </label>
      <label>
        Selesai
        <input
          type="time"
          value={Number.isFinite(e) && e <= 1439 ? time(e) : ''}
          required
          onChange={(v) => set(s, v.target.value ? minutes(v.target.value) : NaN)}
        />
      </label>
    </div>
  )
}
export function Editor({
  annotate,
  direct,
  date,
  task: t,
  plan,
  today,
  minute,
  close,
  commit,
  busy,
  stale,
  refresh,
  finish,
}: Props) {
  const [mode, modeSet] = useState<'detail' | 'save' | 'delete' | 'move' | 'extend'>(
    t && !direct ? 'detail' : 'save',
  )
  const [advanced, expand] = useState(false)
  const [value, set] = useState<Fields>(() =>
    t
      ? { ...template(t), ...(direct ? { start: direct.slot.start, end: direct.slot.end } : {}) }
      : {
          ...(direct?.slot ?? initial(plan, date, date === today ? minute : 465)),
          title: '',
          fixed: false,
          icon: 0,
        },
  )
  const [day, setDay] = useState(date)
  const [support, link] = useState(!!t && !!plan.goals?.[date]?.ids.includes(t.id))
  const rule = plan.rules.find((r) => r.id === t?.rule)
  const [following, scope] = useState(false)
  const [repeat, repeatSet] = useState(rule ? (rule.days.length === 7 ? 'daily' : 'some') : 'once')
  const [selected, pick] = useState(rule?.days || [])
  const [extra, more] = useState(15)
  const [newTarget, setTarget] = useState<number>()
  const [key] = useState(() => crypto.randomUUID())
  const [draft, stage] = useState<Input | undefined>(() =>
    direct?.review && t ? { kind: 'save', key, date, id: t.id, value } : undefined,
  )
  const [manual, adjust] = useState<NonNullable<Input['manual']>>({})
  const [message, say] = useState('')
  const late = t && !closed(t) && date === today && minute >= t.end
  const start = value.start,
    end = value.end
  const setMode = (m: typeof mode) => {
    modeSet(m)
    say('')
    scope(false)
  }
  const run = (i: Input) => perform(plan, i, { date: today, minute })
  if (stale) {
    const current = t && agenda(plan, t.date).find((x) => x.id === t.id)
    return (
      <Modal title="Jadwal berubah" close={close}>
        <p>
          {current
            ? 'Versi terbaru · ' + current.title + ' · ' + range(current)
            : t
              ? 'Tugas ini sudah tidak tersedia.'
              : 'Ada perubahan di perangkat lain.'}
        </p>
        {(!t || current) && (
          <>
            <p>Isianmu masih tersimpan di formulir. Tinjau kembali sebelum menerapkan perubahan.</p>
            <div className="actions">
              <button className="secondary" onClick={close}>
                Batal
              </button>
              <button
                className="primary"
                onClick={() => {
                  if (current && direct?.review)
                    set((v) => ({ ...template(current), start: v.start, end: v.end }))
                  else if (current && t)
                    set((v) => ({
                      ...v,
                      starred: current.starred !== t.starred ? current.starred : v.starred,
                      fixed: current.fixed !== t.fixed ? current.fixed : v.fixed,
                    }))
                  if (current) link(!!plan.goals?.[day]?.ids.includes(current.id))
                  stage(undefined)
                  adjust({})
                  say('')
                  refresh()
                }}
              >
                Tinjau ulang
              </button>
            </div>
          </>
        )}
      </Modal>
    )
  }
  async function save(c: Input, res: Result) {
    if (busy) return
    try {
      say('')
      await commit(c, res)
    } catch (e) {
      say(
        'Perubahan belum tersimpan. ' +
          ((e as Error).message === 'Failed to fetch'
            ? 'Periksa koneksi lalu coba lagi.'
            : (e as Error).message),
      )
    }
  }
  function proceed(i: Input, review = false) {
    say('')
    const r = run(i)
    if (
      r.conflicts.length ||
      ((review ||
        r.changes.some((c) => c.important) ||
        (t?.running != null && ['move', 'stop'].includes(i.kind))) &&
        r.changes.length > 0 &&
        !r.error)
    ) {
      stage(i)
      return
    }
    if (r.error) {
      say(r.error)
      return
    }
    void save(i, r)
  }
  const base = { key, date: day, id: t?.id }
  const err = message && (
    <p className="warning" role="alert">
      {message}
    </p>
  )
  const choice = rule && (
    <div className="field">
      Terapkan untuk
      <div className="segments">
        {[false, true].map((x) => (
          <button type="button" key={String(x)} aria-pressed={following === x} onClick={() => scope(x)}>
            {x ? 'Tanggal ini dan seterusnya' : 'Tanggal ini saja'}
          </button>
        ))}
      </div>
      {following && (
        <small>
          Mulai {shortDate(day)}, jadwal mendatang dan pengecualiannya akan{' '}
          {mode === 'delete' ? 'dihapus' : 'mengikuti pola baru'}. Riwayat sebelumnya tetap ada.
        </small>
      )}
    </div>
  )
  if (draft) {
    const baseInput = { ...draft, resolve: undefined, manual: undefined }
    const raw = run(baseInput),
      conflict = raw.conflicts[0]
    const proposed = run({ ...draft, manual })
    const options = [
      ['shift', 'Geser otomatis'],
      ['shorten', 'Kurangi durasi'],
      ['manual', 'Atur manual'],
    ] as const
    const valid = !proposed.error
    const tasks = agenda(plan, conflict?.date || day).filter(
      (x) => (draft.work?.switch === 'move' ? x.running == null : x.id !== t?.id) && !closed(x),
    )
    return (
      <Modal close={close} title={conflict ? 'Jadwal bentrok' : 'Pratinjau perubahan'}>
        {conflict && (
          <>
            <p className="warning">
              {raw.error} {conflict.fixed ? 'Waktu tetap. ' : ''}
              {range(conflict)}
            </p>
            <div className="options">
              {options.map(([id, label]) => {
                const test = run({ ...baseInput, resolve: id })
                const invalid = id !== 'manual' && !!test.error
                return (
                  <button
                    key={id}
                    disabled={invalid}
                    aria-pressed={draft.resolve === id}
                    onClick={() => {
                      say('')
                      stage({ ...baseInput, resolve: id })
                    }}
                  >
                    {label}
                    {invalid && <small>{test.error}</small>}
                  </button>
                )
              })}
            </div>
          </>
        )}
        {draft.resolve === 'manual' && draft.value && (
          <div className="manual">
            <b>
              {draft.value.title} · {draft.weekdays?.length ? 'Pola baru' : 'Jam yang diusulkan'}
            </b>
            <TimePair
              s={draft.value.start}
              e={draft.value.end}
              set={(s, e) => {
                if (isFinite(s) && isFinite(e) && draft.value)
                  stage({ ...draft, value: { ...draft.value, start: s, end: e } })
              }}
            />
          </div>
        )}
        {draft.resolve === 'manual' &&
          conflict &&
          tasks.map((x) => (
            <div className="manual" key={x.id}>
              <b>
                {x.title} · {x.fixed ? 'Tetap' : 'Fleksibel'}
              </b>
              <TimePair
                s={(manual[x.id] || x).start}
                e={(manual[x.id] || x).end}
                set={(s, e) => {
                  if (isFinite(s) && isFinite(e)) adjust({ ...manual, [x.id]: { start: s, end: e } })
                }}
              />
            </div>
          ))}
        {valid && (
          <div className="review">
            <b>
              {shortDate(proposed.date)}
              {following || draft.weekdays?.length ? ' dan seterusnya' : ''}
            </b>
            {proposed.changes.map((c, i) => (
              <div key={i} className={c.important ? 'star-warning' : undefined}>
                {c.important && (
                  <b role="status">
                    <Star size={15} /> Tugas penting · {c.important}
                  </b>
                )}
                <strong>{c.name}</strong>
                <span>
                  {c.before}
                  <ArrowRight size={15} />
                  {c.after}
                </span>
                {c.minutes && <small>{c.minutes}</small>}
                {c.alert != null && <small>Pengingat sesuai jadwal · {c.alert || 'Tidak ada'}</small>}
              </div>
            ))}
            {draft.newTarget != null && <p>Target kerja setelah perubahan · {draft.newTarget} m</p>}
          </div>
        )}
        {!valid && (draft.resolve || !conflict) && <p className="warning">{proposed.error}</p>}
        {err}
        <div className="actions">
          <button
            className="secondary"
            onClick={() => {
              if (direct?.review) return close()
              stage(undefined)
              say('')
              adjust({})
            }}
          >
            {direct?.review ? 'Batalkan' : 'Kembali'}
          </button>
          <button
            className="primary"
            disabled={!valid || busy}
            onClick={() => save({ ...draft, manual }, proposed)}
          >
            {direct?.review && !conflict ? 'Simpan perubahan' : 'Terapkan'}
          </button>
        </div>
      </Modal>
    )
  }
  if (t && mode === 'detail') {
    const events = incidents(t, today, minute)
    return (
      <Modal close={close} title="Detail tugas">
        <div className="summary">
          <Tile index={t.icon} />
          <div>
            <h3>
              {t.starred && <Star size={17} className="gold" />} {t.title}
            </h3>
            {plan.goals?.[date]?.ids.includes(t.id) && <small>Pendukung · {plan.goals[date].title}</small>}
            <p>
              {shortDate(date)} · {range(t)}
            </p>
          </div>
        </div>
        <WorkPanel
          t={t}
          plan={plan}
          today={today}
          minute={minute}
          finish={finish}
          busy={busy}
          id={key}
          submit={proceed}
          move={() => setMode('move')}
          close={close}
        />
        <div className="detail-list">
          <p>
            <Clock3 />
            {duration(t.end - t.start)} · {t.fixed ? 'Tetap' : 'Fleksibel'}
          </p>
          {rule && (
            <p>
              <Repeat2 />
              {rule.days.length === 7 ? 'Setiap hari' : rule.days.map((d) => days[d]).join(', ')}
            </p>
          )}
          <p>
            <AlarmClock />
            {closed(t)
              ? 'Pengingat selesai'
              : t.sample
                ? 'Contoh tanpa notifikasi'
                : reminderTimes(t)
                    .filter((at) => {
                      const day = at < 0 ? add(date, -1) : date
                      return day > today || (day === today && (at + 1440) % 1440 >= minute)
                    })
                    .map(reminderLabel)
                    .join(' dan ') || 'Tidak ada pengingat berikutnya'}
          </p>
          <p>
            <CalendarDays />
            Rencana awal · {range(t.original)}
          </p>
        </div>
        {t.reopened?.map((r, i) => (
          <p key={i}>
            Penyelesaian {time(r.done)} dibatalkan pukul {time(r.at)} · {r.actual.activeMinutes ?? '—'} m
            aktif
          </p>
        ))}
        {events.length > 0 && (
          <div className="history">
            <b>Riwayat dan alasan</b>
            <small> Pilih kejadian untuk mencatat alasan.</small>
            {events.map((e) => (
              <EventButton key={e.id} event={e} edit={annotate} />
            ))}
          </div>
        )}
        {(closed(t) || late) && (
          <p className="notice">
            {t.done !== undefined
              ? 'Dicentang pukul ' +
                time(t.done) +
                ' · Selesai aktual ' +
                (t.actualEnd == null ? 'belum diketahui' : time(t.actualEnd))
              : t.skipped != null
                ? 'Dilewati pukul ' + time(t.skipped)
                : t.stopped !== undefined
                  ? 'Dihentikan pukul ' + time(t.stopped)
                  : 'Waktu habis. Apa langkah berikutnya?'}
          </p>
        )}
        {late && (
          <div className="options">
            <button
              onClick={() => {
                setTarget(undefined)
                setMode('extend')
              }}
            >
              Lanjut
            </button>
            <button onClick={() => setMode('move')}>Jadwalkan ulang</button>
            <button disabled={busy} onClick={() => proceed({ ...base, kind: 'stop' })}>
              Berhenti
            </button>
          </div>
        )}
        {err}
        {date >= today && t.running == null && (
          <div className="actions">
            <button className="danger icon-btn" aria-label="Hapus tugas" onClick={() => setMode('delete')}>
              <Trash2 size={17} />
            </button>
            <button className="secondary" onClick={() => setMode('save')}>
              <Pencil size={16} /> Edit
            </button>
            {date === today && t.done != null && (
              <button
                className="primary"
                disabled={busy}
                onClick={() => proceed({ ...base, kind: 'toggle' })}
              >
                <Check size={17} />
                {t.done !== undefined ? 'Batal selesai' : 'Selesai'}
              </button>
            )}
          </div>
        )}
      </Modal>
    )
  }
  if (t && mode === 'delete')
    return (
      <Modal close={close} title="Hapus tugas?">
        <p>Hapus “{t.title}” beserta pengingatnya?</p>
        {choice}
        {err}
        <div className="actions">
          <button className="secondary" onClick={close}>
            Batal
          </button>
          <button
            className="danger"
            disabled={busy}
            onClick={() => proceed({ ...base, kind: 'delete', following })}
          >
            Hapus
          </button>
        </div>
      </Modal>
    )
  if (t && mode === 'extend')
    return (
      <Modal close={close} title="Lanjutkan tugas">
        <p>{t.title} · mulai sekarang</p>
        <div className="segments">
          {[5, 10, 15, 30, 60].map((n) => (
            <button
              key={n}
              onClick={() => {
                more(n)
                setTarget(undefined)
              }}
              aria-pressed={n === extra}
            >
              +{n} m
            </button>
          ))}
        </div>
        <p className="notice">
          Batas baru · {minute + extra < 1440 ? time(minute + extra) : 'Melewati hari ini'}
        </p>
        <TargetChoice key={extra} task={t} extra={extra} set={setTarget} />
        {err}
        <div className="actions">
          <button className="secondary" onClick={close}>
            Batal
          </button>
          <button
            className="primary"
            disabled={busy}
            onClick={() =>
              proceed({ ...base, kind: 'extend', extra, newTarget: newTarget ?? target(t) }, true)
            }
          >
            Lanjut
          </button>
        </div>
      </Modal>
    )
  return (
    <Modal
      panel
      close={close}
      title={mode === 'move' ? 'Jadwalkan ulang' : t ? 'Edit tugas' : 'Tambah tugas'}
    >
      <form
        onInvalidCapture={(e) => {
          if ((e.target as HTMLElement).closest('.advanced')) expand(true)
        }}
        onSubmit={(e) => {
          e.preventDefault()
          if (!value.title.trim()) return say('Isi nama tugas.')
          if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start)
            return say('Periksa kembali rentang waktu.')
          const weeks = repeat === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : repeat === 'some' ? selected : []
          if ((!t || following) && repeat === 'some' && !weeks.length) {
            expand(true)
            return say('Pilih hari pengulangan.')
          }
          const c: Input = {
            ...base,
            kind: mode === 'move' ? 'move' : 'save',
            supporting: mode === 'save' && plan.goals?.[day] ? support : undefined,
            value:
              mode === 'save' && t?.target != null && value.target == null
                ? { ...value, target: end - start }
                : value,
            following,
            weekdays: !t || following ? weeks : [],
          }
          proceed(c, !!t && (following || (t.fixed && (start !== t.start || end !== t.end))))
        }}
      >
        {mode === 'save' ? (
          <>
            <div className="title-star">
              <label>
                Nama tugas
                <input
                  required
                  autoFocus
                  type="text"
                  maxLength={120}
                  pattern=".*\S.*"
                  title="Isi nama tugas dengan setidaknya satu karakter selain spasi."
                  placeholder="Apa yang ingin kamu kerjakan?"
                  value={value.title}
                  onChange={(e) => set({ ...value, title: e.target.value })}
                />
              </label>
              <button
                type="button"
                aria-label="Tugas penting"
                className="star-button"
                aria-pressed={!!value.starred}
                onClick={() => set({ ...value, starred: !value.starred })}
              >
                <Star size={21} />
              </button>
            </div>
            {choice}
          </>
        ) : (
          <p>
            {value.title} · {shortDate(day)}
          </p>
        )}
        {!t && (
          <label>
            Tanggal mulai
            <input
              type="date"
              min={today}
              required
              value={day}
              onChange={(e) => {
                setDay(e.target.value)
                link(false)
              }}
            />
          </label>
        )}
        {day < today && (
          <small className="warning" role="alert">
            Tanggal sudah lewat. Pilih tanggal baru untuk menyimpan isian ini.
          </small>
        )}
        {t && direct && (
          <button className="link" type="button" onClick={() => setMode('detail')}>
            Detail dan riwayat tugas
          </button>
        )}
        <TimePair
          s={start}
          e={end}
          set={(s, e) => {
            set({
              ...value,
              start: s,
              end: s !== start && Number.isFinite(s) ? Math.min(1439, s + Math.max(1, end - start || 30)) : e,
            })
          }}
        />
        <div className="durations">
          {[15, 30, 60].map((n) => (
            <button
              type="button"
              key={n}
              aria-pressed={end - start === n}
              disabled={!isFinite(start) || start + n >= 1440}
              onClick={() => set({ ...value, end: start + n })}
            >
              {n} m
            </button>
          ))}
          <label className="custom-length">
            <input
              type="number"
              aria-label="Durasi tugas dalam menit"
              min={1}
              max={1439}
              required
              value={end > start ? end - start : ''}
              onChange={(e) => set({ ...value, end: start + e.target.valueAsNumber })}
            />{' '}
            menit
          </label>
        </div>
        {end <= start && (
          <small role="alert" className="warning">
            Jam selesai harus setelah jam mulai.
          </small>
        )}
        {end > 1439 && (
          <small className="warning">
            Durasi melewati batas hari. Ubah jam mulai atau cari waktu kosong.
          </small>
        )}
        <DurationHint
          plan={plan}
          task={t}
          value={value}
          today={today}
          minute={minute}
          useMinutes={(n) => set({ ...value, end: start + n })}
        />
        <SlotFinder
          key={day}
          date={day}
          plan={plan}
          length={end - start}
          minute={minute}
          today={today}
          omit={t?.id}
          select={(s) => set({ ...value, ...s })}
        />
        {mode === 'save' && (
          <details
            className="advanced work-settings"
            open={advanced}
            onToggle={(e) => expand(e.currentTarget.open)}
          >
            <summary>Pengaturan lanjutan</summary>
            <div className="advanced-body">
              <div className="icon-picker">
                {icons.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={iconNames[i]}
                    aria-pressed={i === value.icon}
                    onClick={() => set({ ...value, icon: i })}
                  >
                    <Tile index={i} />
                  </button>
                ))}
              </div>
              {plan.goals?.[day] && (
                <label className="goal-link">
                  <input type="checkbox" checked={support} onChange={(e) => link(e.target.checked)} />
                  Dukung tujuan · {plan.goals[day].title}
                </label>
              )}
              <div>
                <b>
                  {value.goal === 'duration' ? 'Berbasis durasi' : 'Berbasis hasil'} · Target{' '}
                  {value.target ?? Math.max(0, end - start)} m
                </b>
                <div className="work-fields">
                  <label>
                    Jenis tujuan
                    <select
                      value={value.goal ?? 'result'}
                      onChange={(e) => set({ ...value, goal: e.target.value as Fields['goal'] })}
                    >
                      <option value="result">Berbasis hasil</option>
                      <option value="duration">Berbasis durasi</option>
                    </select>
                  </label>
                  <label className="work-check">
                    <input
                      type="checkbox"
                      checked={value.target != null}
                      onChange={(e) => set({ ...value, target: e.target.checked ? end - start : undefined })}
                    />
                    Sesuaikan target kerja aktif
                  </label>
                  {value.target != null && (
                    <>
                      <label>
                        Target aktif (menit)
                        <input
                          required
                          type="number"
                          min={1}
                          max={end - start}
                          value={Number.isFinite(value.target) ? value.target : ''}
                          onChange={(e) => set({ ...value, target: e.target.valueAsNumber })}
                        />
                      </label>
                      <small>Alokasi istirahat {Math.max(0, end - start - value.target)} menit</small>
                    </>
                  )}
                </div>
              </div>
              <div className="field">
                Sifat waktu
                <div className="segments">
                  <button
                    type="button"
                    onClick={() => set({ ...value, fixed: false })}
                    aria-pressed={!value.fixed}
                  >
                    <Unlock size={15} />
                    Fleksibel
                  </button>
                  <button
                    type="button"
                    onClick={() => set({ ...value, fixed: true })}
                    aria-pressed={value.fixed}
                  >
                    <LockKeyhole size={15} />
                    Tetap
                  </button>
                </div>
              </div>
              {(!t || following) && (
                <label>
                  Ulangi
                  <select value={repeat} onChange={(e) => repeatSet(e.target.value)}>
                    {!t && <option value="once">Tidak berulang</option>}
                    <option value="daily">Setiap hari</option>
                    <option value="some">Hari tertentu</option>
                  </select>
                </label>
              )}
              {(!t || following) && repeat === 'some' && (
                <div className="segments week">
                  {days.map((name, i) => (
                    <button
                      type="button"
                      key={i}
                      aria-pressed={selected.includes(i)}
                      onClick={() =>
                        pick(selected.includes(i) ? selected.filter((v) => v !== i) : [...selected, i].sort())
                      }
                    >
                      {name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </details>
        )}
        {err}
        <div className="actions">
          <button type="button" className="secondary" onClick={close}>
            Batal
          </button>
          <button
            className="primary"
            disabled={busy || (mode === 'move' && start === t?.start && end === t?.end)}
          >
            {t ? <Check size={17} /> : <Plus size={18} />}{' '}
            {busy ? 'Menyimpan…' : t ? 'Simpan perubahan' : 'Simpan tugas'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
