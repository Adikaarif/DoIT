'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  CalendarDays,
  ChartNoAxesColumn,
  Bell,
  ChevronDown,
  ChevronRight,
  Plus,
  Trash2,
  LogOut,
  MonitorSmartphone,
  Download,
  NotebookPen,
  ArrowRight,
  AlarmClock,
  Sun,
  MoonStar,
  TriangleAlert,
  List,
  GanttChart,
} from 'lucide-react'
import { motion, AnimatePresence, MotionConfig } from 'framer-motion'
import { agenda, perform, type Task, type Plan, type Result, type Input } from '@/lib/planner'
import { clock, display } from '@/lib/time'
import { elapsed, paused, reached } from '@/lib/work'
import { Editor, Modal } from './editor'
import { ExportPanel } from './export-panel'
import { Journal } from './journal'
import { DayForm, DayOverview } from './day-plan'
import type { Planning } from '@/lib/day'
import { SignIn, Sessions, ProfileName, account, type Access } from './account'
import { Focus, Calendar, Agenda, Progress } from './views'
import { Evaluation, periods } from './report'
import type { Period } from '@/lib/report'
import { incidents, type Incident } from '@/lib/insights'
import { ReasonForm } from './insights'
import { Timeline } from './timeline'
import type { Span } from '@/lib/day'

function usePreference(key: string, initial: () => boolean) {
  const [active, set] = useState(false)
  useEffect(() => {
    try {
      const value = localStorage.getItem(key)
      set(value === null ? initial() : value === 'true')
    } catch {
      set(initial())
    }
  }, [key])
  return [
    active,
    (v: boolean) => {
      set(v)
      try {
        localStorage.setItem(key, String(v))
      } catch {
        /* Preferensi tetap berlaku di tab ini. */
      }
    },
  ] as const
}

type State = {
  displayName?: string | null
  version: number
  data: Plan
  now: number
  vapid: string
  pushMode: 'detail' | 'private'
  worker: 'offline' | 'paused' | 'ready'
  pushEnabled: boolean
  subscribed: boolean
  local: boolean
}
async function post(body: object) {
  const res = await fetch('/api/planner', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || 'Belum tersimpan.')
  return data
}
async function registration() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window))
    throw new Error('Web Push belum tersedia. Di iPhone gunakan HTTPS dan buka dari Layar Utama.')
  await navigator.serviceWorker.register('/sw.js')
  return navigator.serviceWorker.ready
}
function Notifications({
  state,
  reload,
  close,
}: {
  state: State
  reload: () => Promise<void>
  close: () => void
}) {
  const [message, set] = useState('')
  const [busy, lock] = useState(false)
  const [mode, chooseMode] = useState(state.pushMode)
  const supported = 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator
  const [permission, permissionChanged] = useState(supported ? Notification.permission : 'default')
  const [missing, setMissing] = useState(false)
  const active = state.subscribed && supported && permission === 'granted' && !missing
  const available = state.pushEnabled && !!state.vapid
  useEffect(() => {
    if (!supported) return
    const check = async () => {
      permissionChanged(Notification.permission)
      if (state.subscribed) {
        const reg = await navigator.serviceWorker.getRegistration()
        setMissing(!(await reg?.pushManager.getSubscription()))
      }
    }
    void check().catch(() => setMissing(true))
  }, [supported, state.subscribed])

  async function handle(action: 'test' | 'subscribe' | 'unsubscribe' | 'mode', next = mode) {
    if (busy) return
    lock(true)
    set('')
    try {
      if (action === 'mode') {
        await post({ action, mode: next })
        chooseMode(next)
        set('Mode pengingat disimpan untuk perangkat ini.')
      } else if (action === 'test') {
        await post({ action })
        set('Layanan push menerima pesan uji. Periksa apakah notifikasi muncul di perangkat ini.')
      } else if (action === 'unsubscribe') {
        await post({ action })
        const reg = await navigator.serviceWorker?.getRegistration()
        await (await reg?.pushManager.getSubscription())?.unsubscribe()
        set('Pengingat perangkat ini dinonaktifkan.')
      } else {
        if (!supported) throw Error('Perangkat belum mendukung pengingat.')
        const result = await Notification.requestPermission()
        permissionChanged(result)
        if (result !== 'granted') return
        const reg = await registration()
        let sub = await reg.pushManager.getSubscription()
        if (sub?.options.applicationServerKey) {
          const key = btoa(String.fromCharCode(...new Uint8Array(sub.options.applicationServerKey)))
            .replace(/\+/g, '-')
            .replace(/\//g, '_')
            .replace(/=+$/, '')
          if (key !== state.vapid) {
            await sub.unsubscribe()
            sub = null
          }
        }
        sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: state.vapid })
        await post({ action, subscription: sub.toJSON(), mode })
        setMissing(false)
        set('Pengingat aktif. Kirim pesan uji untuk memeriksa perangkat ini.')
      }
    } catch (e) {
      set(
        e instanceof DOMException
          ? 'Periksa izin notifikasi dan koneksi, lalu coba lagi.'
          : (e as Error).message,
      )
    } finally {
      await reload()
      lock(false)
    }
  }
  return (
    <Modal close={close} title="Pengingat">
      <div className="summary">
        <span className="tile color0">
          <AlarmClock />
        </span>
        <div>
          <b>{active ? 'Aktif' : 'Belum aktif'} di perangkat ini</b>
          <p>Saat mulai dan 5 menit sebelum selesai.</p>
        </div>
      </div>
      <fieldset className="push-options" disabled={busy}>
        <legend>Isi notifikasi</legend>
        <div className="segments">
          {(['detail', 'private'] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              onClick={() => void handle('mode', value)}
            >
              {value === 'detail' ? 'Detail' : 'Privat'}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="push-preview">
        <strong>
          <img src="/logo.svg" alt="" width="20" height="20" />
          DoIT <small>Pratinjau</small>
        </strong>
        Saatnya mulai · {mode === 'detail' ? 'Belajar Laravel · ' : ''}09:00–10:30
      </div>
      <p>
        {mode === 'detail'
          ? 'Judul tugas bisa terlihat di layar terkunci. Pilih Privat untuk menyembunyikannya.'
          : 'Hanya waktu yang ditampilkan. Judul tugas disembunyikan.'}
      </p>
      <p>Untuk tugas hingga 5 menit, hanya ada pengingat mulai. Tugas contoh tidak mengirim notifikasi.</p>
      {!supported && (
        <p className="notice">
          Di iPhone, buka aplikasi lewat Safari dengan HTTPS, tambahkan ke Layar Utama, lalu buka dari
          ikonnya.
        </p>
      )}
      {supported && permission === 'denied' && (
        <p className="notice">
          Izin ditolak. Izinkan notifikasi untuk DoIT di pengaturan perangkat atau browser, lalu buka kembali
          aplikasi. Jadwal tetap bisa dipakai.
        </p>
      )}
      {supported && missing && state.subscribed && (
        <p>Langganan browser tidak ditemukan. Aktifkan ulang pengingat.</p>
      )}
      {(!available || state.worker !== 'ready') && (
        <p className="notice">
          {!available || state.worker === 'paused'
            ? 'Pengiriman dijeda atau belum dikonfigurasi di server.'
            : 'Penjadwal belum terhubung. Pesan terjadwal menunggu worker aktif.'}
        </p>
      )}
      {message && (
        <p role="status" className="notice">
          {message}
        </p>
      )}
      <div className="actions">
        {active && (
          <button className="secondary" disabled={busy || !available} onClick={() => handle('test')}>
            Kirim uji
          </button>
        )}
        {state.subscribed && (
          <button className="secondary" disabled={busy} onClick={() => handle('unsubscribe')}>
            Nonaktifkan
          </button>
        )}
        {!active && (
          <button
            className="primary"
            disabled={busy || !available || !supported || permission === 'denied'}
            onClick={() => handle('subscribe')}
          >
            {state.subscribed ? 'Aktifkan ulang' : 'Aktifkan pengingat'}
          </button>
        )}
      </div>
    </Modal>
  )
}
export default function Home() {
  const [timeline, showTimeline] = usePreference(
    'dika.timeline',
    () => !matchMedia('(max-width: 900px), (pointer: coarse) and (max-width: 1023px)').matches,
  )
  const [dark, setDark] = usePreference('dika.dark', () => false)
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0f172a' : '#f8fafc')
  }, [dark])
  const [direct, setDirect] = useState<{ slot: Span; review: boolean }>()
  const [state, setState] = useState<State>(),
    [login, setLogin] = useState<Access>(),
    [token, setToken] = useState(''),
    [authNotice, setAuthNotice] = useState(''),
    [notice, toast] = useState(''),
    [offline, warn] = useState(''),
    [pending, setPending] = useState(false)
  const [stamp, setStamp] = useState(0),
    offset = useRef(0),
    loading = useRef(0),
    version = useRef(0)
  const { date: today, minute } = clock(stamp)
  const [selected, pick] = useState('')
  const date = selected || today
  const [report, setReport] = useState(false)
  const [period, setPeriod] = useState<Period>('day')
  const [reason, setReason] = useState<Incident>()
  const [prompt, setPrompt] = useState<Incident>()
  const [modal, setModal] = useState<
    | 'editor'
    | 'notifications'
    | 'profile'
    | 'export'
    | 'journal'
    | 'sessions'
    | 'calendar'
    | 'clear'
    | 'hours'
    | 'goal'
    | 'reason'
    | null
  >(null)
  const [deepLink, follow] = useState<{ date: string; id: string }>()
  const incoming = useRef<typeof deepLink>(undefined)
  const [task, choose] = useState<Task>()
  const [finish, setFinish] = useState(false)
  const [editorDate, setEditorDate] = useState('')
  const [editorVersion, setVersion] = useState(0)
  const reload = useCallback(async () => {
    const request = ++loading.current
    try {
      const res = await fetch('/api/planner?version=' + version.current, { cache: 'no-store' })
      const data = await res.json()
      if (request !== loading.current) return
      if ((res.ok || data.login) && incoming.current) {
        follow(incoming.current)
        incoming.current = undefined
      }
      if (data.login) {
        setReason(undefined)
        setPrompt(undefined)
        setLogin(data)
        choose(undefined)
        warn('')
        setState(undefined)
        version.current = 0
        setModal(null)
        return
      }
      if (!res.ok) throw new Error(data.error)
      version.current = data.version
      offset.current = data.now - Date.now()
      setStamp(data.now)
      setState((prev) => ({ ...prev, ...data }))
      setLogin(undefined)
      setAuthNotice('')
      warn('')
    } catch (e) {
      if (request === loading.current) warn('Koneksi terputus. Periksa server dan PostgreSQL.')
    }
  }, [])
  useEffect(() => {
    function readLink() {
      const fragment = location.hash
      if (!fragment) return
      history.replaceState(null, '', location.pathname)
      if (fragment.startsWith('#reminder=')) {
        const params = new URLSearchParams(fragment.slice(1))
        const date = params.get('reminder') || ''
        if (/^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)))
          follow({ date, id: params.get('task') || '' })
      }
      if (fragment.startsWith('#reset=')) setToken(fragment.slice(7))
      if (fragment === '#linked') toast('Google terhubung.')
      if (fragment === '#google-failed') {
        setAuthNotice('Google belum terhubung atau sesi masuk sudah berakhir.')
        toast('Akun Google tidak dapat digunakan.')
      }
    }
    function received(e: MessageEvent) {
      if (e.data?.type === 'reminder') {
        incoming.current = { date: e.data.date, id: e.data.taskId }
        void reload()
      }
    }
    navigator.serviceWorker?.addEventListener('message', received)
    readLink()
    window.addEventListener('hashchange', readLink)
    void reload()
    const timer = setInterval(() => {
      if (!document.hidden) void reload()
    }, 5000)
    const tick = setInterval(() => setStamp(Date.now() + offset.current), 1000)
    function refresh() {
      if (!document.hidden) void reload()
    }
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    return () => {
      navigator.serviceWorker?.removeEventListener('message', received)
      window.removeEventListener('hashchange', readLink)
      clearInterval(timer)
      clearInterval(tick)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
    }
  }, [reload])
  useEffect(() => {
    if (notice) {
      const id = setTimeout(
        () => {
          toast('')
          setPrompt(undefined)
        },
        prompt ? 8500 : 3500,
      )
      return () => clearTimeout(id)
    }
  }, [notice, prompt])
  function annotate(event: Incident) {
    setPrompt(undefined)
    toast('')
    setReason(event)
    setVersion(version.current)
    setModal('reason')
  }
  function close() {
    if (!pending) setModal(null)
  }
  function select(d: string) {
    pick(d === today ? '' : d)
    setModal(null)
  }
  function open(t?: Task, finishing = false, change?: typeof direct) {
    setDirect(change)
    setFinish(finishing)
    choose(t)
    setEditorDate(t?.date ?? date)
    setVersion(version.current)
    setModal('editor')
  }
  async function commit(input: Input, preview: Result) {
    if (!state || pending) return
    if (
      (modal === 'editor' || modal === 'goal' || modal === 'hours' || modal === 'reason') &&
      state.version !== editorVersion
    )
      throw new Error('Jadwal berubah. Buka ulang tugas agar perubahan lain tidak tertimpa.')
    setPending(true)
    try {
      const res = await post({
        action: 'write',
        version: state.version,
        input,
        preview: JSON.stringify(preview.changes),
      })
      await reload()
      setModal(null)
      const old = new Map(state.data.items.map((t) => [t.id, t]))
      const changed = preview.plan.items.filter((t) => !t.removed && old.get(t.id) !== t)
      const cause =
        input.kind === 'plan'
          ? undefined
          : changed.flatMap((t) => {
              const before =
                old.get(t.id) ?? (t.rule ? agenda(state.data, t.date).find((x) => x.id === t.id) : undefined)
              return incidents(t, today, minute).filter(
                (e) =>
                  !e.reason &&
                  (e.id === 'stop'
                    ? before?.stopped == null
                    : e.id === 'late'
                      ? before?.done == null && t.done != null
                      : Number(e.id.slice(5)) >= (before?.history.length ?? 0)),
              )
            })[0]
      setPrompt(cause)
      if (res.date && input.kind === 'save') select(res.date)
      toast(
        input.kind === 'plan'
          ? input.planning?.op === 'journal'
            ? input.planning.value
              ? 'Catatan latihan disimpan'
              : 'Catatan latihan dihapus'
            : input.planning?.op === 'reason'
              ? 'Alasan disimpan'
              : input.planning?.op === 'goal'
                ? 'Tujuan diperbarui'
                : input.planning?.op === 'hours'
                  ? 'Jam aktif disimpan'
                  : 'Prioritas diperbarui'
          : input.kind === 'delete'
            ? 'Tugas dihapus'
            : input.kind === 'clear'
              ? 'Tugas contoh dihapus'
              : input.kind === 'work'
                ? 'Catatan kerja disimpan'
                : input.kind === 'toggle'
                  ? 'Progres diperbarui'
                  : 'Jadwal disimpan',
      )
    } finally {
      setPending(false)
    }
  }
  function openDay(panel: 'hours' | 'goal') {
    setVersion(version.current)
    setEditorDate(date)
    setModal(panel)
  }
  async function planDay(planning: Planning, id?: string, targetDate = date) {
    if (!state) return
    const input: Input = { kind: 'plan', date: targetDate, key: crypto.randomUUID(), planning, id }
    const proposal = perform(state.data, input, { date: today, minute })
    if (proposal.error) throw Error(proposal.error)
    await commit(input, proposal)
  }
  async function instant(kind: 'toggle' | 'clear' | 'work', t?: Task, work?: Input['work']) {
    if (!state) return
    const input = { date: t?.date ?? date, id: t?.id, key: crypto.randomUUID(), kind, work }
    try {
      const preview = perform(state.data, input, { date: today, minute })
      if (preview.error) throw new Error(preview.error)
      await commit(input, preview)
    } catch (e) {
      toast((e as Error).message)
    }
  }
  const logo = (
    <span className="brand">
      <img src="/logo.svg" width="36" height="36" alt="" />
      DoIT
    </span>
  )
  useEffect(() => {
    if (!deepLink || !state || modal === 'editor') return
    const target = agenda(state.data, deepLink.date).find((t) => t.id === deepLink.id)
    pick(deepLink.date === today ? '' : deepLink.date)
    if (target) {
      setDirect(undefined)
      setFinish(false)
      choose(target)
      setEditorDate(deepLink.date)
      setVersion(state.version)
      setModal('editor')
    } else setModal(null)
    follow(undefined)
  }, [deepLink, state, modal, today])
  if (login || token)
    return (
      <SignIn
        access={login ?? { google: false, mail: false, local: false, setup: false }}
        token={token}
        resetDone={() => setToken('')}
        notice={offline || authNotice}
        reload={reload}
      />
    )
  if (!state)
    return (
      <main className="center">
        <div className="loading">
          {logo}
          {offline ? (
            <>
              <p>{offline}</p>
              <button className="secondary" onClick={() => reload()}>
                Coba lagi
              </button>
            </>
          ) : (
            <div className="loader" />
          )}
        </div>
      </main>
    )
  const plan = state.data,
    ts = agenda(plan, date),
    isToday = date === today
  const running = plan.items.find((x) => x.running != null)
  const atLimit = running && (running.date < today || minute >= running.end)
  const view = {
    ts,
    star: (t: Task) => planDay({ op: 'star', starred: !t.starred }, t.id).catch((e) => toast(e.message)),
    supporting: plan.goals?.[date]?.ids ?? [],
    today,
    date,
    minute,
    open,
    toggle: (t: Task) => (t.done != null ? instant('toggle', t) : open(t, true)),
    control: (t: Task) =>
      (running && running.id !== t.id) || paused(t) || minute >= t.end
        ? open(t)
        : instant('work', t, { op: t.running != null ? 'pause' : 'start' }),
    create: () => open(),
  }
  const cal = <Calendar date={date} key={date} today={today} plan={plan} select={select} />
  const samples = plan.items.some((t) => t.sample && !t.removed)
  const profileName = state.displayName || 'Pemilik'
  const avatarInitial = Array.from(profileName)[0].toLocaleUpperCase('id')
  return (
    <MotionConfig reducedMotion="user">
      <header>
        <div className="wrap top">
          <button
            aria-label="DoIT, kembali ke hari ini"
            onClick={() => {
              select(today)
              setReport(false)
            }}
          >
            {logo}
          </button>
          <nav>
            {['Jadwal', 'Evaluasi'].map((name, i) => (
              <button key={name} onClick={() => setReport(!!i)} aria-pressed={report === !!i}>
                {i ? <ChartNoAxesColumn /> : <CalendarDays />}
                {name}
                {report === !!i && <motion.span layoutId="nav" transition={{ duration: 0.15 }} />}
              </button>
            ))}
          </nav>
          <div className="account">
            <button className="bell square" aria-label="Pengingat" onClick={() => setModal('notifications')}>
              <Bell />
              {state.subscribed && <i />}
            </button>
            <span className="divider" />
            <button className="avatar" onClick={() => setModal('profile')} aria-label="Profil akun">
              <span>{avatarInitial}</span>
              <b>{profileName}</b>
              <ChevronDown size={16} />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap main">
        {offline && (
          <p className="warning" role="alert">
            <TriangleAlert size={16} />
            {offline} Terakhir tersinkron{' '}
            {new Date(state.now).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB.
            <button className="link" onClick={() => reload()}>
              Coba lagi
            </button>
          </p>
        )}
        <div className="line intro">
          <div>
            <h1>
              {report
                ? 'Evaluasi ' + periods[period].toLowerCase()
                : isToday
                  ? 'Jadwal hari ini'
                  : display(date, { day: 'numeric', month: 'long' })}
            </h1>
            <button className="date-label" onClick={() => setModal('calendar')}>
              <CalendarDays size={17} />
              {display(date)} <ChevronDown size={15} />
            </button>
          </div>
          <div className="date-tools">
            {!isToday && (
              <button className="secondary" onClick={() => select(today)}>
                Hari ini
              </button>
            )}
            {!report && date >= today && (
              <motion.button
                whileTap={{ scale: 0.96 }}
                className="primary add"
                onClick={() => open()}
                aria-label="Tambah tugas"
              >
                <Plus size={20} />
                <span>Tambah tugas</span>
              </motion.button>
            )}
          </div>
        </div>
        {running && (atLimit || report || running.date !== date || reached(running, minute)) && (
          <section className="timer-banner" role="status">
            <div>
              <b>
                {atLimit
                  ? 'Waktu habis'
                  : reached(running, minute)
                    ? 'Target durasi tercapai'
                    : 'Timer berjalan'}{' '}
                · {running.title}
              </b>
              <div>
                {elapsed(running, running.date < today ? 1439 : minute).active} m aktif ·{' '}
                {atLimit
                  ? elapsed(running, running.date < today ? 1439 : minute).extra + ' m sementara'
                  : running.end - minute + ' m tersisa di jadwal'}
              </div>
            </div>
            {!atLimit && reached(running, minute) ? (
              <>
                <button
                  className="primary"
                  disabled={pending}
                  onClick={() => instant('work', running, { op: 'finish' })}
                >
                  Selesaikan sekarang
                </button>
                <button
                  className="secondary"
                  disabled={pending}
                  onClick={() => instant('work', running, { op: 'ack' })}
                >
                  Lanjutkan
                </button>
              </>
            ) : (
              <button
                className="primary"
                onClick={() => {
                  pick(running.date)
                  setReport(false)
                  open(running)
                }}
              >
                {atLimit ? 'Konfirmasi waktu' : 'Lihat timer'}
              </button>
            )}
          </section>
        )}
        <div className={report ? 'layout report-layout' : 'layout schedule-layout'}>
          {!report && (
            <DayOverview
              plan={plan}
              tasks={ts}
              date={date}
              today={today}
              minute={minute}
              report={report}
              open={openDay}
            />
          )}
          <div className="content">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={date + report}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14 }}
              >
                {report ? (
                  <Evaluation
                    plan={plan}
                    date={date}
                    open={open}
                    today={today}
                    minute={minute}
                    select={select}
                    period={period}
                    setPeriod={setPeriod}
                    annotate={annotate}
                    openDay={openDay}
                  />
                ) : (
                  <div className="box schedule-card">
                    <div className="schedule-card-header">
                      <div className="view-picker" role="group" aria-label="Tampilan jadwal">
                        {[false, true].map((v) => (
                          <button
                            key={String(v)}
                            aria-pressed={timeline === v}
                            onClick={() => showTimeline(v)}
                          >
                            {timeline === v && (
                              <motion.span layoutId="view" transition={{ duration: 0.14 }} />
                            )}
                            {v ? <GanttChart size={18} /> : <List size={18} />}
                            {v ? 'Timeline' : 'Agenda'}
                          </button>
                        ))}
                      </div>
                    </div>
                    {timeline ? (
                      <Timeline
                        {...view}
                        version={state.version}
                        edit={(t, slot, review) => open(t, false, { slot, review })}
                      />
                    ) : (
                      <Agenda {...view} />
                    )}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
          {report ? (
            <aside>
              <section className="box shortcut">
                <h3>Jadwal harian</h3>
                <p>Lihat agenda dan riwayat perubahan pada tanggal pilihan.</p>
                <button className="link" onClick={() => setReport(false)}>
                  Buka jadwal <ArrowRight size={16} />
                </button>
              </section>
              {cal}
            </aside>
          ) : (
            <>
              <Focus {...view} />
              <Progress ts={ts} today={isToday} evaluate={() => setReport(true)} />
            </>
          )}
        </div>
        {samples && (
          <div className="sample">
            Jadwal ini berisi tugas contoh. <button onClick={() => setModal('clear')}>Hapus contoh</button>
          </div>
        )}
      </main>
      {(modal === 'goal' || modal === 'hours') && (
        <Modal close={close} title={modal === 'goal' ? 'Tujuan utama' : 'Jam aktif dan kapasitas'}>
          {editorVersion !== state.version || editorDate !== date ? (
            <>
              <p className="warning">
                Tanggal atau jadwal berubah. Periksa versi terbaru sebelum mengubah rencana.
              </p>
              <button className="primary" onClick={() => openDay(modal)}>
                Muat ulang rencana
              </button>
            </>
          ) : (
            <DayForm
              panel={modal}
              tasks={ts}
              plan={plan}
              date={date}
              today={today}
              minute={minute}
              save={planDay}
              close={close}
              busy={pending}
            />
          )}
        </Modal>
      )}
      {modal === 'reason' && reason && (
        <Modal close={close} title="Catat alasan">
          <ReasonForm
            event={reason}
            close={close}
            busy={pending}
            stale={editorVersion !== state.version && !pending}
            save={async (value) => {
              const input: Input = {
                kind: 'plan',
                key: crypto.randomUUID(),
                date: reason.task.date,
                id: reason.task.id,
                planning: { op: 'reason', event: reason.id, ...value },
              }
              const result = perform(plan, input, { date: today, minute })
              if (result.error) throw Error(result.error)
              await commit(input, result)
            }}
          />
        </Modal>
      )}
      {modal === 'editor' && (
        <Editor
          annotate={annotate}
          direct={direct}
          finish={finish}
          plan={plan}
          date={editorDate}
          task={task}
          minute={minute}
          today={today}
          close={close}
          commit={commit}
          busy={pending}
          stale={!pending && editorVersion !== state.version}
          refresh={() => {
            if (task) choose(agenda(plan, task.date).find((x) => x.id === task.id))
            setVersion(state.version)
          }}
        />
      )}
      {modal === 'calendar' && (
        <Modal close={close} title="Pilih tanggal">
          {cal}
          <button className="link" onClick={() => select(today)}>
            Kembali ke hari ini
          </button>
        </Modal>
      )}
      {modal === 'notifications' && <Notifications state={state} close={close} reload={reload} />}
      {modal === 'sessions' && <Sessions close={close} />}
      {modal === 'export' && <ExportPanel date={date} close={close} />}
      {modal === 'journal' && state.local && (
        <Journal
          plan={plan}
          today={today}
          minute={minute}
          busy={pending}
          close={close}
          save={(from, day, value) => planDay({ op: 'journal', from, value }, undefined, day)}
        />
      )}
      {modal === 'profile' && (
        <Modal close={close} title="Profil">
          <ProfileName name={state.displayName ?? ''} initial={avatarInitial} reload={reload} />
          <p>
            {state.local
              ? 'Prototipe lokal di komputer ini. Untuk sinkronisasi iPhone diperlukan server HTTPS yang sama.'
              : 'Jadwal tersimpan di server pribadi.'}
          </p>
          <div className="profile-links">
            <button role="switch" aria-checked={dark} onClick={() => setDark(!dark)}>
              {dark ? <MoonStar /> : <Sun />} Tema gelap <b>{dark ? 'Aktif' : 'Nonaktif'}</b>
            </button>
            <button onClick={() => openDay('hours')}>
              <CalendarDays /> Jam aktif <ChevronRight />
            </button>
            <button onClick={() => setModal('sessions')}>
              <MonitorSmartphone /> Akun dan perangkat <ChevronRight />
            </button>
            <button onClick={() => setModal('notifications')}>
              <Bell />
              Pengingat <ChevronRight />
            </button>
            {state.local && (
              <button onClick={() => setModal('journal')}>
                <NotebookPen /> Jurnal 7 hari <ChevronRight />
              </button>
            )}
            <button onClick={() => setModal('export')}>
              <Download /> Ekspor data <ChevronRight />
            </button>
            {samples && (
              <button onClick={() => setModal('clear')}>
                <Trash2 />
                Hapus tugas contoh
                <ChevronRight />
              </button>
            )}
            <button
              onClick={async () => {
                try {
                  await account({ action: 'logout' })
                  location.replace('/')
                } catch {
                  toast('Gagal keluar.')
                }
              }}
            >
              <LogOut />
              Keluar
            </button>
          </div>
        </Modal>
      )}
      {modal === 'clear' && (
        <Modal close={close} title="Hapus tugas contoh?">
          <p>
            Hanya tugas contoh beserta perubahannya yang akan dihapus. Tugas yang kamu buat tetap tersimpan.
          </p>
          <div className="actions">
            <button className="secondary" onClick={close}>
              Batal
            </button>
            <button disabled={pending} className="danger" onClick={() => instant('clear')}>
              Hapus contoh
            </button>
          </div>
        </Modal>
      )}
      <AnimatePresence>
        {notice && (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="toast"
          >
            {notice}
            {prompt && !modal && (
              <button
                className="toast-reason"
                onClick={() => {
                  const task = agenda(plan, prompt.task.date).find((t) => t.id === prompt.task.id)
                  const latest = task && incidents(task, today, minute).find((e) => e.id === prompt.id)
                  if (latest) annotate(latest)
                  else {
                    setPrompt(undefined)
                    toast('Kejadian sudah berubah. Periksa riwayat.')
                  }
                }}
              >
                Catat alasan
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  )
}
