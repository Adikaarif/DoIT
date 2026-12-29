import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { workerState } from '@/db/schema'
import { cloudEnabled, syncCloud, statusId, workerStatus } from '@/lib/cloud-reminders'

export const dynamic = 'force-dynamic'
export async function GET() {
  const headers = { 'Cache-Control': 'no-store' }
  try {
    const [row] = await db.select().from(workerState).where(eq(workerState.id, statusId()))
    const worker = workerStatus(row)
    if (cloudEnabled() && worker !== 'ready')
      await syncCloud().catch(() => console.error('Queue unavailable'))
    return NextResponse.json({ web: 'ready', database: 'ready', worker }, { headers })
  } catch {
    return NextResponse.json({ web: 'ready', database: 'unavailable' }, { status: 503, headers })
  }
}
