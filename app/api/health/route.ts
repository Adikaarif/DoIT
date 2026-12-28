import { NextResponse } from 'next/server'
import { db } from '@/db/client'
import { workerState } from '@/db/schema'

export const dynamic = 'force-dynamic'
export async function GET() {
  const headers = { 'Cache-Control': 'no-store' }
  try {
    const [row] = await db.select().from(workerState).limit(1)
    const worker =
      !row || Date.now() - row.checkedAt.getTime() > 30000 ? 'offline' : row.enabled ? 'ready' : 'paused'
    return NextResponse.json({ web: 'ready', database: 'ready', worker }, { headers })
  } catch {
    return NextResponse.json({ web: 'ready', database: 'unavailable' }, { status: 503, headers })
  }
}
