import { after, NextRequest } from 'next/server'
import { verify } from 'argon2'
import { and, desc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/db/client'
import { devices, limits, owners } from '@/db/schema'
import { allow, liveSessions, ownerKey, resetPassword } from '@/lib/owner'
import { allowed, device, error, json, setCookie, signIn } from '@/lib/session'
import { beginGoogle, googleReady } from '@/lib/google'
import { mailReady, sendRecovery } from '@/lib/recovery'

const email = z.string().trim().toLowerCase().pipe(z.email().max(254))
const password = z.string().min(1).max(256)
const displayName = z.string().trim().min(1).max(60).refine((name) => !/[\u0000-\u001f\u007f]/.test(name))
const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('login'), email, password }),
  z.object({ action: z.literal('profile-name'), displayName }),
  z.object({ action: z.literal('forgot'), email }),
  z.object({
    action: z.literal('reset'),
    token: z.string().regex(/^[\w-]{43}$/),
    password: password.min(15),
  }),
  z.object({ action: z.literal('google') }),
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
      .select({ email: owners.email, sub: owners.googleSub })
      .from(owners)
      .where(ownerKey)
    const sessions = await db
      .select({ id: devices.sessionId, label: devices.label, lastSeen: devices.lastSeen })
      .from(devices)
      .where(liveSessions())
      .orderBy(desc(devices.lastSeen))
    return json({
      email: owner.email,
      linked: !!owner.sub,
      google: googleReady(),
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
    if (b.action === 'forgot') {
      if (mailReady() && (await allow('forgot', 3))) {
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
    if (b.action === 'google' || b.action === 'link') {
      if (!googleReady()) return error('Google belum dikonfigurasi.', 503)
      if (!(await allow('google', 20))) return limited()
      if (b.action === 'google') return await beginGoogle()
    }
    const current = await device(req)
    if (b.action !== 'login' && !current) return denied()
    if (b.action === 'profile-name') {
      await db.update(owners).set({ displayName: b.displayName }).where(ownerKey)
      return json({ ok: true })
    }
    if (b.action === 'login' || b.action === 'link') {
      if (!(await allow('password', 8))) return limited()
      const [owner] = await db.select().from(owners).where(ownerKey)
      if (
        !owner?.passwordHash ||
        !(await verify(owner.passwordHash, b.password)) ||
        (b.action === 'login' && owner.email !== b.email)
      )
        return error('Email atau kata sandi tidak sesuai.', 401)
      await db.delete(limits).where(eq(limits.action, 'password'))
      if (b.action === 'link') {
        if (owner.googleSub) return error('Google sudah terhubung.', 409)
        return await beginGoogle(current!.id)
      }
      return await signIn(req, json({ ok: true }), owner.passwordHash)
    }
    if (!current) return denied()
    const id = b.action === 'logout' ? current.sessionId : b.id
    await db.delete(devices).where(and(liveSessions(), eq(devices.sessionId, id)))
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
