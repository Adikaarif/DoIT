import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, Check, Copy, Eye, EyeOff, KeyRound, Laptop, Smartphone } from 'lucide-react'
import Link from 'next/link'
import { Modal } from './editor'

export type Access = { local: boolean; google: boolean; mail: boolean; setup: boolean; signup?: boolean }
type Profile = {
  email: string
  linked: boolean
  google: boolean
  canCreatePassword?: boolean
  sessions: {
    id: string
    label: string
    lastSeen: string
    current: boolean
  }[]
}

export async function account(body?: object) {
  const res = await fetch(
    '/api/account',
    body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : { cache: 'no-store' },
  )
  const data = await res.json()
  if (!res.ok) throw Error(data.error || 'Gagal membuka akun.')
  return data
}

function NameField({ value, autoFocus }: { value?: string; autoFocus?: boolean }) {
  return (
    <label>
      Nama
      <input
        name="displayName"
        autoComplete="name"
        placeholder="Nama yang tampil di profil"
        defaultValue={value}
        autoFocus={autoFocus}
        maxLength={60}
        required
      />
    </label>
  )
}

function Password({ fresh = false }: { fresh?: boolean }) {
  const [shown, show] = useState(false)
  return (
    <label>
      {fresh ? 'Kata sandi baru' : 'Kata sandi'}
      <span className="password-field">
        <input
          name="password"
          autoComplete={fresh ? 'new-password' : 'current-password'}
          type={shown ? 'text' : 'password'}
          minLength={fresh ? 15 : 1}
          maxLength={256}
          required
          placeholder={fresh ? 'Minimal 15 karakter' : 'Masukkan kata sandi'}
        />
        <button
          type="button"
          aria-label={shown ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
          onClick={() => show(!shown)}
        >
          {shown ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </span>
    </label>
  )
}

export function SignIn({
  access,
  token,
  resetDone,
  notice,
  reload,
}: {
  access: Access
  token: string
  resetDone: () => void
  notice: string
  reload: () => Promise<void>
}) {
  const [forgot, forget] = useState(false)
  const [register, setRegister] = useState(false)
  const [busy, lock] = useState(false)
  const [message, say] = useState('')
  const [copied, copy] = useState(false)
  const reduce = useReducedMotion()
  const setup = access.setup && !token
  const mode = token ? 'reset' : forgot ? 'forgot' : register && access.signup ? 'signup' : 'login'
  async function submit(body: object) {
    lock(true)
    say('')
    try {
      const data = await account(body)
      if (data.url) {
        location.assign(data.url)
        return
      }
      if (mode === 'reset') {
        resetDone()
        forget(false)
        say('Kata sandi tersimpan. Silakan masuk kembali.')
      } else if (mode === 'signup') {
        setRegister(false)
        say(
          'Coba masuk dengan email dan kata sandimu. Jika kamu sudah punya akun, gunakan cara masuk sebelumnya. Daftar ulang tidak mengubah kata sandi akun yang sudah ada.',
        )
        return
      } else if (mode === 'forgot')
        say('Jika email terdaftar, periksa kotak masuk untuk tautan yang berlaku 15 menit.')
      await reload()
    } catch (e) {
      say((e as Error).message)
    } finally {
      lock(false)
    }
  }
  return (
    <main className="center auth-page">
      <motion.section
        initial={reduce ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="box sign-in"
      >
        <span className="brand">
          <img src="/logo.svg" width="36" height="36" alt="" />
          DoIT
        </span>
        <div className="auth-title">
          <h1>
            {setup
              ? 'Siapkan akun pribadi'
              : token
                ? 'Buat kata sandi'
                : forgot
                  ? 'Lupa kata sandi?'
                  : mode === 'signup'
                    ? 'Daftar akun DoIT'
                    : access.signup
                      ? 'Rencanakan harimu dengan DoIT'
                      : 'Masuk ke DoIT pribadi'}
          </h1>
          <p>
            {setup
              ? 'Buka PowerShell di folder proyek. Jalankan perintah ini sekali untuk membuat tautan akses pribadimu.'
              : token
                ? 'Gunakan minimal 15 karakter. Semua perangkat akan diminta masuk kembali.'
                : forgot
                  ? access.mail
                    ? 'Masukkan email pemilik untuk menerima tautan pemulihan.'
                    : 'Email pemulihan belum aktif. Jalankan perintah berikut di terminal pribadi pada server DoIT.'
                  : mode === 'signup'
                    ? 'Buat akun untuk jadwal pribadimu.'
                    : access.signup
                      ? 'Susun jadwal, catat waktu kerja, dan lihat progres harianmu dalam satu tempat.'
                      : 'Masuk dengan email dan kata sandi pemilik untuk membuka jadwal dan progres harianmu.'}
          </p>
        </div>
        {setup || (forgot && !token && !access.mail) ? (
          <div className="auth-setup">
            <button
              className="secondary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText('npm.cmd run owner:' + (setup ? 'setup' : 'recover'))
                  copy(true)
                } catch {
                  say('Salin perintah di atas secara manual.')
                }
              }}
            >
              <code>npm.cmd run owner:{setup ? 'setup' : 'recover'}</code>
              {copied ? <Check size={16} /> : <Copy size={16} />}
            </button>
            <p>Buka tautan dari terminal dalam 15 menit. Simpan tautan hanya untukmu.</p>
          </div>
        ) : (
          <form
            key={mode}
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              if ((token || mode === 'signup') && f.get('password') !== f.get('repeat')) {
                say('Kedua kata sandi perlu sama.')
                return
              }
              void submit({
                action: mode,
                displayName: f.get('displayName'),
                email: f.get('email'),
                password: f.get('password'),
                token,
              })
            }}
          >
            {mode === 'signup' && <NameField />}
            {!token && (
              <label>
                Email
                <input
                  name="email"
                  autoComplete="username"
                  type="email"
                  required
                  maxLength={254}
                  placeholder="nama@email.com"
                />
              </label>
            )}
            {mode !== 'forgot' && <Password fresh={!!token || mode === 'signup'} />}
            {(token || mode === 'signup') && (
              <label>
                Ulangi kata sandi
                <input name="repeat" type="password" autoComplete="new-password" required maxLength={256} />
              </label>
            )}
            <button disabled={busy} className="primary">
              {busy
                ? 'Memproses…'
                : token
                  ? 'Simpan kata sandi'
                  : forgot
                    ? 'Kirim tautan'
                    : mode === 'signup'
                      ? 'Daftar akun'
                      : 'Masuk'}{' '}
              <ArrowRight size={17} />
            </button>
          </form>
        )}
        {(message || notice) && (
          <p role="status" className="auth-status">
            {message || notice}
          </p>
        )}
        {!setup && (mode !== 'login' || access.mail || access.local) && (
          <button
            className="link"
            type="button"
            disabled={busy}
            onClick={() => {
              if (token) resetDone()
              forget(mode === 'login')
              setRegister(false)
              say('')
              copy(false)
            }}
          >
            {mode === 'login' ? 'Lupa kata sandi?' : 'Kembali ke halaman masuk'}
          </button>
        )}
        {access.signup && mode === 'login' && (
          <button
            className="link"
            type="button"
            disabled={busy}
            onClick={() => {
              setRegister(true)
              say('')
            }}
          >
            Daftar akun
          </button>
        )}
        {!setup && (mode === 'login' || mode === 'signup') && (access.google || access.signup) && (
          <>
            <span className="auth-divider">atau</span>
            <button
              type="button"
              className="secondary"
              disabled={busy || !access.google}
              onClick={() => submit({ action: 'google' })}
            >
              Masuk dengan Google
            </button>
            {!access.google ? (
              <small>Google belum dikonfigurasi di lingkungan ini.</small>
            ) : access.signup && (
              <small className="auth-google-note">Pertama kali? Google langsung membuat akun DoIT untukmu.</small>
            )}
          </>
        )}
        {!setup && (
          <nav className="auth-info" aria-label="Informasi DoIT">
            <Link href="/tentang">Tentang</Link>
            <Link href="/privasi">Privasi</Link>
            <Link href="/ketentuan">Ketentuan penggunaan</Link>
          </nav>
        )}
        {setup && (
          <small>
            <KeyRound size={15} /> Akses khusus pemilik
          </small>
        )}
      </motion.section>
    </main>
  )
}

export function ProfileName({
  name,
  initial,
  editable,
  reload,
}: {
  name: string
  initial: string
  editable?: boolean
  reload: () => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  return (
    <>
      <div className="summary profile-summary">
        <span className="tile color0">{initial}</span>
        <div>
          <h3>{name || 'Profil'}</h3>
          <p>Jadwal pribadi · WIB</p>
        </div>
        {editable && !editing && (
          <button
            type="button"
            className="secondary"
            aria-label="Edit nama profil"
            onClick={() => {
              setMessage('')
              setEditing(true)
            }}
          >
            Edit
          </button>
        )}
      </div>
      {editing && (
        <form
          className="profile-name"
          onSubmit={async (event) => {
            event.preventDefault()
            const displayName = String(new FormData(event.currentTarget).get('displayName') ?? '').trim()
            setMessage('')
            if (!displayName) {
              setMessage('Masukkan nama profilmu.')
              return
            }
            setBusy(true)
            try {
              await account({ action: 'profile-name', displayName })
              await reload()
              setEditing(false)
              setMessage('Nama profil tersimpan.')
            } catch (error) {
              setMessage((error as Error).message)
            } finally {
              setBusy(false)
            }
          }}
        >
          <NameField value={name} autoFocus />
          <div className="actions">
            <button
              type="button"
              className="link"
              disabled={busy}
              onClick={() => {
                setMessage('')
                setEditing(false)
              }}
            >
              Batal
            </button>
            <button className="secondary" disabled={busy}>
              Simpan nama
            </button>
          </div>
        </form>
      )}
      {message && <p role="status">{message}</p>}
    </>
  )
}

export function Sessions({ close }: { close: () => void }) {
  const [profile, set] = useState<Profile>()
  const [message, say] = useState('')
  const [busy, lock] = useState(false)
  const [confirm, ask] = useState('')
  useEffect(() => {
    account()
      .then(set)
      .catch((e) => say(e.message))
  }, [])
  async function act(body: object) {
    lock(true)
    say('')
    try {
      const result = await account(body)
      if (result.url) {
        location.assign(result.url)
        return
      }
      ask('')
      set(await account())
      say('Akses dan pengingat perangkat tersebut sudah dicabut.')
    } catch (e) {
      say((e as Error).message)
    } finally {
      lock(false)
    }
  }
  return (
    <Modal title="Akun dan perangkat" close={close}>
      {!profile && !message && <p>Memuat perangkat…</p>}
      {profile && (
        <>
          <strong>{profile.email}</strong>
          <p>
            {profile.linked
              ? 'Google terhubung'
              : profile.google
                ? 'Hubungkan Google dengan alamat email pemilik yang sama.'
                : 'Google belum dikonfigurasi di server.'}
          </p>
          {profile.google && !profile.linked && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void act({ action: 'link', password: new FormData(e.currentTarget).get('password') })
                e.currentTarget.reset()
              }}
            >
              <Password />
              <button className="secondary" disabled={busy}>
                Hubungkan Google
              </button>
            </form>
          )}
          {profile.canCreatePassword && (
            <button type="button" className="secondary" disabled={busy} onClick={() => act({ action: 'google-password' })}>
              Buat kata sandi
            </button>
          )}
          <h4 className="session-heading">Perangkat aktif</h4>
          {profile.sessions.map((s) => (
            <div className="device-row" key={s.id}>
              {/iPhone|iPad|Android/.test(s.label) ? <Smartphone size={20} /> : <Laptop size={20} />}
              <div>
                <b>{s.label}</b>
                {s.current && <small>Perangkat ini</small>}
                <small>
                  Aktif{' '}
                  {new Date(s.lastSeen).toLocaleString('id-ID', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                    timeZone: 'Asia/Jakarta',
                  })}{' '}
                  WIB
                </small>
              </div>
              {!s.current &&
                (confirm === s.id ? (
                  <div>
                    <button
                      className="danger"
                      disabled={busy}
                      onClick={() => act({ action: 'revoke', id: s.id })}
                    >
                      Ya, cabut
                    </button>
                    <button className="link" onClick={() => ask('')}>
                      Batal
                    </button>
                  </div>
                ) : (
                  <button className="secondary" onClick={() => ask(s.id)}>
                    Cabut
                  </button>
                ))}
            </div>
          ))}
          <p>
            Cabut akses untuk menghentikan sesi dan pengingat di perangkat lain. Untuk perangkat ini, pilih
            Keluar di Profil.
          </p>
        </>
      )}
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
    </Modal>
  )
}
