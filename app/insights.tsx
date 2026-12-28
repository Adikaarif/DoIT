import { useMemo, useState } from 'react'
import { Clock3, ListChecks } from 'lucide-react'
import { causes, durationHistory, type Incident, type Reason, type Suggestion } from '@/lib/insights'
import { shortDate } from '@/lib/time'
import type { Plan, Task, Fields } from '@/lib/planner'

export function numberID(n: number) {
  return n.toLocaleString('id-ID', { maximumFractionDigits: 1 })
}
export function Basis({ s }: { s: Suggestion }) {
  const delta = s.minutes - s.estimate
  return (
    <>
      <b>
        <Clock3 size={16} />
        {s.count < 5 ? 'Estimasi awal' : 'Median aktif'} · {numberID(s.minutes)} menit
      </b>
      <small>
        {s.count} sesi · {shortDate(s.from)}
        {s.until !== s.from ? ' – ' + shortDate(s.until) : ''}
      </small>
      <span>
        Median target awal {numberID(s.estimate)} menit.{' '}
        {delta
          ? numberID(Math.abs(delta)) + ' menit ' + (delta > 0 ? 'di atas' : 'di bawah') + ' target.'
          : 'Sesuai target.'}
      </span>
      {s.count < 5 && <small>Data masih terbatas. Rekomendasi tersedia mulai 5 sesi.</small>}
    </>
  )
}
export function DurationHint({
  plan,
  value,
  task,
  today,
  minute,
  useMinutes,
}: {
  plan: Plan
  value: Fields
  task?: Task
  today: string
  minute: number
  useMinutes: (n: number) => void
}) {
  const history = useMemo(() => durationHistory(plan, today, minute), [plan, today, minute])
  const [dismissed, hide] = useState('')
  const s = history.match({ ...value, rule: task?.rule })
  if (!s || !value.title.trim() || s.signature === dismissed) return null
  const n = Math.round(s.minutes)
  const valid = n > 0 && value.start + n <= 1439
  return (
    <aside className="duration-hint" aria-label="Riwayat durasi">
      <Basis s={s} />
      {s.count >= 5 && n > 0 && (
        <>
          <div>
            <button type="button" className="secondary" disabled={!valid} onClick={() => useMinutes(n)}>
              Gunakan {n} menit
            </button>
            <button type="button" className="link" onClick={() => hide(s.signature)}>
              Abaikan
            </button>
          </div>
          {!valid && <small>Sesuaikan jam mulai agar durasi muat dalam hari ini.</small>}
        </>
      )}
    </aside>
  )
}

export function EventButton({
  event,
  edit,
  showTask = false,
}: {
  event: Incident
  edit: (e: Incident) => void
  showTask?: boolean
}) {
  const { task, kind, detail, reason } = event
  return (
    <button type="button" className="event-entry" onClick={() => edit(event)}>
      <span>
        {showTask && (
          <strong>
            {task.title} · {shortDate(task.date)}
          </strong>
        )}
        <b>{kind}</b> · {detail}
        <small>
          {reason?.cause ?? 'Belum diisi'}
          {reason?.note && ' · ' + reason.note}
        </small>
      </span>
      <ListChecks size={20} />
    </button>
  )
}
export function ReasonForm({
  event,
  save,
  busy,
  stale,
  close,
}: {
  event: Incident
  save: (r: Reason) => Promise<void>
  busy: boolean
  stale: boolean
  close: () => void
}) {
  const [cause, setCause] = useState(event.reason?.cause ?? '')
  const [note, setNote] = useState(event.reason?.note ?? '')
  const [error, show] = useState('')
  return (
    <form
      className="reason-form"
      onSubmit={async (e) => {
        e.preventDefault()
        try {
          await save({ cause: (cause || undefined) as Reason['cause'], note: note.trim() })
        } catch (e) {
          show((e as Error).message)
        }
      }}
    >
      <div>
        <strong>{event.task.title}</strong>
        <p>
          {shortDate(event.task.date)} · {event.kind}
          <br />
          {event.detail}
        </p>
      </div>
      <label>
        Alasan utama
        <select value={cause} onChange={(e) => setCause(e.target.value)}>
          <option value="">Belum diisi</option>
          {causes.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        Catatan tambahan (opsional)
        <textarea maxLength={500} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <small>Hanya alasan utama yang dihitung dalam statistik. Catatan bisa dilengkapi nanti.</small>
      {(error || stale) && (
        <p role="alert" className="warning">
          {stale ? 'Riwayat berubah. Periksa kembali kejadian sebelum menyimpan.' : error}
        </p>
      )}
      <div className="actions">
        <button type="button" className="secondary" onClick={close}>
          Batal
        </button>
        <button className="primary" disabled={busy || stale}>
          Simpan alasan
        </button>
      </div>
    </form>
  )
}
