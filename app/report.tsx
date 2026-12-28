import { useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, ChartNoAxesCombined, CheckCircle2, Target } from 'lucide-react'
import { motion } from 'framer-motion'
import { reportFor, delta, bounds, type Period, type Window, type Summary } from '@/lib/report'
import { type Plan, type Task } from '@/lib/planner'
import { distribution, kinds, type Incident } from '@/lib/insights'
import { add, display, shortDate, time } from '@/lib/time'
import { percent } from '@/lib/work'
import { DayOverview } from './day-plan'
import { Basis, EventButton, numberID } from './insights'
import { Results } from './views'

export const periods = { day: 'Harian', week: 'Mingguan', month: 'Bulanan' }
function label(w: Window) {
  return (
    (w.from === w.to ? '' : shortDate(w.from) + ' – ') +
    shortDate(w.to) +
    (w.minute < 1440 ? ' · ' + time(w.minute) + ' WIB' : ' · penuh')
  )
}
const signed = (value: number) => (value >= 0.05 ? '+' : '') + numberID(Math.abs(value) < 0.05 ? 0 : value)
function score(n: number, d: number, empty = 'Belum ada data') {
  return d ? n + '/' + d + ' (' + percent(n, d) + ')' : empty
}
function Comparison({ current: a, other: b }: { current: Summary; other: Summary }) {
  function row(
    title: string,
    now: number | null,
    then: number | null,
    total?: number,
    base?: number,
    unit = '',
  ) {
    const diff = now == null || then == null ? null : delta(now, then, total, base)
    const render = (n: number | null, d?: number) =>
      n == null ? '—' : d === undefined ? numberID(n) + unit : score(n, d, '—')
    return (
      <tr>
        <th scope="row">{title}</th>
        <td>{render(now, total)}</td>
        <td>{render(then, base)}</td>
        <td>{diff == null ? '—' : signed(diff) + (total !== undefined ? ' pp' : unit)}</td>
      </tr>
    )
  }
  return (
    <>
      <table className="metrics">
        <thead>
          <tr>
            <th>Indikator</th>
            <th>Dipilih</th>
            <th>Sebelum</th>
            <th>Selisih</th>
          </tr>
        </thead>
        <tbody>
          {row('Tugas selesai', a.done, b.done)}
          {row('Progres', a.done, b.done, a.total, b.total)}
          {row('Tepat · awal', a.original.onTime, b.original.onTime, a.original.count, b.original.count)}
          {row('Tepat · terakhir', a.latest.onTime, b.latest.onTime, a.latest.count, b.latest.count)}
          {row('Tujuan tercapai', a.achieved, b.achieved, a.goals, b.goals)}
          {row('Hari dengan tujuan', a.goals, b.goals, a.days.length, b.days.length)}
          {row('Diperpanjang', a.extended, b.extended)}
          {row('Dijadwalkan ulang', a.moved, b.moved)}
          {row('Dihentikan', a.stopped, b.stopped)}
          {row('Dilewati', a.skipped, b.skipped)}
          {row('Jam selesai belum diketahui', a.unknown, b.unknown)}
          {row('Durasi belum diketahui', a.done - a.measured, b.done - b.measured)}
          {row('Menit aktif', a.measured ? a.active : null, b.measured ? b.active : null)}
          {row('Target durasi', a.timed, b.timed, a.target, b.target)}
          {row('Selisih estimasi rata-rata (menit)', a.estimateGap, b.estimateGap)}
        </tbody>
      </table>
      <small>
        pp = poin persentase. Tanda — berarti data belum cukup. Menit aktif memakai tugas selesai dengan
        durasi tercatat. Target durasi membandingkan total menit aktif dan target terakhir tugas berbasis
        durasi. Selisih estimasi memakai waktu aktif dikurangi target awal tugas berbasis hasil.
      </small>
    </>
  )
}

function Trend({ summary, focus }: { summary: Summary; focus: (day: string) => void }) {
  const [selected, set] = useState<string>()
  const day =
    summary.days.find((d) => d.date === selected) ??
    summary.days.findLast((d) => d.original.count || d.latest.count) ??
    summary.days.at(-1)!
  const index = summary.days.indexOf(day)
  return (
    <section className="box trend-card">
      <h3>Tren ketepatan harian</h3>
      <div className="trend-legend">
        <button className="link" onClick={() => focus(day.date)}>
          {shortDate(day.date)} <ArrowRight size={16} />
        </button>
        <span aria-live="polite">Awal · {score(day.original.onTime, day.original.count)}</span>
        <span aria-live="polite">Terakhir · {score(day.latest.onTime, day.latest.count)}</span>
      </div>
      <div className="plot">
        <div className="plot-labels" aria-hidden>
          <span>100%</span>
          <span>50%</span>
          <span>0%</span>
        </div>
        <div className="plot-data">
          {summary.days.map((d, i) => (
            <div key={d.date} className={i === index ? 'highlight' : ''} aria-hidden>
              {[d.original, d.latest].map((v, k) => (
                <i
                  key={k}
                  style={{
                    height: v.count ? (100 * v.onTime) / v.count + '%' : 0,
                    visibility: v.count ? 'visible' : 'hidden',
                  }}
                />
              ))}
              {(i === 0 ||
                i === summary.days.length - 1 ||
                summary.days.length <= 8 ||
                (i % 5 === 0 && i < summary.days.length - 2)) && <small>{Number(d.date.slice(-2))}</small>}
            </div>
          ))}
          {summary.days.length > 1 && (
            <input
              type="range"
              min="0"
              max={summary.days.length - 1}
              value={index}
              aria-label="Tanggal pada grafik"
              aria-valuetext={shortDate(day.date)}
              onChange={(e) => set(summary.days[e.target.valueAsNumber].date)}
            />
          )}
        </div>
      </div>
      <small>Geser di grafik untuk memilih hari. Ruang kosong berarti belum ada data.</small>
      <details open={summary.days.length <= 7}>
        <summary>Rincian per hari</summary>
        <p>Pilih tanggal untuk melihat tugasnya. Setiap tugas yang dinilai berbobot sama.</p>
        <table className="trend">
          <thead>
            <tr>
              <th>Hari</th>
              <th>Jadwal awal</th>
              <th>Jadwal terakhir</th>
            </tr>
          </thead>
          <tbody>
            {summary.days.map((d) => (
              <tr key={d.date}>
                <th scope="row">
                  <button
                    className="link"
                    aria-label={'Lihat ' + display(d.date)}
                    onClick={() => focus(d.date)}
                  >
                    {display(d.date, { day: 'numeric', month: 'short' })}
                  </button>
                </th>
                {[d.original, d.latest].map(({ count, onTime }, i) => (
                  <td key={i}>
                    {score(onTime, count)}
                    {count > 0 && (
                      <div aria-hidden>
                        <i style={{ width: (100 * onTime) / count + '%' }} />
                      </div>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  )
}

type Edit = (event: Incident) => void
function Causes({ events, annotate }: { events: Incident[]; annotate: Edit }) {
  const [filter, set] = useState('Semua')
  const filtered = events.filter((e) => filter === 'Semua' || e.kind === filter)
  const { counts, filled, missing } = distribution(filtered)
  return (
    <section className="box causes">
      <div className="line">
        <h3>Alasan kejadian</h3>
        <select aria-label="Jenis kejadian" value={filter} onChange={(e) => set(e.target.value)}>
          {['Semua', ...kinds].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </div>
      {!filtered.length ? (
        <p>Tidak ada kejadian</p>
      ) : (
        <>
          <p>
            {filled} dari {filtered.length} terisi · {missing} belum diisi
          </p>
          {!filled ? (
            <p>Belum ada alasan yang tercatat</p>
          ) : (
            <>
              {counts.map(({ cause, count }) => (
                <div key={cause} className="cause">
                  <span>{cause}</span>
                  <b>{score(count, filled)}</b>
                  <div>
                    <i style={{ width: (100 * count) / filled + '%' }} />
                  </div>
                </div>
              ))}
              <small>Persentase hanya memakai kejadian dengan alasan utama.</small>
            </>
          )}
          <details>
            <summary>Riwayat kejadian · {filtered.length}</summary>
            {filtered.map((e) => (
              <EventButton key={e.task.id + ':' + e.id} event={e} showTask edit={annotate} />
            ))}
          </details>
        </>
      )}
    </section>
  )
}

type Props = {
  plan: Plan
  date: string
  today: string
  minute: number
  period: Period
  setPeriod: (p: Period) => void
  open: (t: Task) => void
  select: (date: string) => void
  annotate: Edit
  openDay: (p: 'goal' | 'hours') => void
}
export function Evaluation({
  plan,
  date,
  today,
  minute,
  period,
  setPeriod,
  open,
  select,
  annotate,
  openDay,
}: Props) {
  const {
    current: a,
    previous: b,
    full,
    events,
    suggestions,
  } = useMemo(() => reportFor(plan, date, period, today, minute), [plan, date, period, today, minute])
  const next = add(bounds(date, period).to, 1)
  const change = a.done - b.done
  const lead = distribution(events).counts[0]
  const original = a.original,
    latest = a.latest
  const difference = delta(latest.onTime, original.onTime, latest.count, original.count)
  return (
    <div className="analysis">
      <div className="period-controls">
        <div className="view-picker" role="group" aria-label="Periode evaluasi">
          {(Object.keys(periods) as Period[]).map((p) => (
            <button key={p} aria-pressed={p === period} onClick={() => setPeriod(p)}>
              {period === p && <motion.span layoutId="period" transition={{ duration: 0.14 }} />}
              {periods[p]}
            </button>
          ))}
        </div>
        <div>
          <button className="square" aria-label="Periode sebelumnya" onClick={() => select(b.window.to)}>
            <ArrowLeft />
          </button>
          <button
            className="square"
            aria-label="Periode berikutnya"
            disabled={next > today}
            onClick={() => select(next <= today && bounds(next, period).to >= today ? today : next)}
          >
            <ArrowRight />
          </button>
        </div>
      </div>
      <section className="box report-head">
        <div className="report-period">
          <ChartNoAxesCombined />
          <div>
            <b>{label(a.window)}</b>
            <small>Dibandingkan dengan {label(b.window)}</small>
          </div>
        </div>
        <div className="summary-grid">
          <div>
            <strong>
              <CheckCircle2 /> Progres tugas
            </strong>
            <b>{score(a.done, a.total, 'Belum ada tugas')}</b>
            <span>
              {b.done
                ? signed(change) + ' tugas selesai (' + signed((100 * change) / b.done) + '%)'
                : 'Sebelumnya belum ada tugas selesai.'}
            </span>
          </div>
          <div>
            <strong>
              <Target /> Tujuan utama
            </strong>
            <b>{score(a.achieved, a.goals, 'Tidak ada tujuan yang ditetapkan')}</b>
            <span>Hari dengan tujuan · {score(a.goals, a.days.length)}</span>
          </div>
        </div>
        <div className="work-scores">
          {[original, latest].map(({ onTime, count }, i) => (
            <div key={i}>
              Tepat waktu · {i ? 'terakhir' : 'awal'}
              <strong>{count ? percent(onTime, count) : 'Belum ada data'}</strong>
              {count ? onTime + ' dari ' + count + ' tugas' : 'Belum ada tugas yang dinilai'}
            </div>
          ))}
        </div>
        <small>
          Setiap batas dinilai terpisah.{' '}
          {a.unknown > 0
            ? a.unknown + ' tugas selesai tanpa jam aktual belum dinilai.'
            : 'Tugas yang belum selesai dinilai setelah melewati batas.'}
        </small>
      </section>
      {period !== 'day' && (
        <Trend
          key={a.window.from + period}
          summary={a}
          focus={(day) => {
            select(day)
            setPeriod('day')
          }}
        />
      )}
      <section className="box comparisons">
        <h3>{full ? 'Perbandingan setara' : 'Perbandingan periode'}</h3>
        <p>
          {label(a.window)}
          <br />
          Sebelum · {label(b.window)}
        </p>
        {full && period === 'month' && a.window.to.slice(-2) > b.window.to.slice(-2) && (
          <small>Bulan sebelumnya lebih pendek. Pembanding berhenti pada akhir bulan tersebut.</small>
        )}
        <Comparison current={a} other={b} />
        {full && (
          <>
            <h4>Seluruh periode sebelumnya</h4>
            <p>{label(full.window)}</p>
            <b>
              {full.done
                ? a.done +
                  ' dari ' +
                  full.done +
                  ' tugas selesai (' +
                  percent(a.done, full.done) +
                  ' dari total sebelumnya)'
                : 'Tidak ada tugas selesai pada periode sebelumnya.'}
            </b>
            <details>
              <summary>Lihat indikator periode penuh</summary>
              <Comparison current={a} other={full} />
            </details>
            <small>
              Hasil mengikuti jam aktual yang dikonfirmasi. Tanpa jam selesai, progres menggunakan waktu
              pencatatan. Riwayat lama tanpa tanggal tindakan atau waktu pembuatan bisa membuat pembanding
              setara kurang lengkap.
            </small>
          </>
        )}
      </section>
      {period === 'day' && (
        <DayOverview
          plan={plan}
          date={date}
          tasks={a.tasks}
          today={today}
          minute={minute}
          report
          open={openDay}
        />
      )}
      <section className="box findings">
        <h3>Pola waktu</h3>
        {difference === null ? (
          <p>Belum cukup data untuk membandingkan kedua batas waktu.</p>
        ) : (
          <p>
            Ketepatan terhadap jadwal terakhir{' '}
            {Math.abs(difference) < 0.05
              ? 'sama dengan'
              : numberID(Math.abs(difference)) +
                ' poin persentase ' +
                (difference > 0 ? 'lebih tinggi dari' : 'lebih rendah dari')}{' '}
            jadwal awal. Jumlah tugas yang dinilai masing-masing {latest.count} dan {original.count}.
          </p>
        )}
        {lead && (
          <p>
            Alasan teratas yang kamu isi · {lead.cause} ({lead.count} dari {distribution(events).filled}{' '}
            kejadian beralasan).
          </p>
        )}
        <h4>Durasi berdasarkan riwayat</h4>
        <small>
          Sesi selesai dengan durasi tercatat hingga {shortDate(a.window.to > today ? today : a.window.to)}.
          Dicocokkan lewat rutinitas atau nama dan jenis tujuan. Data contoh dikecualikan.
        </small>
        {suggestions.length ? (
          suggestions.map((s) => (
            <div key={s.signature} className="duration-hint">
              <strong>
                {s.title} · {s.goal === 'duration' ? 'Berbasis durasi' : 'Berbasis hasil'}
              </strong>
              <Basis s={s} />
              {s.count >= 5 && Math.round(s.minutes) > 0 && (
                <p>
                  Saran · Coba alokasikan {Math.round(s.minutes)} menit pada sesi berikutnya. Pilihan tersedia
                  saat mengatur tugas.
                </p>
              )}
            </div>
          ))
        ) : (
          <p>Estimasi awal tersedia setelah 3 sesi yang cocok.</p>
        )}
      </section>
      <Causes events={events} annotate={annotate} />
      <Results ts={a.tasks} open={open} />
    </div>
  )
}
