import { defineConfig } from 'drizzle-kit'
import { connectionUrl } from './db/connection'
if (!process.env.DATABASE_URL) process.loadEnvFile()
export default defineConfig({
  dialect: 'postgresql',
  schema: './db/schema.ts',
  out: './drizzle',
  dbCredentials: { url: connectionUrl() },
})
