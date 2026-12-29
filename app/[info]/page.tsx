import Link from 'next/link'
import { notFound } from 'next/navigation'

const pages = {
  tentang: {
    title: 'Tentang',
    text: 'DoIT membantu pemilik akun menyusun jadwal, mencatat waktu kerja, dan melihat progres harian.',
  },
  privasi: {
    title: 'Privasi',
    text: 'DoIT menyimpan jadwal, profil, dan sesi perangkat di database instalasi. Akses ke jadwal memerlukan akun pemilik.',
  },
  ketentuan: {
    title: 'Ketentuan penggunaan',
    text: 'DoIT disediakan untuk penggunaan pribadi. Akses akun dan data dikelola oleh pemilik instalasi.',
  },
}

export default async function PublicInfo({ params }: { params: Promise<{ info: string }> }) {
  const { info } = await params
  if (!Object.hasOwn(pages, info)) notFound()
  const page = pages[info as keyof typeof pages]

  return (
    <main className="center auth-page">
      <article className="box public-info">
        <span className="brand">
          <img src="/logo.svg" width="36" height="36" alt="" />
          DoIT
        </span>
        <h1>{page.title}</h1>
        <p>{page.text}</p>
        <nav className="auth-info" aria-label="Informasi DoIT">
          <Link href="/">Masuk</Link>
          {Object.entries(pages).filter(([slug]) => slug !== info).map(([slug, entry]) => (
            <Link key={slug} href={`/${slug}`}>{entry.title}</Link>
          ))}
        </nav>
      </article>
    </main>
  )
}
