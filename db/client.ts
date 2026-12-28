import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import { connectionUrl } from './connection'
const cache = globalThis as typeof globalThis & { dikaPool?: Pool }
export const pool = (cache.dikaPool ??= new Pool({
  connectionString: process.env.DATABASE_URL ? connectionUrl() : undefined,
  max: 5,
  connectionTimeoutMillis: 3000,
}))
export const db = drizzle({ client: pool })
