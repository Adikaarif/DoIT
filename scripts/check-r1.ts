import assert from 'node:assert/strict'
import { withPostgres } from './test-postgres'
import { createHash } from 'node:crypto'
import { appendFileSync, cpSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { Client } from 'pg'
import { planners, taskRecords } from '../db/schema'
import { agenda, type Plan } from '../lib/planner'

const base = '20261226195200_planner'
const r1 = '20261227184948_task_records'
const date = '2026-12-28'
const slot = { start: 540, end: 600 }
const fields = { ...slot, title: 'Uji R1', icon: 0, fixed: false }
const task = { ...fields, date, original: slot, history: [] }
const legacy: Plan = {
  rules: [{ ...fields, id: 'weekly', from: date, days: [0, 2, 4] }],
  items: [
    {
      ...task,
      id: 'weekly_' + date,
      rule: 'weekly',
      done: 612,
      end: 630,
      history: [{ action: 'Diperpanjang', at: 600, before: slot, after: { start: 540, end: 630 } }],
    },
    { ...task, id: 'weekly_2026-12-30', date: '2026-12-30', rule: 'weekly', removed: true },
    { ...task, id: 'stopped', date: '2026-12-29', stopped: 601 },
    { ...task, id: 'midnight', date: '2026-12-31', done: 0 },
  ],
}

async function check(client: Client, root: string, restored: boolean) {
  const db = drizzle({ client })
  const migrationsFolder = join(root, 'migrations')
  const apply = () => migrate(db, { migrationsFolder })
  const copy = (name: string) =>
    cpSync(join('drizzle', name), join(migrationsFolder, name), { recursive: true })
  copy(base)
  if (!restored) {
    await apply()
    await db.insert(planners).values({ id: 1, version: 17, latest: 'request-17', data: legacy })
  }
  const inventory = async () =>
    (await client.query('select id, version, latest, data::text from planners order by id')).rows
  const before = await inventory()
  if (restored && process.env.R1_PLANNER_DIGEST) {
    const digest = createHash('sha256').update(JSON.stringify(before)).digest('hex')
    assert.equal(digest, process.env.R1_PLANNER_DIGEST, 'Salinan berbeda dari sumber')
  }
  const journal = async () =>
    (await client.query('select name from drizzle.__drizzle_migrations order by id')).rows.map((r) => r.name)
  assert.deepEqual(await journal(), [base])
  copy(r1)
  // Inject a failure after the actual DDL, exclusively in the temporary copy.
  appendFileSync(join(migrationsFolder, r1, 'migration.sql'), '\n--> statement-breakpoint\nSELECT 1/0;')
  await assert.rejects(apply, /1\/0|division by zero/)
  assert.equal((await client.query("select to_regclass('public.task_records') as v")).rows[0].v, null)
  assert.deepEqual(await journal(), [base])
  assert.ok(isDeepStrictEqual(await inventory(), before), 'Rollback mengubah jadwal')
  copy(r1)
  for (let pass = 1; pass <= 2; pass++) {
    await apply()
    assert.deepEqual(await journal(), [base, r1])
    assert.ok(isDeepStrictEqual(await inventory(), before), 'Data atau versi berubah')
    const records = await db.select().from(taskRecords)
    let count = 0
    for (const row of await db.select().from(planners)) {
      const { items, rules } = row.data
      const dates = [...new Set(items.map((t) => t.date))].sort()
      const daily = dates.map((d) => agenda(row.data, d).length)
      assert.equal(new Set(items.map((t) => t.id)).size, items.length)
      count += items.length
      for (const t of items) {
        const record = records.find((r) => r.plannerId === row.id && r.taskId === t.id)
        assert.ok(record)
        assert.equal(record.date, t.date)
        assert.equal(record.removed, !!t.removed)
        assert.equal(record.reportedAt, t.done ?? null)
        assert.equal(record.actualStart, null)
        assert.equal(record.actualEnd, null)
        assert.equal(record.activeMinutes, null)
      }
      if (!restored) {
        assert.deepEqual(daily, [1, 1, 0, 1])
        assert.equal(agenda(row.data, '2027-01-01')[0].original.end, 600)
      }
      console.log({
        pass,
        version: row.version,
        items: items.length,
        rules: rules.length,
        daily,
        reports: items.filter((t) => t.done != null).length,
        removed: items.filter((t) => t.removed).length,
        history: items.reduce((n, t) => n + t.history.length, 0),
      })
    }
    assert.equal(records.length, count)
  }
  if (!restored) {
    const current = structuredClone(legacy)
    Object.assign(current.items[0], { actualStart: 545, actualEnd: 605, activeMinutes: 50 })
    await db.update(planners).set({ data: current })
    const report = (await db.select().from(taskRecords)).find((t) => t.taskId === current.items[0].id)
    assert.ok(report)
    assert.deepEqual(
      [report.reportedAt, report.actualStart, report.actualEnd, report.activeMinutes],
      [612, 545, 605, 50],
    )
  }
}

withPostgres(check)
  .then(() => console.log('M1 OK · rollback, migrasi, pengulangan dan rekonsiliasi'))
  .catch((e) => {
    console.error(e.message)
    process.exitCode = 1
  })
