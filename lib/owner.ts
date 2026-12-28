import { createHash, randomBytes } from 'node:crypto'
import { and, eq, gt, sql } from 'drizzle-orm'
import { db } from '../db/client'
import { devices, googleFlows, limits, owners } from '../db/schema'

export const hash = (s: string) => createHash('sha256').update(s).digest('hex')
export const secret = () => randomBytes(32).toString('base64url')
export const ownerKey = eq(owners.id, 1)
export function origin() {
  const url = process.env.PUBLIC_ORIGIN
  if (!url) return 'http://127.0.0.1:' + (process.env.PORT || '3000')
  if (!url.startsWith('https://') || new URL(url).origin !== url) throw Error('PUBLIC_ORIGIN tidak valid')
  return url
}
export function liveSessions() {
  return and(eq(devices.ownerId, 1), eq(devices.origin, origin()), gt(devices.expires, new Date()))
}

// One bucket per operation across this single-owner app, including multiple web processes.
export async function allow(action: 'password' | 'forgot' | 'google' | 'reset', max: number) {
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
      .where(and(ownerKey, eq(owners.email, email), sql`${owners.passwordHash} is not null`))
      .returning({ id: owners.id })
    if (!row) return
  }
  return origin() + '/#reset=' + token
}
export async function resetPassword(token: string, password: string) {
  const valid = and(
    ownerKey,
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
    await tx.delete(googleFlows)
    await tx.delete(devices)
    await tx.delete(limits).where(eq(limits.action, 'password'))
    return true
  })
}
