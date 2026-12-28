import { z } from 'zod'
import * as webpush from 'web-push'
import { connectionUrl } from '../db/connection'

const required = z.string().trim().min(1)
const settings = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  PUBLIC_ORIGIN: z.url({ protocol: /^https$/ }).refine((v) => new URL(v).origin === v),
  VAPID_CONTACT: z.url({ protocol: /^(mailto|https)$/ }),
  VAPID_PUBLIC: required,
  VAPID_PRIVATE: required,
  PUSH_ENABLED: z.enum(['true', 'false']),
})
const web = settings.extend({
  PORT: z.coerce.number().int().min(1).max(65535),
  GOOGLE_CLIENT_ID: required,
  GOOGLE_CLIENT_SECRET: required,
  MAIL_FROM: z.email(),
  SMTP_USER: required,
  SMTP_HOST: required,
  SMTP_PASSWORD: required,
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).optional(),
})
const result = (process.argv[2] === 'worker' ? settings : web).safeParse(process.env)
if (!result.success) {
  console.error(
    'Konfigurasi cloud tidak lengkap atau tidak valid:',
    result.error.issues.map((i) => i.path.join('.')).join(', '),
  )
  process.exit(1)
}
try {
  connectionUrl()
  const c = result.data
  webpush.setVapidDetails(c.VAPID_CONTACT, c.VAPID_PUBLIC, c.VAPID_PRIVATE)
} catch {
  console.error('Periksa konfigurasi koneksi privat dan kunci Web Push.')
  process.exit(1)
}
