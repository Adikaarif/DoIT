import type { NextRequest } from 'next/server'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/db/client'
import { planners } from '@/db/schema'
import { allowed, device, error } from '@/lib/session'
import { productData, sessionsCsv, validPeriod } from '@/lib/export'
import { clock } from '@/lib/time'

const options = z.union([
  z.strictObject({ format: z.literal('json') }),
  z
    .strictObject({ format: z.literal('csv'), from: z.iso.date(), to: z.iso.date() })
    .refine((q) => validPeriod(q.from, q.to)),
])

export async function GET(req: NextRequest) {
  try {
    if (!allowed(req)) return error('Alamat aplikasi tidak sesuai.', 403)
    const user = await device(req)
    if (!user) return error('Masuk kembali untuk mengunduh data.', 401)
    const result = options.safeParse(Object.fromEntries(req.nextUrl.searchParams))
    if (!result.success) return error('Pilih format dan rentang tanggal yang valid, maksimal 366 hari.')
    const q = result.data
    const [p] = await db
      .select({ data: planners.data, version: planners.version })
      .from(planners)
      .where(eq(planners.id, user.ownerId))
    if (!p) return error('Jadwal belum tersedia.', 404)
    const now = Date.now()
    const label = q.format === 'csv' ? q.from + '_' + q.to : clock(now).date
    const body =
      q.format === 'csv'
        ? sessionsCsv(p.data, q.from, q.to, now)
        : JSON.stringify(productData(p.data, p.version, now), null, 2)
    return new Response(body, {
      headers: {
        'Content-Type': (q.format === 'csv' ? 'text/csv' : 'application/json') + '; charset=utf-8',
        'Content-Disposition': 'attachment; filename="DoIT-' + label + '.' + q.format + '"',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch {
    return error('Ekspor gagal. Coba unduh kembali.', 503)
  }
}
