import { useState } from 'react'
import { Play, Pause, Check, Undo2 } from 'lucide-react'
import { type Input, type Task, closed, perform, type Plan } from '@/lib/planner'
import {
  elapsed,
  summary,
  breaksOf,
  paused,
  target,
  initialTarget,
  percent,
  undoable,
  reached,
} from '@/lib/work'
import { time, minutes, shortDate } from '@/lib/time'

type Action = NonNullable<Input['work']>
type Span = { start: number; end: number }

function Hour({
  label,
  value,
  set,
}: {
  label: string
  value?: number
  set: (n: number | undefined) => void
}) {
  return (
    <label>
      {label}
      <input
        type="time"
        value={value == null ? '' : time(value)}
        onChange={(e) => set(e.target.value ? minutes(e.target.value) : undefined)}
      />
    </label>
  )
}
function NumberField({ label, value, set }: { label: string; value?: number; set: (n: number) => void }) {
  return (
    <label>
      {label}
      <input
        type="number"
        min={0}
        max={1439}
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => set(e.target.valueAsNumber)}
      />
    </label>
  )
}
export function TargetChoice({ task, extra, set }: { task: Task; extra: number; set: (n: number) => void }) {
  const [choice, pick] = useState('keep')
  const [custom, change] = useState(target(task))
  const next = (v: string) => (v === 'add' ? target(task) + extra : v === 'custom' ? custom : target(task))
  return (
    <div className="work-fields">
      <label>
        Target kerja aktif
        <select
          value={choice}
          onChange={(e) => {
            pick(e.target.value)
            set(next(e.target.value))
          }}
        >
          <option value="keep">Pertahankan target saat ini</option>
          <option value="add">Tambahkan {extra} menit</option>
          <option value="custom">Sesuaikan sendiri</option>
        </select>
      </label>
      {choice === 'custom' && (
        <NumberField
          label="Total menit aktif"
          value={custom}
          set={(v) => {
            change(v)
            set(v)
          }}
        />
      )}
      <small>
        Target awal {initialTarget(task)} m · Setelah perubahan {next(choice)} m
      </small>
    </div>
  )
}

type Props = {
  t: Task
  plan: Plan
  today: string
  minute: number
  finish: boolean
  busy: boolean
  id: string
  submit: (c: Input, review?: boolean) => void
  move: () => void
  close: () => void
}
export function WorkPanel({ t, plan, today, minute, finish, busy, id, submit, move, close }: Props) {
  const past = t.date < today,
    now = past ? 1439 : minute
  const live = t.running != null,
    late = now >= t.end,
    waiting = t.actualStart == null
  const other = plan.items.find((x) => x.running != null && x.id !== t.id)
  const { active, pause, remaining, extra } = elapsed(t, now)
  type Screen = 'default' | 'finish' | 'correct' | 'start' | 'snooze' | 'switch' | 'early'
  const [screen, show] = useState<Screen>(finish && !closed(t) ? 'finish' : 'default')
  const [method, choose] = useState<'quick' | 'detail' | 'unknown'>('quick')
  const [start, from] = useState(t.actualStart)
  const [end, to] = useState(t.actualEnd)
  const [amount, change] = useState(t.activeMinutes)
  const [breaks, update] = useState(() => breaksOf(t))
  const [resume, pick] = useState<NonNullable<Action['resume']>>('keep')
  const [length, setLength] = useState(30)
  const [nextTarget, setTarget] = useState<number>()
  const [prior, shift] = useState<Span>()
  const [early, confirm] = useState<{ input: Input; active: number; task: Task }>()
  const [problem, warn] = useState('')
  const [backdate, back] = useState(false)
  const base = { key: id, id: t.id, date: t.date, kind: 'work' as const }
  const undo = undoable(t)
  const delta = resume === 'add' ? pause : resume === 'custom' ? now + length - t.end : 0
  const go = (w: Action, review = false) => {
    warn('')
    const input: Input = {
      ...base,
      work: w,
      ...(w.op === 'start'
        ? {
            extra: resume === 'custom' ? length : undefined,
            newTarget: delta > 0 ? (nextTarget ?? target(t)) : undefined,
          }
        : {}),
    }
    if (w.op === 'finish' || w.switch === 'finish') {
      const task = w.switch === 'finish' ? other! : t
      const test = perform(plan, { ...input, work: { ...w, early: true } }, { date: today, minute })
      const actual = test.plan.items.find((x) => x.id === task.id)?.activeMinutes
      if (!test.error && task.goal === 'duration' && actual != null && actual < target(task)) {
        confirm({ task, input, active: actual })
        show('early')
        return
      }
    }
    if (w.op === 'correct' || w.op === 'undo') {
      const check = perform(plan, input, { date: today, minute })
      if (check.error) return warn(check.error)
      const change = check.changes[0]
      preview({ input, before: change.before, after: change.after })
      return
    }
    submit(input, review)
  }
  const begin = (action?: Action['switch']) => {
    if (backdate && start == null) return warn('Isi jam mulai aktual.')
    if (other && !action) {
      show('switch')
      return
    }
    go(
      {
        op: 'start',
        start: backdate ? start : undefined,
        resume: paused(t) ? resume : undefined,
        switch: action,
        move: prior,
      },
      delta !== 0 || action === 'move',
    )
  }
  const detail = () => (
    <div className="work-fields">
      <div className="pair">
        <Hour label="Mulai aktual" value={start} set={from} />
        <Hour label="Selesai aktual" value={end} set={to} />
      </div>
      {breaks.map((b, i) => (
        <div className="pair" key={i}>
          <Hour
            label="Awal jeda"
            value={b.start}
            set={(n) => {
              if (n != null) update(breaks.map((x, j) => (j === i ? { ...x, start: n } : x)))
            }}
          />
          <Hour
            label="Akhir jeda"
            value={b.end}
            set={(n) => {
              if (n != null) update(breaks.map((x, j) => (j === i ? { ...x, end: n } : x)))
            }}
          />
          <button className="link" onClick={() => update(breaks.filter((_, j) => j !== i))}>
            Hapus
          </button>
        </div>
      ))}
      <button
        className="link"
        onClick={() => update([...breaks, { start: start ?? t.start, end: end ?? t.end }])}
      >
        + Tambah jeda
      </button>
    </div>
  )
  const button = (label: string, click: () => void, primary = false) => (
    <button type="button" className={primary ? 'primary' : 'secondary'} onClick={click}>
      {label}
    </button>
  )
  const [review, preview] = useState<{ input: Input; before: string; after: string }>()
  function body() {
    if (review)
      return (
        <>
          <b>Pratinjau perubahan waktu</b>
          <span>Sebelumnya · {review.before}</span>
          <span>Sesudah · {review.after}</span>
          {button('Terapkan', () => submit(review.input), true)}
          {button('Kembali', () => preview(undefined))}
        </>
      )
    if (screen === 'early' && early) {
      const a = early.task
      return (
        <>
          <b>Target durasi belum tercapai · {a.title}</b>
          <p>
            {early.active} dari {target(a)} menit aktif · Kurang {target(a) - early.active} menit
          </p>
          {button(
            'Tetap selesaikan',
            () => submit({ ...early.input, work: { ...early.input.work!, early: true } }, delta !== 0),
            true,
          )}
          {button('Jeda dan lanjutkan nanti', () =>
            a.running != null ? submit({ ...base, id: a.id, work: { op: 'pause' } }) : close(),
          )}
          {button('Jadwalkan ulang', () => (a.id === t.id ? move() : show('switch')))}
          {button('Lanjutkan sekarang', () =>
            a.running != null ? close() : paused(a) ? show('start') : begin(),
          )}
        </>
      )
    }
    if (screen === 'switch' && other) {
      if (other.date !== today || elapsed(other, now).extra > 0)
        return <p className="warning">Konfirmasi waktu sementara {other.title} sebelum berpindah.</p>
      return (
        <>
          <b>Timer lain sedang berjalan</b>
          <span>
            {other.title} · {elapsed(other, now).active} m aktif
          </span>
          <p>Setelah kamu memilih, timer {t.title} akan dimulai.</p>
          {button('Jeda', () => begin('pause'), true)}
          {button('Selesaikan', () => begin('finish'))}
          {button('Jadwalkan ulang', () => shift({ start: other.start, end: other.end }))}
          {prior && (
            <>
              <div className="pair">
                <Hour
                  label="Mulai baru"
                  value={prior.start}
                  set={(n) => n != null && shift({ ...prior, start: n })}
                />
                <Hour
                  label="Selesai baru"
                  value={prior.end}
                  set={(n) => n != null && shift({ ...prior, end: n })}
                />
              </div>
              {button('Tinjau perpindahan', () => begin('move'), true)}
            </>
          )}
          {button('Tetap mengerjakan tugas sebelumnya', close)}
        </>
      )
    }
    if (screen === 'start')
      return (
        <>
          {backdate && <Hour label="Jam mulai aktual" value={start} set={from} />}
          {paused(t) && (
            <>
              <b>
                Jeda {pause} m · Aktif {active} m
              </b>
              <span>
                Sisa jadwal {Math.max(0, t.end - now)} m · Sisa target {remaining} m
              </span>
              <select
                aria-label="Jadwal setelah jeda"
                value={resume}
                onChange={(e) => {
                  pick(e.target.value as typeof resume)
                  setTarget(undefined)
                }}
              >
                <option value="keep">Pertahankan jadwal</option>
                <option value="add">Tambahkan waktu jeda</option>
                <option value="custom">Atur durasi sendiri</option>
              </select>
              {resume === 'custom' && (
                <NumberField
                  label="Sisa durasi (menit)"
                  value={length}
                  set={(n) => {
                    setLength(n)
                    setTarget(undefined)
                  }}
                />
              )}
              <span>Batas baru · {t.end + delta < 1440 ? time(t.end + delta) : 'Periksa durasi'}</span>
              {delta > 0 && <TargetChoice key={delta} task={t} extra={delta} set={setTarget} />}
            </>
          )}
          {button(paused(t) ? 'Lanjutkan timer' : 'Catat mulai', () => begin(), true)}
        </>
      )
    if (screen === 'snooze')
      return (
        <>
          <b>Ingatkan lagi</b>
          <div className="segments">
            {([5, 10, 15] as const).map((delay) => (
              <button key={delay} onClick={() => go({ op: 'snooze', delay })}>
                {delay} menit
              </button>
            ))}
          </div>
        </>
      )
    if (screen === 'finish' && !waiting)
      return (
        <>
          <b>Konfirmasi waktu selesai</b>
          {late && button('Selesai sesuai jadwal', () => go({ op: 'finish', end: t.end }))}
          {!past && button('Baru saja selesai', () => go({ op: 'finish' }), true)}
          <Hour label="Tentukan sendiri" value={end} set={to} />
          {button('Konfirmasi jam selesai', () =>
            end == null ? warn('Isi jam selesai.') : go({ op: 'finish', end }),
          )}
          {late && live && !past && button('Masih mengerjakan', () => go({ op: 'continue' }))}
        </>
      )
    if (screen === 'finish' || screen === 'correct') {
      const correcting = screen === 'correct'
      return (
        <>
          <b>{correcting ? 'Koreksi waktu aktual' : 'Selesai tanpa timer'}</b>
          <select
            aria-label="Cara mencatat waktu"
            value={method}
            onChange={(e) => choose(e.target.value as typeof method)}
          >
            <option value="quick">{correcting ? 'Koreksi cepat' : 'Masukkan durasi saja'}</option>
            <option value="detail">{correcting ? 'Koreksi detail' : 'Masukkan jam mulai dan selesai'}</option>
            {!correcting && <option value="unknown">Selesaikan tanpa mencatat durasi</option>}
          </select>
          {method === 'detail' ? (
            detail()
          ) : method === 'quick' ? (
            <>
              <NumberField label="Durasi aktif (menit)" value={amount} set={change} />
              {correcting && t.actualStart == null && (
                <Hour label="Jam selesai aktual (opsional)" value={end} set={to} />
              )}
            </>
          ) : (
            <span>Durasi dan ketepatan waktu belum dinilai. Lengkapi melalui riwayat.</span>
          )}
          {button(
            correcting ? 'Pratinjau koreksi' : 'Konfirmasi selesai',
            () => {
              if (method === 'detail' && (start == null || end == null)) return warn('Isi kedua jam aktual.')
              if (method === 'quick' && amount == null && (!correcting || end == null))
                return warn('Isi durasi atau pilih tanpa durasi.')
              go(
                {
                  op: correcting ? 'correct' : 'finish',
                  ...(method === 'quick'
                    ? { active: amount, end: correcting ? end : undefined }
                    : method === 'detail'
                      ? { start, end, breaks }
                      : {}),
                },
                correcting,
              )
            },
            true,
          )}
        </>
      )
    }
    if (closed(t))
      return (
        <>
          {t.skipped == null && button('Koreksi waktu', () => show('correct'))}
          {t.corrections?.map((c) => (
            <div className="work-log" key={c.id}>
              <b>
                {c.undo ? 'Pembatalan' : 'Koreksi'} · {shortDate(c.date)} · {time(c.at)}
              </b>
              <div>
                {summary(c.before)} → {summary(c.after)}
              </div>
              {undo?.id === c.id && (
                <button className="link" onClick={() => go({ op: 'undo', correction: c.id }, true)}>
                  <Undo2 size={14} /> Batalkan koreksi
                </button>
              )}
            </div>
          ))}
        </>
      )
    if (t.date > today) return null
    if (past) return button('Konfirmasi selesai', () => show('finish'), true)
    if (late)
      return (
        <>
          {button(live ? 'Konfirmasi waktu selesai' : 'Selesai', () => show('finish'), true)}
          {live && button('Masih mengerjakan', () => go({ op: 'continue' }))}
        </>
      )
    if (live)
      return (
        <>
          {reached(t, now) && (
            <p className="notice" role="status">
              Target durasi tercapai · Sisa jadwal {t.end - now} m
            </p>
          )}
          <div className="pair">
            <button className="secondary" onClick={() => go({ op: 'pause' })}>
              <Pause size={16} /> Jeda
            </button>
            <button className="primary" onClick={() => go({ op: 'finish' })}>
              <Check size={16} /> Selesai
            </button>
          </div>
          {reached(t, now) && button('Lanjutkan', () => go({ op: 'ack' }))}
        </>
      )
    if (paused(t))
      return (
        <>
          {button('Lanjutkan', () => show('start'), true)}
          {button('Selesai', () => go({ op: 'finish' }))}
        </>
      )
    return (
      <>
        <button className="primary" onClick={() => begin()}>
          <Play size={15} /> Mulai sekarang
        </button>
        <div className="pair">
          {button('Saya sudah mulai', () => {
            back(true)
            show('start')
          })}
          {now >= t.start && button('Ingatkan lagi', () => show('snooze'))}
        </div>
        <div className="pair">
          {button('Jadwalkan ulang', move)}
          {button('Lewati', () => go({ op: 'skip' }))}
          {button('Selesai', () => show('finish'))}
        </div>
      </>
    )
  }
  return (
    <fieldset className="work-panel" disabled={busy}>
      <div className="work-meter">
        <b>
          {t.goal === 'duration' ? 'Berbasis durasi' : 'Berbasis hasil'} · Target {target(t)} m
        </b>
        <span>
          Target awal {initialTarget(t)} m · Alokasi istirahat {Math.max(0, t.end - t.start - target(t))} m
        </span>
        {closed(t) ? (
          <span>{summary(t)}</span>
        ) : (
          t.date <= today && (
            <>
              <strong>
                {active} m aktif · Sisa target {remaining} m
              </strong>
              <progress max={target(t)} value={active} />
              {t.actualStart != null && (
                <span>
                  Mulai {time(t.actualStart)} · {past ? 'Tanggal tugas' : 'Sekarang ' + time(now)} ·{' '}
                  {paused(t)
                    ? 'Jeda ' + pause + ' m'
                    : late
                      ? extra + ' m sementara'
                      : 'Sisa jadwal ' + (t.end - now) + ' m'}
                </span>
              )}
              {t.snooze != null && now < t.snooze && <span>Diingatkan lagi {time(t.snooze)}</span>}
            </>
          )
        )}
        {t.goal === 'duration' && (t.activeMinutes != null || live) && (
          <span>Pencapaian {percent(active, target(t))}</span>
        )}
      </div>
      {body()}
      {problem && (
        <p role="alert" className="warning">
          {problem}
        </p>
      )}
      {!review &&
        screen !== 'default' &&
        button('Kembali', () => {
          warn('')
          back(false)
          show('default')
        })}
    </fieldset>
  )
}
