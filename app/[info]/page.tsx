import Link from 'next/link'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'

const pages = {
  tentang: {
    title: 'Tentang DoIT',
    paragraphs: [
      'DoIT adalah perencana harian. Susun tugas dan rentang waktunya, catat waktu kerja dengan timer, lalu lihat progres dan bandingkan jadwal dengan waktu aktual.',
      'Versi multiakun ini menyediakan jadwal terpisah untuk setiap pengguna. Kamu bisa membuat akun dengan email dan kata sandi atau memakai akun Google.',
    ],
  },
  privasi: {
    title: 'Privasi DoIT',
    paragraphs: [
      'Saat kamu masuk dengan Google, DoIT menggunakan alamat email terverifikasi dan pengenal akun untuk membuat atau mengenali akunmu. DoIT juga menyimpan nama dari Google saat nama profil DoIT masih kosong. Kamu bisa mengubahnya di Profil. DoIT tidak menyimpan foto profil Google atau meminta akses ke Gmail, Drive, atau Kalender Google.',
      'DoIT menyimpan tugas, jadwal, tujuan, catatan waktu, dan informasi sesi untuk menyinkronkan fitur di perangkatmu. Jika kamu mengaktifkan pengingat, DoIT menyimpan langganan notifikasi perangkat dan mengirim judul serta waktu tugas. Vercel menjalankan aplikasi dan Neon menyimpan data. DoIT tidak menjual data Google atau menggunakannya untuk iklan.',
      'Gunakan Akun dan perangkat untuk mengakhiri sesi perangkat lain atau Ekspor data untuk mengunduh jadwalmu. Kamu bisa mencabut akses DoIT melalui pengaturan akun Google. Pencabutan akses Google tidak menghapus data yang sudah tersimpan di DoIT.',
    ],
  },
  ketentuan: {
    title: 'Ketentuan penggunaan DoIT',
    paragraphs: [
      'DoIT multiakun tersedia untuk uji coba perencanaan pribadi. Gunakan akun milikmu dan simpan hanya data yang sesuai untuk uji coba.',
      'Jaga akses ke akun dan perangkatmu. Gunakan DoIT sesuai hukum yang berlaku dan hormati privasi serta akun pengguna lain.',
    ],
  },
}

const privateInfo: Record<keyof typeof pages, string> = {
  tentang: 'DoIT pribadi membantu pemilik akun menyusun jadwal, mencatat waktu kerja, dan melihat progres harian.',
  privasi: 'DoIT pribadi menyimpan jadwal, profil, dan sesi perangkat di database tersendiri. Akses ke jadwal memerlukan akun pemilik.',
  ketentuan: 'DoIT pribadi disediakan untuk penggunaan pemilik akun. Akses akun dikelola oleh pemilik.',
}

export default async function PublicInfo({ params }: { params: Promise<{ info: string }> }) {
  await connection()
  const { info } = await params
  if (!Object.hasOwn(pages, info)) notFound()
  const slug = info as keyof typeof pages
  const page = pages[slug]
  const multi = process.env.MULTI_ACCOUNT === 'true'

  return (
    <main className="center auth-page">
      <article className="box public-info">
        <span className="brand">
          <img src="/logo.svg" width="36" height="36" alt="" />
          DoIT
        </span>
        <h1>{page.title}</h1>
        {multi ? page.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>) : <p>{privateInfo[slug]}</p>}
        <nav className="auth-info" aria-label="Informasi DoIT">
          <Link href="/">{multi ? 'Daftar atau masuk' : 'Masuk'}</Link>
          {Object.entries(pages).filter(([slug]) => slug !== info).map(([slug, entry]) => (
            <Link key={slug} href={`/${slug}`}>{entry.title}</Link>
          ))}
        </nav>
      </article>
    </main>
  )
}
