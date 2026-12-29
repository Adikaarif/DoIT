import { after, NextRequest } from 'next/server'
import { argon2id, hash as hashPassword, verify } from 'argon2'
import { and, desc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/db/client'
import { devices, limits, owners } from '@/db/schema'
import { allow, hash, liveSessions, multiAccount, ownerKey, profileNameSchema, resetPassword } from '@/lib/owner'
import { allowed, device, error, json, setCookie, signIn } from '@/lib/session'
import { beginGoogle, googleReady } from '@/lib/google'
import { mailReady, sendRecovery } from '@/lib/recovery'

const email = z.string().trim().toLowerCase().pipe(z.email().max(254))
const password = z.string().min(1).max(256)
const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('login'), email, password }),
  z.object({ action: z.literal('signup'), email, password: password.min(15), displayName: profileNameSchema }),
  z.object({ action: z.literal('profile-name'), displayName: profileNameSchema }),
  z.object({ action: z.literal('forgot'), email }),
  z.object({
    action: z.literal('reset'),
    token: z.string().regex(/^[\w-]{43}$/),
    password: password.min(15),
  }),
  z.object({ action: z.literal('google') }),
  z.object({ action: z.literal('google-password') }),
  z.object({ action: z.literal('link'), password }),
  z.object({ action: z.literal('logout') }),
  z.object({ action: z.literal('revoke'), id: z.uuid() }),
])
const denied = () => error('Silakan masuk kembali.', 401)
const limited = () => error('Terlalu banyak percobaan. Coba lagi dalam 15 menit.', 429)

export async function GET(req: NextRequest) {
  try {
    if (!allowed(req)) return error('Akses ditolak.', 403)
    const current = await device(req)
    if (!current) return denied()
    const [owner] = await db
      .select({ email: owners.email, sub: owners.googleSub, passwordHash: owners.passwordHash })
      .from(owners)
      .where(eq(owners.id, current.ownerId))
    const sessions = await db
      .select({ id: devices.sessionId, label: devices.label, lastSeen: devices.lastSeen })
      .from(devices)
      .where(liveSessions(current.ownerId))
      .orderBy(desc(devices.lastSeen))
    return json({
      email: owner.email,
      linked: !!owner.sub,
      google: googleReady(),
      canCreatePassword: multiAccount() && googleReady() && !!owner.sub && owner.passwordHash === null,
      sessions: sessions.map((s) => ({
        ...s,
        current: s.id === current.sessionId,
      })),
    })
  } catch {
    return error('Tidak dapat memuat perangkat.', 503)
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!allowed(req)) return error('Akses ditolak.', 403)
    const raw = await req.text()
    if (raw.length > 4096) return error('Permintaan terlalu besar.', 413)
    const result = input.safeParse(JSON.parse(raw))
    if (!result.success) return error('Periksa isian dan tautan yang dipakai.')
    const b = result.data
    if (b.action === 'signup') {
      if (!multiAccount()) return error('Pendaftaran belum tersedia.', 403)
      if (!(await allow('signup', 12))) return limited()
      const passwordHash = await hashPassword(b.password, { type: argon2id })
      await db.insert(owners).values({ email: b.email, passwordHash, displayName: b.displayName }).onConflictDoNothing()
      return json({ ok: true })
    }
    if (b.action === 'forgot') {
      if (mailReady() && (await allow(multiAccount() ? 'forgot:' + hash(b.email) : 'forgot', 3))) {
        after(async () => {
          try {
            await sendRecovery(b.email)
          } catch {
            console.warn('Email pemulihan gagal dikirim.')
          }
        })
      }
      return json({ ok: true })
    }
    if (b.action === 'reset') {
      if (!(await allow('reset', 12))) return limited()
      if (!(await resetPassword(b.token, b.password))) return error('Tautan sudah dipakai atau kedaluwarsa.')
      const res = json({ ok: true })
      setCookie(res, 'session', '', 0)
      setCookie(res, 'oidc', '', 0)
      return res
    }
    if (b.action === 'google' || b.action === 'link' || b.action === 'google-password') {
      if (!googleReady()) return error('Google belum dikonfigurasi.', 503)
      if (!(await allow('google', 20))) return limited()
      if (b.action === 'google') return await beginGoogle()
    }
    const current = await device(req)
    if (b.action !== 'login' && !current) return denied()
    if (b.action === 'profile-name') {
      await db.update(owners).set({ displayName: b.displayName }).where(eq(owners.id, current!.ownerId))
      return json({ ok: true })
    }
    if (b.action === 'google-password') {
      if (!multiAccount()) return error('Opsi ini tidak tersedia.', 403)
      const [owner] = await db.select().from(owners).where(eq(owners.id, current!.ownerId))
      if (!owner?.googleSub || owner.passwordHash !== null) return error('Opsi ini tidak tersedia.', 409)
      return await beginGoogle(current!.id, true)
    }
    if (b.action === 'login' || b.action === 'link') {
      const bucket = multiAccount()
        ? b.action === 'login'
          ? 'password:' + hash(b.email)
          : 'link:' + current!.ownerId
        : 'password'
      if (!(await allow(bucket, 8))) return limited()
      const key =
        b.action === 'link'
          ? eq(owners.id, current!.ownerId)
          : multiAccount()
            ? eq(owners.email, b.email)
            : ownerKey
      const [owner] = await db.select().from(owners).where(key)
      if (
        !owner?.passwordHash ||
        !(await verify(owner.passwordHash, b.password)) ||
        (b.action === 'login' && owner.email !== b.email)
      )
        return error(
          multiAccount() && b.action === 'login' && googleReady()
            ? 'Email atau kata sandi tidak sesuai. Jika kamu pertama kali memakai Google, pilih Masuk dengan Google.'
            : 'Email atau kata sandi tidak sesuai.',
          401,
        )
      await db.delete(limits).where(eq(limits.action, bucket))
      if (b.action === 'link') {
        if (owner.googleSub) return error('Google sudah terhubung.', 409)
        return await beginGoogle(current!.id)
      }
      return await signIn(req, json({ ok: true }), owner.passwordHash, undefined, owner.id)
    }
    if (!current) return denied()
    const id = b.action === 'logout' ? current.sessionId : b.id
    await db.delete(devices).where(and(liveSessions(current.ownerId), eq(devices.sessionId, id)))
    const res = json({ ok: true })
    if (id === current.sessionId) {
      setCookie(res, 'session', '', 0)
      setCookie(res, 'oidc', '', 0)
    }
    return res
  } catch (e) {
    return e instanceof SyntaxError ? error('Data tidak valid.') : error('Layanan akun belum tersedia.', 503)
  }
}
