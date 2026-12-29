import { NextRequest } from 'next/server'
import { and, eq, isNotNull, sql } from 'drizzle-orm'
import { allowed, device, json, error } from '@/lib/session'
import { googleReady } from '@/lib/google'
import { mailReady } from '@/lib/recovery'
import { z } from 'zod'
import { db } from '@/db/client'
import { devices, owners, planners, workerState } from '@/db/schema'
import { command, examples, perform } from '@/lib/planner'
import { deliver, pushEnabled } from '@/lib/push'
import { refreshSchedule } from '@/lib/reminders'
import { liveSessions, ownerKey } from '@/lib/owner'

export const runtime = 'nodejs'
const subscription = z.object({
  endpoint: z
    .url()
    .max(3000)
    .refine((e) => {
      const u = new URL(e)
      return (
        u.protocol === 'https:' &&
        !u.port &&
        !u.username &&
        !u.password &&
        /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/.test(
          u.hostname,
        )
      )
    }),
  keys: z.object({ auth: z.string().min(10).max(250), p256dh: z.string().min(40).max(300) }),
})
const mode = z.enum(['detail', 'private'])
const request = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('write'),
    version: z.number().int(),
    input: command,
    preview: z.string().max(500000),
  }),
  z.object({ action: z.literal('subscribe'), subscription, mode }),
  z.object({ action: z.literal('mode'), mode }),
  z.object({ action: z.literal('unsubscribe') }),
  z.object({ action: z.literal('test') }),
])
async function load() {
  let [p] = await db.select().from(planners).where(eq(planners.id, 1))
  if (!p) {
    await db.insert(planners).values({ id: 1, data: examples() }).onConflictDoNothing()
    ;[p] = await db.select().from(planners).where(eq(planners.id, 1))
  }
  return p
}
export async function GET(req: NextRequest) {
  try {
    if (!allowed(req)) return error('Alamat aplikasi tidak sesuai.', 403)
    const user = await device(req)
    if (!user) {
      const local = !process.env.PUBLIC_ORIGIN
      const setup =
        local &&
        !(await db.select({ id: owners.id }).from(owners).where(isNotNull(owners.passwordHash))).length
      return json({ login: true, google: googleReady(), mail: mailReady(), local, setup }, 401)
    }
    const p = await load()
    const [owner] = await db.select({ displayName: owners.displayName }).from(owners).where(ownerKey)
    const [worker] = await db.select().from(workerState).where(eq(workerState.id, 1))
    return json({
      pushMode: user.pushMode,
      pushEnabled: pushEnabled(),
      worker:
        !worker || Date.now() - worker.checkedAt.getTime() > 30000
          ? 'offline'
          : worker.enabled
            ? 'ready'
            : 'paused',
      version: p.version,
      displayName: owner?.displayName ?? null,
      data: req.nextUrl.searchParams.get('version') === String(p.version) ? undefined : p.data,
      now: Date.now(),
      vapid: process.env.VAPID_PUBLIC,
      subscribed: !!user.subscription && !!user.subscribedAt,
      local: !process.env.PUBLIC_ORIGIN,
    })
  } catch {
    return error('Database belum terhubung. Periksa PostgreSQL Laragon.', 503)
  }
}
export async function POST(req: NextRequest) {
  try {
    if (!allowed(req)) return error('Akses ditolak.', 403)
    const user = await device(req)
    const raw = await req.text()
    if (raw.length > 550000) return error('Permintaan terlalu besar.')
    const parsed = request.safeParse(JSON.parse(raw))
    if (!parsed.success) return error('Periksa kembali data yang dimasukkan.')
    const b = parsed.data
    if (!user) return error('Silakan masuk kembali.', 401)
    const current = and(eq(devices.id, user.id), liveSessions())
    if (b.action === 'mode' || b.action === 'unsubscribe') {
      const update = b.action === 'mode' ? { pushMode: b.mode } : { subscription: null, subscribedAt: null }
      await db.update(devices).set(update).where(current)
      return json({ ok: true })
    }
    if (b.action === 'subscribe') {
      const updated = await db.transaction(async (tx) => {
        await tx.select({ id: owners.id }).from(owners).where(ownerKey).for('update')
        const [session] = await tx.select({ id: devices.id }).from(devices).where(current).for('update')
        if (!session) return false
        await tx
          .update(devices)
          .set({ subscription: null, subscribedAt: null })
          .where(sql`${devices.subscription}->>'endpoint' = ${b.subscription.endpoint}`)
        await tx
          .update(devices)
          .set({ subscription: b.subscription, subscribedAt: new Date(), pushMode: b.mode })
          .where(eq(devices.id, user.id))
        return true
      })
      return updated ? json({ ok: true }) : error('Silakan masuk kembali.', 401)
    }
    if (b.action === 'test') {
      if (!pushEnabled()) return error('Pengiriman dijeda di server.', 503)
      if (!user.subscription || !user.subscribedAt) return error('Aktifkan pengingat terlebih dahulu.')
      const result = await deliver(
        user.id,
        user.subscription,
        {
          title: 'DoIT',
          body:
            user.pushMode === 'private'
              ? 'Uji pengingat · Privat'
              : 'Uji pengingat · Belajar Laravel · 09:00–10:30',
          tag: 'test',
        },
        60,
      )
      return result.status === 'accepted'
        ? json({ ok: true })
        : error(
            result.status === 'expired'
              ? 'Langganan berakhir. Aktifkan ulang pengingat.'
              : 'Pengiriman belum terkonfirmasi. Periksa izin dan koneksi.',
          )
    }
    if (b.input.planning?.op === 'journal' && process.env.PUBLIC_ORIGIN)
      return error('Jurnal latihan hanya tersedia secara lokal.', 403)
    const p = await load()
    if (p.latest === b.input.key) return json({ ok: true })
    const stale = () => error('Jadwal berubah. Tinjau kembali sebelum menyimpan.', 409)
    if (p.version !== b.version) return stale()
    const proposal = perform(p.data, b.input)
    if (proposal.error) return error(proposal.error)
    if (JSON.stringify(proposal.changes) !== b.preview) return stale()
    const changed = await db.transaction(async (tx) => {
      const rows = await tx
        .update(planners)
        .set({ version: p.version + 1, data: proposal.plan, latest: b.input.key })
        .where(and(eq(planners.id, 1), eq(planners.version, p.version)))
        .returning({ id: planners.id })
      if (rows.length && b.input.kind !== 'plan') await refreshSchedule(tx, proposal.plan)
      return rows.length
    })
    return changed ? json({ ok: true, date: proposal.date }) : stale()
  } catch (e) {
    return e instanceof SyntaxError
      ? error('Data tidak valid.')
      : error('Belum tersimpan. Periksa koneksi dan coba lagi.', 503)
  }
}
