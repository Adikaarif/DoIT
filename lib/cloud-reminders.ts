import { scheduleScope } from './reminders'
import { and, gt } from 'drizzle-orm'
import { db } from '../db/client'
import { reminders } from '../db/schema'
import { pushEnabled } from './push'

export function cloudEnabled() {
  return (
    process.env.VERCEL_ENV === 'production' &&
    pushEnabled() &&
    !!process.env.VAPID_PRIVATE &&
    !!process.env.VAPID_PUBLIC &&
    !!process.env.CRON_SECRET
  )
}

// Row 1 tracks dispatch ticks. Row 3 confirms the daily queue synchronization finished.
export const statusId = () => (cloudEnabled() ? 3 : 1)

export function workerStatus(row?: { checkedAt: Date; enabled: boolean }) {
  const maxAge = cloudEnabled() ? 26 * 3600000 : 30000
  return !row || Date.now() - row.checkedAt.getTime() > maxAge ? 'offline' : row.enabled ? 'ready' : 'paused'
}

// Only timestamps leave the database. tick() checks current tasks and live sessions again.
export async function enqueueTimes(times: number[]) {
  if (!times.length) return
  const { send } = await import('@vercel/queue')
  const unique = [...new Set(times)]
  for (let i = 0; i < unique.length; i += 8) {
    await Promise.all(
      unique.slice(i, i + 8).map(async (at) => {
        const delaySeconds = Math.max(0, Math.ceil((at - Date.now()) / 1000))
        await send(
          'doit-reminders',
          { at },
          {
            delaySeconds,
            retentionSeconds: delaySeconds + 300,
            idempotencyKey: 'wake-' + at,
          },
        )
      }),
    )
  }
}

export async function planCloud(ownerId?: number) {
  if (!cloudEnabled()) return
  const rows = await db
    .selectDistinct({ target: reminders.target })
    .from(reminders)
    .where(
      and(ownerId ? scheduleScope(ownerId) : undefined, gt(reminders.target, new Date(Date.now() - 60000))),
    )
    .orderBy(reminders.target)
  await enqueueTimes(rows.map((r) => r.target.getTime()))
}

export async function syncCloud() {
  if (!cloudEnabled()) return
  const { send } = await import('@vercel/queue')
  const now = Date.now()
  const slot = Math.floor(now / 60000)
  await send(
    'doit-reminders',
    { sync: true, at: now + 10000 },
    {
      idempotencyKey: 'sync-' + slot,
      retentionSeconds: 3600,
      delaySeconds: 10,
    },
  )
}
