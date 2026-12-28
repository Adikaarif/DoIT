import { createTransport } from 'nodemailer'
import { resetLink } from './owner'

export const mailReady = () =>
  Boolean(
    process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASSWORD && process.env.MAIL_FROM,
  )

export async function sendRecovery(email: string) {
  const link = await resetLink(email)
  if (!link) return
  const port = Number(process.env.SMTP_PORT || 465)
  const mail = createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    requireTLS: true,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
    connectionTimeout: 10000,
    socketTimeout: 15000,
    disableFileAccess: true,
    disableUrlAccess: true,
  })
  await mail.sendMail({
    from: process.env.MAIL_FROM,
    to: email,
    subject: 'Atur ulang kata sandi DoIT',
    text:
      'Buka tautan berikut untuk mengganti kata sandi. Tautan hanya berlaku sekali selama 15 menit.\n\n' +
      link +
      '\n\nJika kamu tidak meminta perubahan ini, abaikan email ini.',
  })
}
