# DoIT

DoIT adalah aplikasi web untuk merencanakan hari dengan blok waktu, mencatat durasi kerja aktual, dan mengevaluasi selisih antara rencana dan hasil. Cocok untuk penggunaan pribadi dengan satu akun pemilik.

## Fitur

- **Agenda dan Timeline.** Tambahkan tugas sekali atau berulang, atur rentang jam, lalu pindahkan atau ubah durasi blok langsung di Timeline. Periksa pratinjau sebelum menerapkan perubahan yang memengaruhi jadwal lain.
- **Tujuan utama dan kapasitas harian.** Hubungkan tugas ke tujuan, tandai tugas penting, atur jam aktif, dan cari waktu kosong sesuai durasi.
- **Timer kerja.** Mulai, jeda, lanjutkan, atau selesaikan tugas. Koreksi jam aktual dan durasi melalui riwayat. Satu timer aktif berlaku untuk seluruh sesi akun.
- **Evaluasi waktu.** Lihat progres harian, mingguan, dan bulanan. Bandingkan ketepatan terhadap jadwal awal dan terakhir, catat alasan perubahan, dan gunakan saran durasi dari riwayat bila diperlukan.
- **Pengingat dan data pribadi.** Atur Web Push per perangkat, unduh jadwal sebagai JSON atau CSV, dan jalankan cadangan terenkripsi pada instalasi lokal Windows.

Tampilan responsif menyediakan tema terang dan gelap. Pilihan Agenda atau Timeline diingat di masing-masing peramban. Jadwal menggunakan zona waktu WIB.

## Teknologi

Next.js App Router, React, TypeScript, Framer Motion, Node.js, PostgreSQL, dan Drizzle ORM.

## Menjalankan secara lokal

Siapkan **Node.js 24**, **npm**, dan **PostgreSQL**. Di Windows, PostgreSQL bisa dijalankan lewat Laragon. Jika PowerShell memblokir `npm.ps1`, gunakan `npm.cmd` sebagai pengganti `npm`.

1. Buka terminal dari folder proyek yang sudah diklon atau diekstrak.
2. Buat database kosong bernama `dika_tasks` di PostgreSQL. Gunakan role yang memiliki izin membuat objek skema dan menjalankan migrasi pada database tersebut.
3. Salin `.env.example` menjadi `.env` di root proyek. Ganti kredensial contoh dengan kredensial PostgreSQL milikmu. Gunakan URL encoding jika kata sandi mengandung karakter khusus dalam URL.

   ```dotenv
   DATABASE_URL=postgresql://nama_role:kata_sandi@127.0.0.1:5432/dika_tasks
   PUSH_ENABLED=false
   ```

   Konfigurasi ini cukup untuk mencoba jadwal, timer, dan evaluasi. Pengingat, login Google untuk pemilik, dan email pemulihan bersifat opsional.

4. Pasang dependensi, jalankan migrasi, dan mulai aplikasi.

   ```
   npm ci
   npm run db:migrate
   npm run build
   npm run start
   ```

5. Biarkan terminal server berjalan dan buka aplikasi. [DoIT di localhost](http://127.0.0.1:3000)

### Membuat akun pemilik setelah clone

Setiap instalasi DoIT memiliki satu akun pemilik. Clone repo membawa kode aplikasi, sementara akun dan jadwal dibuat di database instalasimu. Aktivasi akun pertama dilakukan lewat terminal privat. Halaman web digunakan untuk masuk setelah aktivasi.

1. Buka terminal kedua dari folder proyek dan jalankan `npm run owner:setup`.
2. Masukkan email yang kamu kuasai, ketik `YA`, lalu buka tautan sekali pakai dari terminal dalam 15 menit.
3. Buat kata sandi minimal 15 karakter lalu masuk. Gunakan **Profil → Akun dan perangkat** untuk melihat atau mencabut sesi.

Ubah nama yang tampil lewat **Profil → Edit**. Untuk pemulihan akses lokal tanpa SMTP, jalankan `npm run owner:recover` dari terminal privat. Simpan tautan aktivasi dan pemulihan untuk pemilik akun.

### Alur penggunaan

1. Pilih tanggal di bagian atas **Jadwal hari ini**. Tambahkan tugas dengan nama dan rentang jam. Gunakan **Pengaturan lanjutan** untuk rutinitas, jenis tujuan, dan target kerja aktif.
2. Gunakan **Agenda** untuk daftar ringkas atau **Timeline** untuk melihat blok tugas dan waktu kosong. Di layar sentuh, tekan lama blok sebelum menggesernya.
3. Jalankan timer melalui **Fokus** atau catat waktu secara manual saat menyelesaikan tugas. Di **Evaluasi**, tinjau ketepatan, durasi, dan catatan kejadian.
4. Gunakan **Profil → Ekspor data** untuk mengunduh JSON lengkap atau CSV per sesi. Berkas unduhan memuat data pribadi tanpa enkripsi.

### Mencoba Jurnal 7 hari

Dari **Profil → Jurnal 7 hari**, pilih tanggal awal latihan, catat pengalaman harian, dan unduh rekap TXT. Ringkasan memakai data jadwal dan waktu aktual. Pengamatan pengingat dan kendala bisa ditulis secara manual. Fitur ini tersedia dalam mode lokal untuk latihan.

## Perintah pengembangan

| Perintah | Kegunaan |
| --- | --- |
| `npm run dev` | Jalankan Next.js dengan pembaruan otomatis saat mengedit kode. |
| `npm run worker` | Jalankan penjadwal secara terpisah selama pengembangan. |
| `npm test` | Jalankan uji otomatis untuk aturan produk. |
| `npm run build` | Buat build produksi dan periksa TypeScript. |
| `npm run local` | Jalankan build produksi dan penjadwal bersama. Build ulang setelah mengubah kode. |
| `npm run test:r6` | Uji Agenda, Timeline, dan formulir responsif di Chrome setelah build. |
| `npm run backup:status` | Periksa cadangan lokal terbaru pada Windows. |

Uji integrasi memakai data sintetis dan PostgreSQL sementara. Beberapa uji membutuhkan Chrome dan alat PostgreSQL di PATH. [Bukti dan perintah pengujian](TESTING.md)

## Status dan dokumentasi

DoIT saat ini bisa dicoba secara lokal. Akses dari iPhone melalui jaringan dan pengingat saat laptop mati memerlukan server HTTPS yang dapat dijangkau serta worker yang tetap berjalan. Pengiriman nyata ke iPhone fisik dan uji pemakaian tujuh hari resmi masih menunggu verifikasi.

- [Roadmap](TASKS.md)
- [Pengujian](TESTING.md)
