import { useEffect, useRef, useState } from 'react'
import {
  CalendarClock,
  Check,
  ChevronDown,
  Clock3,
  Ellipsis,
  GripHorizontal,
  LockKeyhole,
  Star,
  Target,
} from 'lucide-react'
import { closed, type Task } from '@/lib/planner'
import { gaps, timelineLanes, type Span } from '@/lib/day'
import { duration, range, time } from '@/lib/time'
import { paused } from '@/lib/work'
import type { ViewProps } from './views'

const scale = 2
type Drag = { task: Task; resize: boolean; slot: Span }
type Props = ViewProps & { version: number; edit: (t: Task | undefined, slot: Span, review: boolean) => void }

function proposed(t: Span, resize: boolean, dy: number): Span {
  const delta = Math.round(dy / (scale * 5)) * 5
  if (resize) return { start: t.start, end: Math.max(t.start + 1, Math.min(1439, t.end + delta)) }
  const shift = Math.max(-t.start, Math.min(1439 - t.end, delta))
  return { start: t.start + shift, end: t.end + shift }
}

export function Timeline({ ts, today, date, minute, open, edit, version, supporting, toggle, star }: Props) {
  const live = today === date
  const scroller = useRef<HTMLDivElement>(null)
  const board = useRef<HTMLDivElement>(null)
  const [drag, show] = useState<Drag>()
  const [cancelled, setCancelled] = useState(false)
  const initial = useRef(live ? minute : (ts[0]?.start ?? 480))
  const canEdit = date >= today
  const actions = useRef({ ts, edit, canEdit })
  useEffect(() => {
    actions.current = { ts, edit, canEdit }
  })
  function jump(minute: number) {
    if (scroller.current) scroller.current.scrollTop = Math.max(0, minute * scale - 68)
  }
  useEffect(() => {
    jump(initial.current)
  }, [])
  useEffect(() => {
    const grid = board.current!,
      frame = scroller.current!
    let gesture:
      | { task: Task; resize: boolean; y: number; x: number; scroll: number; touch: boolean; ready: boolean }
      | undefined
    let timer = 0,
      animation = 0,
      lastY = 0,
      suppress = false
    function reset() {
      window.clearTimeout(timer)
      cancelAnimationFrame(animation)
      gesture = undefined
      show(undefined)
    }
    function start(e: MouseEvent | TouchEvent) {
      if (gesture) {
        reset()
        return
      }
      suppress = false
      const touch = 'touches' in e
      if (touch ? e.touches.length !== 1 : e.button !== 0) return
      const target = (e.target as HTMLElement).closest<HTMLElement>('[data-gesture]')
      if (!target || !actions.current.canEdit) return
      const task = actions.current.ts.find((t) => t.id === target.dataset.id)
      if (!task || closed(task) || task.running != null) return
      const pos = touch ? e.touches[0] : e
      const resize =
        target.dataset.gesture === 'resize' ||
        (task.end - task.start >= 22 && pos.clientY >= target.getBoundingClientRect().bottom - 9)
      gesture = { task, resize, x: pos.clientX, y: pos.clientY, scroll: frame.scrollTop, touch, ready: false }
      setCancelled(false)
      if (touch)
        timer = window.setTimeout(() => {
          if (!gesture) return
          if (Math.abs(frame.scrollTop - gesture.scroll) > 6) return reset()
          gesture.ready = suppress = true
          show({ task, resize, slot: task })
        }, 420)
    }
    function current() {
      const g = gesture!
      return proposed(g.task, g.resize, lastY - g.y + frame.scrollTop - g.scroll)
    }
    function paint() {
      if (!gesture?.ready) return
      const rect = frame.getBoundingClientRect()
      const step = lastY < rect.top + 26 ? -6 : lastY > rect.bottom - 26 ? 6 : 0
      const before = frame.scrollTop
      frame.scrollTop += step
      if (step && frame.scrollTop !== before) animation = requestAnimationFrame(paint)
      show({ task: gesture.task, resize: gesture.resize, slot: current() })
    }
    function move(e: MouseEvent | TouchEvent) {
      const touch = 'touches' in e
      if (!gesture || gesture.touch !== touch) return
      if (touch && e.touches.length !== 1) return reset()
      const pos = touch ? e.touches[0] : e
      if (!gesture.ready) {
        if (Math.hypot(pos.clientY - gesture.y, pos.clientX - gesture.x) < 7) return
        if (touch) return reset()
        gesture.ready = suppress = true
      }
      if (e.cancelable) e.preventDefault()
      lastY = pos.clientY
      cancelAnimationFrame(animation)
      paint()
    }
    function end(e: MouseEvent | TouchEvent) {
      const touch = 'touches' in e
      if (!gesture || gesture.touch !== touch) return
      const { ready, task } = gesture
      if (!ready) return reset()
      if (e.cancelable) e.preventDefault()
      lastY = 'changedTouches' in e ? e.changedTouches[0].clientY : e.clientY
      const slot = current()
      reset()
      if (slot.start !== task.start || slot.end !== task.end) actions.current.edit(task, slot, true)
    }
    function click(e: MouseEvent) {
      if (suppress && e.detail) {
        e.preventDefault()
        e.stopPropagation()
      }
      suppress = false
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') reset()
    }
    function context(e: Event) {
      if (gesture) e.preventDefault()
    }
    grid.addEventListener('mousedown', start)
    grid.addEventListener('touchstart', start, { passive: true })
    grid.addEventListener('touchmove', move, { passive: false })
    grid.addEventListener('touchend', end)
    grid.addEventListener('touchcancel', reset)
    grid.addEventListener('contextmenu', context)
    grid.addEventListener('click', click, true)
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', end)
    window.addEventListener('blur', reset)
    window.addEventListener('keydown', escape)
    return () => {
      if (gesture) setCancelled(true)
      reset()
      grid.removeEventListener('mousedown', start)
      grid.removeEventListener('touchstart', start)
      grid.removeEventListener('touchmove', move)
      grid.removeEventListener('touchend', end)
      grid.removeEventListener('touchcancel', reset)
      grid.removeEventListener('contextmenu', context)
      grid.removeEventListener('click', click, true)
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', end)
      window.removeEventListener('blur', reset)
      window.removeEventListener('keydown', escape)
    }
  }, [version, today])
  const editTask = (t: Task) => (canEdit && !closed(t) && t.running == null ? edit(t, t, false) : open(t))
  const lanes = timelineLanes(ts)
  const free = gaps(ts, { start: 0, end: 1439 })
  return (
    <section className="time-card" aria-label="Timeline harian">
      <div className="time-tools">
        <label>
          <CalendarClock size={17} /> {ts.length} tugas <ChevronDown size={15} />
          <select
            aria-label="Pilih tugas untuk diedit"
            value=""
            onChange={(e) => {
              const t = ts.find((t) => t.id === e.target.value)
              if (t) {
                jump(t.start)
                editTask(t)
              }
            }}
          >
            <option value="" disabled>
              Pilih tugas
            </option>
            {ts.map((t) => (
              <option key={t.id} value={t.id}>
                {range(t)} · {t.title}
              </option>
            ))}
          </select>
        </label>
        <span role="status">{drag ? range(drag.slot) : 'WIB'}</span>
        {live && (
          <button className="link" onClick={() => jump(minute)}>
            <Clock3 size={16} /> Sekarang
          </button>
        )}
      </div>
      {cancelled && <p role="status">Jadwal diperbarui. Silakan ulangi gerakan.</p>}
      <div className="time-scroll" ref={scroller} tabIndex={0} role="region" aria-label="Jadwal 24 jam">
        <div className="time-grid" ref={board} style={{ height: 1440 * scale }}>
          {Array.from({ length: 24 }, (_, h) => (
            <div key={h} aria-hidden className="tick" style={{ top: h * 60 * scale }}>
              {(!live || Math.abs(h * 60 - minute) > 12) && <span>{time(h * 60)}</span>}
            </div>
          ))}
          {free
            .filter((g) => g.end > g.start)
            .map((g) => (
              <button
                key={g.start}
                disabled={!canEdit}
                className="free-time"
                style={{ top: g.start * scale, height: (g.end - g.start) * scale }}
                aria-label={'Waktu kosong ' + range(g)}
                onClick={(e) => {
                  const clicked = e.detail
                    ? Math.floor((e.clientY - e.currentTarget.getBoundingClientRect().top) / scale / 5) * 5
                    : 0
                  const start = Math.min(g.end - 1, g.start + Math.max(0, clicked))
                  edit(undefined, { start, end: Math.min(g.end, start + 30) }, false)
                }}
              >
                {g.end - g.start >= 22 && <span>+ Kosong {duration(g.end - g.start)}</span>}
              </button>
            ))}
          {ts.map((t, index) => {
            const { column, count } = lanes[index]
            const len = t.end - t.start,
              done = t.done != null
            const movable = canEdit && !closed(t) && t.running == null
            const status = done
              ? 'Selesai'
              : t.skipped != null
                ? 'Dilewati'
                : t.stopped != null
                  ? 'Dihentikan'
                  : t.running != null
                    ? 'Timer aktif'
                    : date < today || (live && minute >= t.end)
                      ? 'Waktu habis'
                      : paused(t)
                        ? 'Dijeda'
                        : live && minute >= t.start
                          ? 'Menunggu dimulai'
                          : ''
            return (
              <div
                key={t.id}
                className={
                  'time-block tone' +
                  t.icon +
                  (count > 1 ? ' shared-time' : '') +
                  (done ? ' finished' : '') +
                  (drag?.task.id === t.id ? ' moving' : '')
                }
                style={{
                  top: t.start * scale,
                  height: len * scale,
                  left: (100 * column) / count + '%',
                  right: (100 * (count - column - 1)) / count + '%',
                }}
              >
                <button
                  className="time-name"
                  data-id={t.id}
                  data-gesture="move"
                  aria-label={
                    (movable ? 'Edit ' : 'Buka ') +
                    t.title +
                    ' ' +
                    range(t) +
                    (t.fixed ? ' Tetap' : ' Fleksibel') +
                    ' ' +
                    status
                  }
                  title={t.title + ' · ' + range(t)}
                  onClick={() => editTask(t)}
                >
                  <strong>
                    {supporting.includes(t.id) && <Target size={14} />}
                    {t.fixed && <LockKeyhole size={14} />}
                    {t.starred && <Star className="small-star" size={14} fill="currentColor" />}
                    {len < 22 && time(t.start) + ' · '}
                    {t.title}
                  </strong>
                  {len >= 22 && (
                    <span>
                      {range(t)} · {t.fixed ? 'Tetap' : 'Fleksibel'}
                      {status && ' · ' + status}
                    </span>
                  )}
                </button>
                {len >= 22 && (
                  <div className="block-actions">
                    <button
                      className="star-button"
                      disabled={!canEdit}
                      aria-label={'Bintang ' + t.title}
                      aria-pressed={!!t.starred}
                      onClick={() => star(t)}
                    >
                      <Star size={18} />
                    </button>
                    <button aria-label={'Detail ' + t.title} onClick={() => open(t)}>
                      <Ellipsis size={18} />
                    </button>
                    <button
                      disabled={!live || (!done && closed(t))}
                      aria-label={(done ? 'Batalkan selesai ' : 'Selesaikan ') + t.title}
                      aria-pressed={done}
                      onClick={() => toggle(t)}
                    >
                      <span>{done && <Check size={14} />}</span>
                    </button>
                  </div>
                )}
                {movable && (
                  <button
                    data-id={t.id}
                    data-gesture="resize"
                    className="resize-time"
                    aria-label={'Ubah durasi ' + t.title}
                    title="Tarik untuk mengubah durasi"
                    onClick={() => editTask(t)}
                  >
                    <GripHorizontal size={18} />
                  </button>
                )}
              </div>
            )
          })}
          {live && (
            <div className="now-line" style={{ top: minute * scale }}>
              <b>{time(minute)}</b>
            </div>
          )}
          {drag && (
            <div
              className="time-ghost"
              style={{ top: drag.slot.start * scale, height: (drag.slot.end - drag.slot.start) * scale }}
            >
              <b>
                {range(drag.slot)} · {duration(drag.slot.end - drag.slot.start)}
              </b>
            </div>
          )}
        </div>
      </div>
      {canEdit && (
        <p className="time-hint">
          Seret blok atau tepi bawahnya. Di layar sentuh, tekan lama dulu. Ketuk blok untuk mengatur menit.
        </p>
      )}
    </section>
  )
}
