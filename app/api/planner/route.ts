import { NextRequest } from 'next/server'
import { and, eq, isNotNull, sql } from 'drizzle-orm'
import { allowed, device, json, error } from '@/lib/session'
import { googleReady } from '@/lib/google'
import { mailReady } from '@/lib/recovery'
import { z } from 'zod'
import { db } from '@/db/client'
import { devices, owners, planners, workerState } from '@/db/schema'
import { command, examples, perform } from '@/lib/planner'
import { pushEnabled } from '@/lib/push'
import { refreshSchedule } from '@/lib/reminders'
import { cloudEnabled, planCloud, syncCloud, statusId, workerStatus } from '@/lib/cloud-reminders'
import { liveSessions, multiAccount } from '@/lib/owner'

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
const request = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('write'),
    version: z.number().int(),
    accountId: z.number().int().positive().optional(),
    input: command,
    preview: z.string().max(500000),
  }),
  z.object({ action: z.literal('subscribe'), subscription }),
  z.object({ action: z.literal('unsubscribe') }),
])
async function load(ownerId: number) {
  let [p] = await db.select().from(planners).where(eq(planners.id, ownerId))
  if (!p) {
    await db
      .insert(planners)
      .values({ id: ownerId, data: multiAccount() ? { items: [], rules: [] } : examples() })
      .onConflictDoNothing()
    ;[p] = await db.select().from(planners).where(eq(planners.id, ownerId))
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
        !multiAccount() &&
        !(await db.select({ id: owners.id }).from(owners).where(isNotNull(owners.passwordHash))).length
      return json(
        { login: true, signup: multiAccount(), google: googleReady(), mail: mailReady(), local, setup },
        401,
      )
    }
    const p = await load(user.ownerId)
    const multi = multiAccount()
    const [owner] = await db
      .select({ displayName: owners.displayName })
      .from(owners)
      .where(eq(owners.id, user.ownerId))
    const [worker] = await db.select().from(workerState).where(eq(workerState.id, statusId()))
    return json({
      pushEnabled: pushEnabled(),
      worker: workerStatus(worker),
      version: p.version,
      accountId: user.ownerId,
      multi,
      displayName: owner?.displayName ?? null,
      data:
        req.nextUrl.searchParams.get('version') === String(p.version) &&
        (!multi || req.nextUrl.searchParams.get('accountId') === String(user.ownerId))
          ? undefined
          : p.data,
      now: Date.now(),
      vapid: process.env.VAPID_PUBLIC,
      subscribed: user.pushMode === 'detail' && !!user.subscription && !!user.subscribedAt,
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
    const current = and(eq(devices.id, user.id), liveSessions(user.ownerId))
    if (b.action === 'unsubscribe') {
      const update = { subscription: null, subscribedAt: null }
      await db.update(devices).set(update).where(current)
      return json({ ok: true })
    }
    if (b.action === 'subscribe') {
      if (!pushEnabled()) return error('Pengingat dijeda di server.', 503)
      const updated = await db.transaction(async (tx) => {
        await tx.select({ id: owners.id }).from(owners).where(eq(owners.id, user.ownerId)).for('update')
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${b.subscription.endpoint}))`)
        const [session] = await tx.select({ id: devices.id }).from(devices).where(current).for('update')
        if (!session) return false
        await tx
          .update(devices)
          .set({ subscription: null, subscribedAt: null })
          .where(sql`${devices.subscription}->>'endpoint' = ${b.subscription.endpoint}`)
        await tx
          .update(devices)
          .set({ subscription: b.subscription, subscribedAt: new Date(), pushMode: 'detail' })
          .where(eq(devices.id, user.id))
        const [planner] = await tx.select().from(planners).where(eq(planners.id, user.ownerId)).for('update')
        if (planner) await refreshSchedule(tx, planner.data, Date.now(), user.ownerId)
        return true
      })
      if (updated && cloudEnabled()) await planCloud(user.ownerId).catch(() => syncCloud())
      return updated ? json({ ok: true }) : error('Silakan masuk kembali.', 401)
    }
    if (b.input.planning?.op === 'journal' && process.env.PUBLIC_ORIGIN)
      return error('Jurnal latihan hanya tersedia secara lokal.', 403)
    if (multiAccount() && b.accountId !== user.ownerId) return error('Akun berubah. Muat ulang halaman.', 409)
    const p = await load(user.ownerId)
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
        .where(and(eq(planners.id, user.ownerId), eq(planners.version, p.version)))
        .returning({ id: planners.id })
      if (rows.length && b.input.kind !== 'plan') {
        if (multiAccount()) {
          const [active] = await tx
            .select({ id: devices.id })
            .from(devices)
            .where(and(liveSessions(user.ownerId), isNotNull(devices.subscription)))
            .limit(1)
          if (!active) return rows.length
        }
        await refreshSchedule(tx, proposal.plan, Date.now(), user.ownerId)
      }
      return rows.length
    })
    if (changed && cloudEnabled()) {
      await planCloud(user.ownerId).catch(() => syncCloud().catch(() => console.error('Queue unavailable')))
    }
    return changed ? json({ ok: true, date: proposal.date }) : stale()
  } catch (e) {
    return e instanceof SyntaxError
      ? error('Data tidak valid.')
      : error('Belum tersimpan. Periksa koneksi dan coba lagi.', 503)
  }
}
