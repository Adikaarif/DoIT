import { useMemo, useState } from 'react'
import { ArrowLeft, CalendarCheck2, CheckCircle2, ChevronRight, Download } from 'lucide-react'
import { journal, journalText, prompts } from '@/lib/journal'
import { shortDate } from '@/lib/time'
import type { Plan } from '@/lib/planner'
import type { Observation } from '@/lib/day'
import { Modal } from './editor'

function Scores({ values }: { values: Record<string, string> }) {
  return (
    <dl className="journal-scores">
      {Object.entries(values).map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

const empty = { start: '', ending: '', friction: '', action: '' }
const hints = {
  start: 'Misalnya target 09.00, terlihat 09.01',
  ending: 'Kapan terlihat? Apakah membantu?',
  friction: 'Perlu membuka detail, bingung soal jeda, atau draf hilang?',
  action: 'Apa yang ingin kamu ubah besok?',
}
type Props = {
  plan: Plan
  today: string
  minute: number
  busy: boolean
  close: () => void
  save: (from: string, date: string, value: Observation | null) => Promise<void>
}
export function Journal({ plan, today, minute, busy, close, save }: Props) {
  const [from, choose] = useState(plan.practice?.from ?? today)
  const report = useMemo(() => journal(plan, from, today, minute), [plan, from, today, minute])
  const [day, select] = useState<number>()
  const [draft, edit] = useState(empty)
  const [before, remember] = useState(empty)
  const [error, warn] = useState('')
  const [removing, confirmRemoval] = useState(false)
  const selected = day != null ? report?.days[day] : null
  const saved = selected?.note ?? empty
  const keys = Object.keys(prompts) as (keyof Observation)[]
  const stale = keys.some((key) => saved[key] !== before[key])
  const dirty = keys.some((key) => draft[key] !== before[key])
  function openDay(index: number) {
    const note = report?.days[index].note ?? empty
    remember(note)
    edit(note)
    select(index)
  }
  function download() {
    if (!report) return
    const link = document.createElement('a')
    const url = URL.createObjectURL(new Blob([journalText(report)], { type: 'text/plain;charset=utf-8' }))
    link.href = url
    link.download = 'DoIT-Jurnal-' + from + '.txt'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  }
  function back() {
    if (busy || (selected && dirty && !window.confirm('Tinggalkan perubahan yang belum disimpan?'))) return
    if (selected) {
      select(undefined)
      confirmRemoval(false)
      warn('')
    } else close()
  }
  return (
    <Modal key={selected?.date ?? 'week'} title="Jurnal 7 hari" close={back}>
      <div className="journal">
        {selected?.values && report ? (
          <form
            className="reason-form"
            onSubmit={async (e) => {
              e.preventDefault()
              if (stale || busy) return
              try {
                await save(from, selected.date, removing ? null : draft)
              } catch (e) {
                warn(
                  e instanceof TypeError
                    ? 'Belum tersimpan. Periksa koneksi dan coba lagi.'
                    : (e as Error).message,
                )
              }
            }}
          >
            <button type="button" className="link" onClick={back}>
              <ArrowLeft size={17} /> Rekap latihan
            </button>
            <strong>
              Hari {(day ?? 0) + 1} · {shortDate(selected.date)}
            </strong>
            <Scores values={selected.values} />
            <small>
              Dari Hari Ini, bisakah kamu mengenali tujuan, tugas berjalan, batas waktu dan tugas berikutnya?
              Catat waktu pesan terlihat terpisah dari waktu pekerjaan selesai.
            </small>
            {day === 6 && (
              <div className="journal-banner">
                <b>Tinjauan hari ketujuh</b>
                <p>
                  Apakah kedua pengingat membantu? Apakah jam aktif cukup fleksibel? Catat dampak yang kamu
                  rasakan dan satu perbaikan.
                </p>
              </div>
            )}
            {keys.map((key) => (
              <label key={key}>
                {prompts[key]}
                <textarea
                  maxLength={500}
                  rows={2}
                  placeholder={hints[key]}
                  disabled={busy || removing}
                  value={draft[key]}
                  onChange={(e) => edit({ ...draft, [key]: e.target.value })}
                />
              </label>
            ))}
            {stale ? (
              <div role="alert" className="warning">
                Catatan berubah di perangkat lain. Drafmu masih ada. Periksa catatan terbaru sebelum
                menyimpan.
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    remember(saved)
                    edit(saved)
                    confirmRemoval(false)
                    warn('')
                  }}
                >
                  Ganti draf dengan versi terbaru
                </button>
              </div>
            ) : (
              error && (
                <span role="alert" className="warning">
                  {error}
                </span>
              )
            )}
            <small>Isi minimal satu kolom. Catatan pribadi ikut dalam ekspor JSON.</small>
            {removing && <strong>Hapus catatan {shortDate(selected.date)} dari jurnal?</strong>}
            <div className="actions">
              {selected.note && (
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() => confirmRemoval(!removing)}
                >
                  {removing ? 'Batal' : 'Hapus'}
                </button>
              )}
              <button
                className={removing ? 'danger' : 'primary'}
                disabled={busy || stale || (!removing && (!dirty || !keys.some((key) => draft[key].trim())))}
              >
                {removing ? 'Ya, hapus' : 'Simpan catatan'}
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="journal-banner">
              <strong>
                <CalendarCheck2 size={19} /> Latihan lokal
              </strong>
              <p>Uji resmi belum dimulai. Pilih tujuh hari untuk ditinjau.</p>
            </div>
            <label className="field">
              Tanggal awal latihan
              <input type="date" value={from} max={today} onChange={(e) => choose(e.target.value)} />
            </label>
            {!report ? (
              <span role="alert">Pilih hari ini atau tanggal sebelumnya.</span>
            ) : (
              <>
                <strong>
                  {shortDate(from)} – {shortDate(report.end)}
                </strong>
                <small>
                  Rekap hingga {shortDate(report.to)} WIB · {report.recorded}/7 hari dicatat
                </small>
                {today <= report.end && (
                  <button
                    className="primary"
                    onClick={() => openDay(report.days.findIndex((d) => d.date === today))}
                  >
                    {plan.practice?.entries[today] ? 'Lihat catatan hari ini' : 'Catat hari ini'}
                  </button>
                )}
                <Scores values={report.totals} />
                <small>
                  Tugas contoh dikecualikan. Waktu sementara belum masuk menit aktif. Lebih banyak tugas
                  selesai saja belum menunjukkan peningkatan produktivitas.
                </small>
                <div className="journal-days">
                  {report.days.map(({ date, values, note }, i) => (
                    <button key={date} disabled={!values} onClick={() => openDay(i)}>
                      <b>{i + 1}</b>
                      <span>
                        {shortDate(date)}
                        {date === today ? ' · Hari ini' : ''}
                        <small>
                          {!values ? 'Belum berlangsung' : note ? 'Sudah dicatat' : 'Belum dicatat'}
                        </small>
                      </span>
                      {note ? <CheckCircle2 color="var(--green)" /> : values && <ChevronRight />}
                    </button>
                  ))}
                </div>
                <button className="secondary" onClick={download}>
                  <Download /> Unduh rekap TXT
                </button>
                <small>Berkas pribadi berisi angka dan catatan tanpa enkripsi. Simpan di tempat aman.</small>
              </>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
