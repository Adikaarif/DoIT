import { cloudEnabled, syncCloud } from '@/lib/cloud-reminders'

export const dynamic = 'force-dynamic'
export async function GET(request: Request) {
  if (!cloudEnabled() || request.headers.get('authorization') !== 'Bearer ' + process.env.CRON_SECRET)
    return new Response(null, { status: 401 })
  await syncCloud()
  return new Response(null, { status: 204 })
}
