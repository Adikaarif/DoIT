import * as webpush from 'web-push'
import { and, eq, sql } from 'drizzle-orm'
import { db } from '../db/client'
import { devices } from '../db/schema'
import { time } from './time'
import type { Task } from './planner'
import { multiAccount } from './owner'

export type Message = { title: string; body: string; tag: string; date?: string; taskId?: string }
export const pushEnabled = () =>
  multiAccount() ? process.env.PUSH_ENABLED === 'true' : process.env.PUSH_ENABLED !== 'false'

export function message(task: Task, kind: 'before' | 'start' | 'end', tag: string): Message {
  const label = { before: 'Mulai 5 menit lagi', start: 'Saatnya mulai', end: 'Sisa 5 menit' }[kind]
  const when = kind === 'end' ? 'selesai ' + time(task.end) : time(task.start) + '–' + time(task.end)
  return {
    title: 'DoIT',
    body: label + ' · ' + task.title + ' · ' + when,
    tag,
    date: task.date,
    taskId: task.id,
  }
}

export async function notify(sub: webpush.PushSubscription, payload: Message, ttl: number) {
  return webpush.sendNotification(sub, JSON.stringify(payload), {
    TTL: ttl,
    urgency: 'high',
    timeout: 10000,
    vapidDetails: {
      subject: process.env.VAPID_CONTACT || process.env.PUBLIC_ORIGIN || 'https://127.0.0.1',
      publicKey: process.env.VAPID_PUBLIC!,
      privateKey: process.env.VAPID_PRIVATE!,
    },
  })
}

export async function deliver(
  id: string,
  sub: webpush.PushSubscription,
  payload: Message,
  ttl: number,
  send = notify,
) {
  try {
    const result = await send(sub, payload, ttl)
    return { status: 'accepted', code: result.statusCode }
  } catch (e) {
    const { statusCode: code, headers } = e as { statusCode?: number; headers?: Record<string, string> }
    if (code === 404 || code === 410) {
      await db
        .update(devices)
        .set({ subscription: null, subscribedAt: null })
        .where(and(eq(devices.id, id), sql`${devices.subscription}->>'endpoint' = ${sub.endpoint}`))
      return { status: 'expired', code }
    }
    if (code === 429 || code === 503) {
      const retry = headers?.['retry-after']
      const wait =
        retry === undefined
          ? 5000
          : /^\d+$/.test(retry)
            ? Number(retry) * 1000
            : Date.parse(retry) - Date.now()
      return { status: 'retry', code, wait: Math.max(wait, 5000) }
    }
    return { status: code ? 'failed' : 'unknown', code }
  }
}
