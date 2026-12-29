import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { eq } from 'drizzle-orm'
import { devices, owners, planners, reminders, sent, workerState } from '../db/schema'
import type { Plan, Task } from '../lib/planner'
import type { Message, notify } from '../lib/push'
import { withPostgres } from './test-postgres'

withPostgres(async (client, _root, restored, uri) => {
  const origin = 'https://127.0.0.1:8443'
  Object.assign(process.env, { DATABASE_URL: uri, PUBLIC_ORIGIN: origin, PUSH_ENABLED: 'true' })
  const digest = async (query: string) =>
    createHash('sha256')
      .update(JSON.stringify((await client.query(query)).rows))
      .digest('hex')
  const snapshot = async () => [
    await digest('select id, version, latest, data::text from planners order by id'),
    await digest('select id, owner_id, session_id, subscription from devices order by id'),
    await digest('select * from owners order by id'),
  ]
  const before = restored ? await snapshot() : undefined
  const isolated = drizzle({ client })
  for (let i = 0; i < 2; i++) await migrate(isolated, { migrationsFolder: 'drizzle' })
  if (before) {
    assert.deepEqual(await snapshot(), before)
    if (process.env.R1_PLANNER_DIGEST) assert.equal(before[0], process.env.R1_PLANNER_DIGEST)
    console.log('R3 restore + migration twice · planner, owner, sessions and subscriptions unchanged')
    return
  }
  const { pool, db } = await import('../db/client')
  try {
    const { refreshSchedule, scheduled, tick } = await import('../lib/reminders')
    const date = '2026-12-28',
      base = Date.parse(date + 'T09:00:00+07:00')
    const fields = { title: 'Uji privat', start: 540, end: 600, icon: 0, fixed: false }
    const task: Task = { ...fields, date, id: 'A', original: { start: 540, end: 600 }, history: [] }
    const plan = (...items: Task[]): Plan => ({ items, rules: [] })
    let at = base - 10000
    const save = async (data: Plan) =>
      db.transaction(async (tx) => {
        await tx
          .insert(planners)
          .values({ id: 1, data })
          .onConflictDoUpdate({ target: planners.id, set: { data } })
        await refreshSchedule(tx, data, at)
      })
    const times = async () =>
      (await db.select().from(reminders).orderBy(reminders.target)).map((j) => (+j.target - base) / 60000)
    const jobs = (...items: Task[]) => scheduled(plan(...items), at).map((j) => j.kind)
    assert.deepEqual(jobs({ ...task, end: 545 }), ['start'])
    assert.deepEqual(jobs({ ...task, end: 546 }), ['start', 'end'])
    assert.deepEqual(jobs({ ...task, sample: true }), [])
    assert.deepEqual(
      jobs({
        ...task,
        history: [{ action: 'Diperpanjang', at: base, before: task.original, after: task.original }],
      }),
      ['end'],
    )
    await db.insert(owners).values({ id: 1, email: 'test@example.test' })
    const device = (id: string) => ({
      id,
      ownerId: 1,
      origin,
      expires: new Date(Date.now() + 86400000),
      subscribedAt: new Date(0),
      subscription: { endpoint: 'https://push.invalid/' + id, keys: { auth: 'test', p256dh: 'test' } },
    })
    await db
      .insert(devices)
      .values([
        device('a'),
        device('b'),
        { ...device('legacy'), pushMode: 'private' },
        { ...device('old'), expires: new Date(0) },
        { ...device('other'), origin: 'https://other.invalid' },
        { ...device('late'), subscribedAt: new Date(base + 1000) },
      ])
    const calls: { id: string; payload: Message; ttl: number }[] = []
    let failure: number | undefined
    const send: typeof notify = async (sub, payload, ttl) => {
      calls.push({ id: sub.endpoint.split('/').at(-1)!, payload, ttl })
      if (failure === 0) throw Error('timeout')
      if (failure) throw { statusCode: failure, headers: { 'retry-after': '7' } }
      return { statusCode: 201, body: '', headers: {} }
    }
    const run = () => tick(() => at, send)
    await save(plan(task))
    await run()
    assert.deepEqual(await times(), [0, 55])
    at = base + 2000
    await Promise.all([run(), run()])
    assert.equal(calls.length, 2)
    assert.match(calls.find((c) => c.id === 'a')!.payload.body, /Uji privat/)
    assert.match(JSON.stringify(calls.find((c) => c.id === 'b')!.payload), /Uji privat/)
    assert.equal(calls[0].ttl, 58)
    await save(plan({ ...task, title: 'Judul baru' }))
    await run()
    assert.equal(calls.length, 2)
    await db.delete(devices).where(eq(devices.id, 'late'))
    at = base + 55 * 60000
    await run()
    assert.equal(calls.length, 4)
    for (const c of calls.slice(2)) assert.match(c.payload.body, /Sisa 5 menit.*Judul baru/)
    console.log(
      'AC16 simulated · 09:00/09:55 WIB, 2 workers, detail and legacy privacy, TTL and session filtering OK',
    )
    await db.delete(devices).where(eq(devices.id, 'b'))
    const next = { ...task, id: 'B', start: 600, end: 660 }
    for (const closed of [{ done: 647 }, { removed: true }, { stopped: 647 }]) {
      await save(plan(next))
      await save(plan({ ...next, ...closed }))
      assert.deepEqual(await times(), [])
    }
    await save(plan({ ...next, start: 660, end: 720 }))
    assert.deepEqual(await times(), [115, 120, 175])
    at = base + 60 * 60000 + 2000
    await save(plan(next))
    assert.deepEqual(await times(), [115])
    await run()
    assert.equal(calls.length, 4)
    console.log('AC17–18 · closed, deleted, moved, reopened after start, 5/6 minutes and extension OK')

    const attempt = async (min: number, code: number) => {
      at = base + min * 60000 - 10000
      await save(plan({ ...task, id: String(min), start: 540 + min, end: 545 + min }))
      failure = code
      at += 10000
      await run()
    }
    await attempt(130, 503)
    at += 5000
    await run()
    assert.equal(calls.length, 5)
    at += 2000
    failure = undefined
    await Promise.all([run(), run()])
    assert.equal(calls.length, 6)
    assert.equal(calls.at(-1)?.ttl, 53)
    await attempt(140, 0)
    at += 10000
    await run()
    assert.equal(calls.length, 7)
    await attempt(150, 429)
    for (let i = 0; i < 3; i++) {
      at += 8000
      await run()
    }
    assert.equal(calls.length, 10)
    await attempt(160, 503)
    at += 61000
    await run()
    assert.equal(calls.length, 11)
    await attempt(170, 410)
    assert.equal((await db.select().from(devices).where(eq(devices.id, 'a')))[0].subscription, null)
    const outcomes = (await db.select().from(sent)).map((r) => [r.status, r.attempts])
    for (const [status, attempts] of [
      ['accepted', 2],
      ['unknown', 1],
      ['failed', 3],
      ['late', 1],
      ['expired', 1],
    ])
      assert.ok(outcomes.some(([s, n]) => s === status && n === attempts))
    console.log('AC19 · expiry, no late replay, unknown response, retry budget and Retry-After OK')
    await save({ items: [], rules: [{ ...fields, id: 'daily', from: date, days: [0, 1, 2, 3, 4, 5, 6] }] })
    assert.deepEqual(await times(), [1435, 1440, 1495])
    at = base + 15 * 3600000
    await Promise.all([run(), run()])
    assert.deepEqual(await times(), [1435, 1440, 1495, 2875, 2880, 2935])
    at = base + 1442 * 60000
    await run()
    assert.ok((await db.select().from(workerState))[0].missed >= 1)
    assert.equal(calls.length, 12)
    const midnight = scheduled(plan({ ...task, start: 2, end: 7 }), base - 10 * 3600000)
    assert.deepEqual(
      midnight.map((j) => j.kind),
      ['before', 'start'],
    )
    assert.equal(+midnight[0].target, base - 543 * 60000)
    failure = undefined
    // Restart the simulated clock for the separate multi-account environment.
    await db.delete(workerState)
    const personal = await times()
    process.env.MULTI_ACCOUNT = 'true'
    const two = [2, 20]
    at = base - 6 * 60000
    for (const id of two) {
      await db.insert(owners).values({ id, email: id + '@example.test' })
      await db.insert(devices).values({ ...device(String(id)), ownerId: id })
      await db.insert(planners).values({ id, data: plan({ ...task, title: 'Owner ' + id }) })
    }
    await tick(() => at, send, true)
    assert.deepEqual(await times(), [-5, -5, 0, 0, 55, 55, ...personal])
    await db.transaction((tx) => refreshSchedule(tx, plan({ ...task, title: 'Owner 2' }), at, 2))
    calls.length = 0
    at = base - 5 * 60000
    await Promise.all([run(), run()])
    assert.deepEqual(calls.map((c) => c.id).sort(), ['2', '20'])
    for (const c of calls) assert.ok(c.payload.body.includes('Mulai 5 menit lagi · Owner ' + c.id + ' ·'))
    await db.transaction(async tx => {
      await tx.update(planners).set({ data: plan() }).where(eq(planners.id, 2))
      await refreshSchedule(tx, plan(), at, 2)
    })
    assert.deepEqual(await times(), [-5, 0, 55, ...personal])
    at = base
    await run()
    at = base + 55 * 60000
    await run()
    assert.deepEqual(calls.slice(2).map(c => c.id), ['20', '20'])
    assert.match(calls[2].payload.body, /Saatnya mulai.*Owner 20/)
    assert.match(calls[3].payload.body, /Sisa 5 menit.*Owner 20/)
    console.log('Pre-start, midnight, per-owner dispatch, duplicate suppression and isolated edits OK')
    console.log('AC47 · WIB rollover and missed trigger accounting OK')
  } finally {
    await pool.end()
  }
}).catch((e) => {
  console.error(
    e.message.slice(0, 200),
    e.stack?.split('\n').find((s: string) => s.includes('check-r3.ts:')),
  )
  process.exitCode = 1
})
