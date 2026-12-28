import { and, eq, gt, lte, lt, isNotNull, sql } from 'drizzle-orm'
import { db } from '../db/client'
import { devices, planners, reminders, sent, workerState } from '../db/schema'
import { hash, liveSessions } from './owner'
import { agenda, reminderTimes, closed, type Plan } from './planner'
import { deliver, message, notify, pushEnabled } from './push'
import { add, clock, time } from './time'

type Job = typeof reminders.$inferSelect
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
const minute = 60000

export function scheduled(plan: Plan, now: number) {
  const today = clock(now).date
  const jobs: Job[] = []
  for (const date of [today, add(today, 1)]) {
    for (const task of agenda(plan, date)) {
      if (task.sample || closed(task)) continue
      for (const at of reminderTimes(task)) {
        const kind = at === task.start || (at === task.snooze && at !== task.end - 5) ? 'start' : 'end'
        const target = new Date(date + 'T' + time(at) + ':00+07:00')
        if (target.getTime() + minute <= now) continue
        jobs.push({
          key: hash(JSON.stringify([task.id, date, kind, at])),
          taskId: task.id,
          date,
          kind,
          target,
        })
      }
    }
  }
  return jobs
}

// Call after locking planner 1. Replacing two days is atomic with the schedule edit.
export async function refreshSchedule(tx: Tx, plan: Plan, now = Date.now()) {
  const existing = await tx
    .select({ key: reminders.key })
    .from(reminders)
    .where(lte(reminders.target, new Date(now)))
  const due = new Set(existing.map((j) => j.key))
  const jobs = scheduled(plan, now).filter((j) => j.target.getTime() >= now || due.has(j.key))
  await tx.delete(reminders)
  for (let i = 0; i < jobs.length; i += 1000) await tx.insert(reminders).values(jobs.slice(i, i + 1000))
}

async function dispatch(job: Job, deviceId: string, now: () => number, send: typeof notify) {
  const [row] = await db
    .select({ subscription: devices.subscription })
    .from(devices)
    .innerJoin(reminders, eq(reminders.key, job.key))
    .where(and(eq(devices.id, deviceId), liveSessions(), lte(devices.subscribedAt, job.target)))
  const sub = row?.subscription
  if (!sub) return
  const key = hash(JSON.stringify([sub.endpoint, job.key]))
  const at = new Date(now())
  const deadline = job.target.getTime() + minute
  if (at.getTime() >= deadline) return

  // Claim before sending. A crash or an ambiguous network response must never cause a replay.
  const [claim] = await db
    .insert(sent)
    .values({ key, target: job.target, attempted: at })
    .onConflictDoUpdate({
      target: sent.key,
      set: {
        status: 'unknown',
        attempted: at,
        attempts: sql`${sent.attempts}+1`,
        retryAt: null,
        code: null,
      },
      setWhere: and(eq(sent.status, 'retry'), lte(sent.retryAt, at), lt(sent.attempts, 3)),
    })
    .returning({ attempts: sent.attempts })
  if (!claim) return
  const [current] = await db
    .select({ mode: devices.pushMode, plan: planners.data })
    .from(devices)
    .innerJoin(planners, eq(planners.id, 1))
    .innerJoin(reminders, eq(reminders.key, job.key))
    .where(
      and(
        eq(devices.id, deviceId),
        liveSessions(),
        lte(devices.subscribedAt, job.target),
        sql`${devices.subscription}->>'endpoint'=${sub.endpoint}`,
      ),
    )
  const task = current && agenda(current.plan, job.date).find((t) => t.id === job.taskId)
  const ttl = Math.floor((deadline - now()) / 1000)
  if (!task || closed(task) || task.sample || ttl <= 0) {
    await db
      .update(sent)
      .set({ status: ttl <= 0 ? 'late' : 'cancelled' })
      .where(eq(sent.key, key))
    return
  }
  const outcome = await deliver(deviceId, sub, message(task, job.kind, current.mode, key), ttl, send)
  const retry = now() + (outcome.wait ?? 0)
  const canRetry = outcome.status === 'retry' && claim.attempts < 3 && retry < deadline - 1000
  const status = outcome.status === 'retry' && !canRetry ? 'failed' : outcome.status
  await db
    .update(sent)
    .set({ status, code: outcome.code, retryAt: canRetry ? new Date(retry) : null })
    .where(eq(sent.key, key))
  console.info('push', job.kind, job.target.toISOString(), at.toISOString(), status, outcome.code ?? '-')
}

export async function tick(now = Date.now, send = notify) {
  const stamp = now()
  const current = new Date(stamp)
  const [last] = await db.select().from(workerState).where(eq(workerState.id, 1))
  const enabled = pushEnabled()
  const day = clock(stamp).date
  let missed = 0
  if (last?.enabled && stamp - last.checkedAt.getTime() > minute) {
    const [count] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(reminders)
      .where(and(gt(reminders.target, last.checkedAt), lte(reminders.target, new Date(stamp - minute))))
    missed = count.n
  }
  if (!last || clock(last.checkedAt.getTime()).date !== day) {
    await db.transaction(async (tx) => {
      const [planner] = await tx.select().from(planners).where(eq(planners.id, 1)).for('update')
      if (planner) await refreshSchedule(tx, planner.data, stamp)
      await tx.delete(sent).where(lt(sent.created, new Date(stamp - 7 * 86400000)))
    })
  }
  await db
    .update(sent)
    .set({ status: 'late', retryAt: null })
    .where(and(eq(sent.status, 'retry'), lte(sent.target, new Date(stamp - minute))))
  if (enabled) {
    const jobs = await db
      .select()
      .from(reminders)
      .where(and(lte(reminders.target, current), gt(reminders.target, new Date(stamp - minute))))
    if (jobs.length) {
      const recipients = await db
        .select({ id: devices.id })
        .from(devices)
        .where(and(liveSessions(), isNotNull(devices.subscription)))
      for (const job of jobs) await Promise.all(recipients.map((d) => dispatch(job, d.id, now, send)))
    }
  }
  await db
    .insert(workerState)
    .values({ id: 1, checkedAt: current, enabled, missed })
    .onConflictDoUpdate({
      target: workerState.id,
      set: { checkedAt: current, enabled, missed: sql`${workerState.missed}+${missed}` },
      setWhere: lt(workerState.checkedAt, current),
    })
}
