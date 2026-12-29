import { NextRequest, NextResponse } from 'next/server'
import { and, eq, lt } from 'drizzle-orm'
import { db } from '../db/client'
import { devices, owners } from '../db/schema'
import { hash, liveSessions, multiAccount, origin, secret } from './owner'

export const json = (value: unknown, status = 200) =>
  NextResponse.json(value, { status, headers: { 'Cache-Control': 'private, no-store' } })
export const error = (error: string, status = 400) => json({ error }, status)
export function allowed(req: NextRequest, callback = false) {
  const expected = origin()
  if (req.headers.get('host') !== new URL(expected).host) return false
  if (callback) return req.method === 'GET'
  const from = req.headers.get('origin')
  if (req.headers.get('sec-fetch-site') === 'cross-site' || (from && from !== expected)) return false
  return (
    req.method === 'GET' ||
    (req.method === 'POST' &&
      from === expected &&
      req.headers.get('content-type')?.split(';')[0] === 'application/json')
  )
}
export const cookieName = (name: string) => (process.env.PUBLIC_ORIGIN ? '__Host-' : '') + 'dika_' + name
export function setCookie(res: NextResponse, name: string, value: string, maxAge: number) {
  res.cookies.set(cookieName(name), value, {
    httpOnly: true,
    secure: !!process.env.PUBLIC_ORIGIN,
    sameSite: 'lax',
    maxAge,
    path: '/',
  })
}
function sessionKey(req: NextRequest) {
  const raw = req.cookies.get(cookieName('session'))?.value
  return raw ? hash(raw) : ''
}
export async function device(req: NextRequest) {
  const [current] = await db
    .select()
    .from(devices)
    .where(and(liveSessions(multiAccount() ? null : 1), eq(devices.id, sessionKey(req))))
  if (current && Date.now() - current.lastSeen.getTime() >= 60000)
    await db.update(devices).set({ lastSeen: new Date() }).where(eq(devices.id, current.id))
  return current?.ownerId == null ? undefined : { ...current, ownerId: current.ownerId }
}
function deviceName(req: NextRequest) {
  const ua = req.headers.get('user-agent') || ''
  const platform = ua.match(/iPhone|iPad|Windows|Android|Macintosh|Linux/i)?.[0] || 'Perangkat'
  const browser = /Edg/.test(ua)
    ? 'Edge'
    : /Chrome|CriOS/.test(ua)
      ? 'Chrome'
      : /Firefox|FxiOS/.test(ua)
        ? 'Firefox'
        : /Safari/.test(ua)
          ? 'Safari'
          : 'Web'
  return platform + ' · ' + browser
}
export async function signIn(
  req: NextRequest,
  res: NextResponse,
  passwordHash: string | null,
  linkSub?: string,
  ownerId = 1,
  googleSub?: string,
) {
  const token = secret(),
    maxAge = 30 * 86400
  const ok = await db.transaction(async (tx) => {
    const ownerKey = eq(owners.id, ownerId)
    const [owner] = await tx.select().from(owners).where(ownerKey).for('update')
    if (
      !owner ||
      (googleSub ? owner.googleSub !== googleSub : !passwordHash || owner.passwordHash !== passwordHash)
    )
      return false
    const [old] = await tx
      .delete(devices)
      .where(and(liveSessions(ownerId), eq(devices.id, sessionKey(req))))
      .returning()
    if (linkSub) {
      if (!old || owner.googleSub) throw Error('Tautan tidak berlaku')
      await tx.update(owners).set({ googleSub: linkSub }).where(ownerKey)
    }
    await tx.delete(devices).where(lt(devices.expires, new Date()))
    await tx.insert(devices).values({
      id: hash(token),
      ownerId,
      origin: origin(),
      label: deviceName(req),
      expires: new Date(Date.now() + maxAge * 1000),
      subscription: old?.subscription,
      pushMode: old?.pushMode,
      subscribedAt: old?.subscribedAt,
    })
    return true
  })
  if (!ok) throw Error('Masuk ulang diperlukan')
  setCookie(res, 'session', token, maxAge)
  return res
}
