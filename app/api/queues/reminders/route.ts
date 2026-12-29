import { handleCallback } from '@vercel/queue'
import { cloudEnabled, enqueueTimes, planCloud, statusId } from '@/lib/cloud-reminders'
import { db } from '@/db/client'
import { sent, workerState } from '@/db/schema'
import { and, eq, gt, isNotNull } from 'drizzle-orm'
import { tick } from '@/lib/reminders'

const callback = handleCallback(async (payload: unknown) => {
  if (!cloudEnabled()) return
  const { at, sync } = payload as { at?: number; sync?: boolean }
  if (!sync && (!at || !Number.isSafeInteger(at) || Date.now() >= at + 60000)) return
  if (at && Date.now() < at) throw Error('Premature reminder')
  await tick(Date.now, undefined, !!sync)
  const retries = await db
    .select({ at: sent.retryAt })
    .from(sent)
    .where(
      and(eq(sent.status, 'retry'), isNotNull(sent.retryAt), gt(sent.target, new Date(Date.now() - 60000))),
    )
  await enqueueTimes(retries.map((r) => r.at!.getTime()))
  if (sync) {
    await planCloud()
    // Exercise the delayed dispatch path once per day, even with no active tasks.
    const checkAt = Date.now() + 15000
    await enqueueTimes([checkAt])
    const checkedAt = new Date()
    await db
      .insert(workerState)
      .values({ id: statusId(), checkedAt, enabled: true })
      .onConflictDoUpdate({ target: workerState.id, set: { checkedAt, enabled: true } })
    console.info('Reminder queue synchronized', at ? Date.now() - at : null)
  } else {
    console.info('Reminder tick complete', at ? Date.now() - at : null)
  }
})

export async function POST(request: Request) {
  return callback(request)
}
