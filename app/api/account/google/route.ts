import { NextRequest, NextResponse } from 'next/server'
import { finishGoogle, googleReady } from '@/lib/google'
import { allowed, error, setCookie } from '@/lib/session'
import { origin } from '@/lib/owner'

export async function GET(req: NextRequest) {
  if (!allowed(req, true) || !googleReady()) return error('Akses ditolak.', 403)
  try {
    return await finishGoogle(req)
  } catch {
    const res = NextResponse.redirect(origin() + '/#google-failed', 303)
    res.headers.set('Cache-Control', 'no-store')
    setCookie(res, 'oidc', '', 0)
    return res
  }
}
