import type { Metadata, Viewport } from 'next'
import '@fontsource-variable/plus-jakarta-sans'
import './style.css'
import './mobile.css'
import './work.css'
import './day.css'
import './interaction.css'
import './report.css'
export const metadata: Metadata = {
  title: 'DoIT · Perencana harian',
  description:
    process.env.MULTI_ACCOUNT === 'true'
      ? 'Susun jadwal, catat waktu kerja, dan lihat progres harianmu dengan DoIT.'
      : 'Jadwal harian dan evaluasi waktu Adika',
  icons: { icon: '/logo.svg', apple: '/icon.png' },
  manifest: '/manifest.webmanifest',
  robots: process.env.MULTI_ACCOUNT === 'true' ? { index: false, follow: false } : undefined,
  appleWebApp: { capable: true, title: 'DoIT' },
}
export const viewport: Viewport = { themeColor: '#f8f8fc', width: 'device-width', initialScale: 1 }
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  )
}
