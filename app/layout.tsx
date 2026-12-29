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
  description: 'Perencana jadwal harian dan evaluasi waktu pribadi.',
  icons: { icon: '/logo.svg', apple: '/icon.png' },
  manifest: '/manifest.webmanifest',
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
