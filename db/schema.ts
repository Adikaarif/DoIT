import { sql } from 'drizzle-orm'
import { pgTable, pgView, integer, text, jsonb, timestamp, boolean, check, uuid } from 'drizzle-orm/pg-core'
import type { Plan } from '../lib/planner'
import type { PushSubscription } from 'web-push'

// A single owner's schedule is committed as one versioned document, including exceptions and history.
export const planners = pgTable(
  'planners',
  {
    id: integer().primaryKey(),
    version: integer().notNull().default(1),
    latest: text(),
    data: jsonb().$type<Plan>().notNull(),
  },
  (t) => [
    check(
      'one_running_timer',
      sql`jsonb_array_length(jsonb_path_query_array(${t.data}, '$.items[*] ? (@.running >= 0)')) <= 1`,
    ),
  ],
)

// Stored sessions only. Unmodified occurrences are still derived by agenda().
export const taskRecords = pgView('task_records', {
  plannerId: integer('planner_id').notNull(),
  taskId: text('task_id').notNull(),
  date: text().notNull(),
  removed: boolean().notNull(),
  reportedAt: integer('reported_at'),
  actualStart: integer('actual_start'),
  actualEnd: integer('actual_end'),
  activeMinutes: integer('active_minutes'),
}).as(sql`
  SELECT p.id AS planner_id, t->>'id' AS task_id, t->>'date' AS date,
    coalesce((t->>'removed')::boolean, false) AS removed,
    (t->>'done')::integer AS reported_at,
    (t->>'actualStart')::integer AS actual_start,
    (t->>'actualEnd')::integer AS actual_end,
    (t->>'activeMinutes')::integer AS active_minutes
  FROM "public"."planners" p
  CROSS JOIN LATERAL jsonb_array_elements(p.data->'items') AS t
`)

export const owners = pgTable('owners', {
  id: integer().primaryKey().generatedByDefaultAsIdentity({ startWith: 2 }),
  email: text().notNull().unique(),
  displayName: text('display_name'),
  passwordHash: text('password_hash'),
  googleSub: text('google_sub').unique(),
  resetHash: text('reset_hash').unique(),
  resetExpires: timestamp('reset_expires', { withTimezone: true }),
})

export const devices = pgTable('devices', {
  id: text().primaryKey(),
  // Legacy rows have no owner or origin and cannot authenticate.
  ownerId: integer('owner_id').references(() => owners.id),
  origin: text(),
  sessionId: uuid('session_id').defaultRandom().notNull().unique(),
  label: text(),
  lastSeen: timestamp('last_seen', { withTimezone: true }).defaultNow().notNull(),
  expires: timestamp({ withTimezone: true }).notNull(),
  subscription: jsonb().$type<PushSubscription>(),
  pushMode: text('push_mode', { enum: ['detail', 'private'] })
    .notNull()
    .default('detail'),
  subscribedAt: timestamp('subscribed_at', { withTimezone: true }),
})
export const googleFlows = pgTable('google_flows', {
  id: text().primaryKey(),
  state: text().notNull(),
  nonce: text().notNull(),
  verifier: text().notNull(),
  origin: text().notNull(),
  linkSession: text('link_session').references(() => devices.id, { onDelete: 'cascade' }),
  expires: timestamp({ withTimezone: true }).notNull(),
})
export const limits = pgTable('auth_limits', {
  action: text().primaryKey(),
  attempts: integer().notNull(),
  until: timestamp({ withTimezone: true }).notNull(),
})
export const sent = pgTable('sent_reminders', {
  key: text().primaryKey(),
  created: timestamp({ withTimezone: true }).defaultNow().notNull(),
  target: timestamp({ withTimezone: true }),
  attempted: timestamp({ withTimezone: true }),
  status: text().notNull().default('unknown'),
  attempts: integer().notNull().default(1),
  retryAt: timestamp('retry_at', { withTimezone: true }),
  code: integer(),
})

export const reminders = pgTable('reminder_schedule', {
  key: text().primaryKey(),
  taskId: text('task_id').notNull(),
  date: text().notNull(),
  kind: text({ enum: ['before', 'start', 'end'] }).notNull(),
  target: timestamp({ withTimezone: true }).notNull(),
})
export const workerState = pgTable('reminder_worker', {
  id: integer().primaryKey(),
  checkedAt: timestamp('checked_at', { withTimezone: true }).notNull(),
  missed: integer().notNull().default(0),
  enabled: boolean().notNull(),
})
