import { createHash, randomBytes } from 'node:crypto'
import { and, eq, gt, isNotNull, isNull, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db/client'
import { devices, googleFlows, limits, owners } from '../db/schema'

export const hash = (s: string) => createHash('sha256').update(s).digest('hex')
export const secret = () => randomBytes(32).toString('base64url')
export const ownerKey = eq(owners.id, 1)
export const multiAccount = () => process.env.MULTI_ACCOUNT === 'true'
export const profileNameSchema = z.string().trim().min(1).max(60).refine((name) => !/[\u0000-\u001f\u007f]/.test(name))
export function origin() {
  const url = process.env.PUBLIC_ORIGIN
  if (!url) return 'http://127.0.0.1:' + (process.env.PORT || '3000')
  if (!url.startsWith('https://') || new URL(url).origin !== url) throw Error('PUBLIC_ORIGIN tidak valid')
  return url
}
export function liveSessions(ownerId: number | null = 1) {
  return and(
    ownerId === null ? isNotNull(devices.ownerId) : eq(devices.ownerId, ownerId),
    eq(devices.origin, origin()),
    gt(devices.expires, new Date()),
  )
}

// One bucket per operation across this single-owner app, including multiple web processes.
export async function allow(action: string, max: number) {
  const until = new Date(Date.now() + 15 * 60000)
  const [result] = await db
    .insert(limits)
    .values({ action, attempts: 1, until })
    .onConflictDoUpdate({
      target: limits.action,
      set: {
        attempts: sql`case when ${limits.until} <= now() then 1 else ${limits.attempts} + 1 end`,
        until: sql`case when ${limits.until} <= now() then excluded.until else ${limits.until} end`,
      },
    })
    .returning()
  return result.attempts <= max
}

export async function resetLink(email: string, setup = false) {
  const token = secret()
  const values = { resetHash: hash(token), resetExpires: new Date(Date.now() + 15 * 60000) }
  if (setup) {
    if (multiAccount()) throw Error('Gunakan pendaftaran akun.')
    // Only the private CLI may initialize the address. It cannot replace an active owner.
    const [row] = await db
      .insert(owners)
      .values({ id: 1, email, ...values })
      .onConflictDoUpdate({
        target: owners.id,
        set: { email, ...values },
        setWhere: sql`${owners.passwordHash} is null`,
      })
      .returning({ id: owners.id })
    if (!row) throw Error('Pemilik sudah terdaftar.')
  } else {
    const [row] = await db
      .update(owners)
      .set(values)
      .where(
        and(multiAccount() ? undefined : ownerKey, eq(owners.email, email), isNotNull(owners.passwordHash)),
      )
      .returning({ id: owners.id })
    if (!row) return
  }
  return origin() + '/#reset=' + token
}
export async function resetPassword(token: string, password: string) {
  const valid = and(
    multiAccount() ? undefined : ownerKey,
    eq(owners.resetHash, hash(token)),
    sql`${owners.resetExpires} > clock_timestamp()`,
  )
  if (!(await db.select({ id: owners.id }).from(owners).where(valid)).length) return false
  const argon = await import('argon2')
  const passwordHash = await argon.hash(password, { type: argon.argon2id })
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(owners)
      .set({ passwordHash, resetHash: null, resetExpires: null })
      .where(valid)
      .returning({ id: owners.id })
    if (!row) return false
    if (!multiAccount()) {
      await tx.delete(googleFlows)
      await tx.delete(limits).where(eq(limits.action, 'password'))
    }
    await tx.delete(devices).where(eq(devices.ownerId, row.id))
    return true
  })
}

export async function firstPasswordLink(ownerId: number, subject: string) {
  if (!multiAccount()) return
  const token = secret()
  const [row] = await db
    .update(owners)
    .set({ resetHash: hash(token), resetExpires: new Date(Date.now() + 15 * 60000) })
    .where(and(eq(owners.id, ownerId), eq(owners.googleSub, subject), isNull(owners.passwordHash)))
    .returning({ id: owners.id })
  if (row) return origin() + '/#reset=' + token
}
