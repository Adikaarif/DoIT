# DoIT · Riset pembanding

**27 Desember 2026** · Bahan tinjauan untuk [PRD](PRD.md) · Analisis sumber publik

**Kedudukan riset · 28 Desember 2026** — Catatan ini menyimpan alasan di balik rancangan awal. Keputusan akhir mengikuti [PRD](PRD.md). Mode Detail menjadi bawaan setelah izin pengingat diberikan. Lihat [pengujian P1](TESTING.md) untuk bukti yang perlu dikumpulkan pada iPhone dan [operasi](DEPLOYMENT.md) untuk syarat lingkungan HTTPS.

## Bagaimana jadwal membantu menentukan tindakan berikutnya?

Dua hal perlu dibedakan. Apakah ada dua tugas yang berebut waktu yang sama? Lalu, apakah tugas yang relevan masih mudah ditemukan saat jam berganti?

Pencarian GitHub menggunakan istilah *time blocking daily planner*, *scheduled task interval* dan *timeline overlap*. Dua proyek berikut memiliki alur harian yang terdokumentasi, kode waktu yang bisa ditelusuri, pengujian terkait, lisensi eksplisit, dan laporan masalah pada Desember 2026. Laporan itu menunjukkan penggunaan terkini, tanpa menjamin kecepatan perbaikan. Versi di bawah mengikuti package.json pada commit yang diperiksa. Pemeriksaan dilakukan dengan membaca sumber dan tes, tanpa menjalankan kedua aplikasi.

## 1. Super Productivity · Konflik jadwal

[Repositori](https://github.com/super-productivity/super-productivity) · [20.4.0 · 6104ba7](https://github.com/super-productivity/super-productivity/blob/6104ba7bb7abc7e4e5a256ad0e139d5fed6ef0f8/package.json) · [MIT](https://github.com/super-productivity/super-productivity/blob/6104ba7bb7abc7e4e5a256ad0e139d5fed6ef0f8/LICENSE)

- [Alur pengguna](https://github.com/super-productivity/super-productivity/blob/6104ba7bb7abc7e4e5a256ad0e139d5fed6ef0f8/README.md) menghubungkan daftar tugas hari ini dengan tampilan jadwal. [Model tugas](https://github.com/super-productivity/super-productivity/blob/6104ba7bb7abc7e4e5a256ad0e139d5fed6ef0f8/src/app/features/tasks/task.model.ts) membedakan tanggal, waktu terjadwal, dan waktu selesai.
- [Perhitungan interval](https://github.com/super-productivity/super-productivity/blob/6104ba7bb7abc7e4e5a256ad0e139d5fed6ef0f8/src/app/features/tasks/util/get-scheduled-task-interval.ts) mempertahankan jam akhir yang direncanakan untuk tugas aktif yang sudah memasuki slotnya. [Pemeriksa konflik](https://github.com/super-productivity/super-productivity/blob/6104ba7bb7abc7e4e5a256ad0e139d5fed6ef0f8/src/app/features/tasks/util/get-time-conflict-task-ids.ts) mengabaikan tugas selesai, mengurutkan rentang, lalu memeriksa batas akhir terjauh. Dua rentang yang hanya bersentuhan tidak bentrok.
- [Tes konflik](https://github.com/super-productivity/super-productivity/blob/6104ba7bb7abc7e4e5a256ad0e139d5fed6ef0f8/src/app/features/tasks/util/get-time-conflict-task-ids.spec.ts) mencakup rentang bersebelahan, rentang di dalam rentang lain, serta bagian yang tersisa dari tugas berjalan.
- [Laporan #12933](https://github.com/super-productivity/super-productivity/issues/12933) masih terbuka saat ditinjau. Pelapor versi 20.2.0W menyebut tanggal yang dipilih bisa berbeda dari hasil masukan jam singkat. Ini belum membuktikan perilaku versi yang ditinjau.

**Usulan untuk DoIT** — Tampilkan tanggal saat menyimpan, gunakan jam akhir eksplisit dan beri tahu nama tugas yang berbenturan. Pelacakan detik kerja dan subtugas belum diperlukan untuk mengetahui sisa slot.

## 2. Day Planner · Keterbacaan jadwal

[Repositori](https://github.com/ivan-lednev/obsidian-day-planner) · [0.35.1 · 9c483b3](https://github.com/ivan-lednev/obsidian-day-planner/blob/9c483b364d2cd663a336baa427f287c36222c9b8/package.json) · [MIT](https://github.com/ivan-lednev/obsidian-day-planner/blob/9c483b364d2cd663a336baa427f287c36222c9b8/LICENSE)

- [Dokumentasi](https://github.com/ivan-lednev/obsidian-day-planner/blob/9c483b364d2cd663a336baa427f287c36222c9b8/README.md) menunjukkan tugas dari catatan harian pada linimasa dan ringkasan tiga jam ke depan. Ini pembanding antarmuka berupa plugin, tanpa kebutuhan menghubungkan aplikasi kita ke Obsidian.
- [Model waktu](https://github.com/ivan-lednev/obsidian-day-planner/blob/9c483b364d2cd663a336baa427f287c36222c9b8/src/time-block-types.ts) memakai waktu mulai dan durasi. [Tata letak harian](https://github.com/ivan-lednev/obsidian-day-planner/blob/9c483b364d2cd663a336baa427f287c36222c9b8/src/timeline-layout.ts) memakai [perhitungan irisan](https://github.com/ivan-lednev/obsidian-day-planner/blob/9c483b364d2cd663a336baa427f287c36222c9b8/src/overlap/overlap.ts) untuk membagi ruang horizontal bagi blok bersamaan.
- [Tes tata letak](https://github.com/ivan-lednev/obsidian-day-planner/blob/9c483b364d2cd663a336baa427f287c36222c9b8/tests/overlap.test.ts) membedakan tiga tugas yang semuanya bertumpuk dari tiga tugas yang beririsan berantai. Tes tersebut tidak menjamin semua blok selalu terlihat di layar.
- [Laporan #908](https://github.com/ivan-lednev/obsidian-day-planner/issues/908) masih terbuka saat ditinjau. Pelapor menyebut blok 12.00–15.00 bisa terpotong di tampilan ringkas pukul 14.08. Belum direproduksi secara mandiri.

**Usulan untuk DoIT** — Pilih tugas aktif dari seluruh jadwal hari itu sebelum memotong daftar untuk tampilan ringkas. Pertahankan satu kolom yang mudah dibaca di HP. Tunda tampilan seret-lepas dan pembagian kolom sampai ada kebutuhan nyata.

## 3. Web Push PHP · Pengiriman ke perangkat

[Repositori](https://github.com/web-push-libs/web-push-php) · [fcb702e · PHP ≥ 8.3](https://github.com/web-push-libs/web-push-php/blob/fcb702e486beabfca1d17bdc95d90531dcb78cfc/composer.json) · [MIT](https://github.com/web-push-libs/web-push-php/blob/fcb702e486beabfca1d17bdc95d90531dcb78cfc/LICENSE)

Pembanding teknis tambahan karena Adika membutuhkan pengingat saat halaman tertutup. Pencarian *web-push php* dipilih untuk menilai opsi server PHP. Pustaka ini menangani pengiriman pesan. Jadwal dan sinkronisasi tugas tetap tanggung jawab aplikasi.

- [Dokumentasi](https://github.com/web-push-libs/web-push-php/blob/fcb702e486beabfca1d17bdc95d90531dcb78cfc/README.md) menjelaskan masa simpan pesan (TTL). [Subscription](https://github.com/web-push-libs/web-push-php/blob/fcb702e486beabfca1d17bdc95d90531dcb78cfc/src/Subscription.php) mewakili tujuan peramban. [WebPush](https://github.com/web-push-libs/web-push-php/blob/fcb702e486beabfca1d17bdc95d90531dcb78cfc/src/WebPush.php) mengirim ke tujuan itu dan mengembalikan laporan per pengiriman.
- [MessageSentReport](https://github.com/web-push-libs/web-push-php/blob/fcb702e486beabfca1d17bdc95d90531dcb78cfc/src/MessageSentReport.php) dan [tesnya](https://github.com/web-push-libs/web-push-php/blob/fcb702e486beabfca1d17bdc95d90531dcb78cfc/tests/MessageSentReportTest.php) menggolongkan respons 404 dan 410 sebagai langganan kedaluwarsa. [Laporan #405](https://github.com/web-push-libs/web-push-php/issues/405) yang masih terbuka saat ditinjau mengangkat kejadian 404 pada pelanggan lama. Penyebab dan kemungkinan terjadinya pada proyek ini belum diketahui.

**Usulan untuk DoIT** — Batasi masa berlaku setiap pengingat. Jika satu alamat langganan kedaluwarsa, minta aktivasi ulang hanya pada perangkat itu. Uji secara langsung apakah pesan muncul di layar terkunci. Laporan kirim dari server saja belum membuktikannya.

## 4. Pengujian di iPhone

Dokumentasi platform yang ditinjau atas persetujuan Adika pada 27 Desember 2026.

| Sumber | Temuan | Implikasi |
| --- | --- | --- |
| [WebKit · Web Push di iOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) | Mulai iOS 16.4, aplikasi web di Layar Utama bisa meminta izin lewat interaksi pengguna. Pengaturan Fokus juga berlaku. | Tawarkan tombol aktifkan dan pesan uji. Periksa versi iOS, izin dan Fokus sebelum menyimpulkan ada gangguan. |
| [Apple · Memasang app web](https://support.apple.com/id-id/guide/iphone/iphea86e5236/ios) | Safari menyediakan Tambah ke Layar Utama dan opsi Buka sebagai App Web pada versi yang dicakup panduan. | Buka ikon baru, masuk lalu aktifkan pengingat dari sana. Teks menu dapat berbeda menurut versi. |
| [MDN · Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API) dan [registrasi service worker](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register) | Pesan dari server dapat diterima saat halaman tidak dimuat. Registrasi service worker memerlukan konteks aman. | Gunakan HTTPS pada alamat uji iPhone dan server yang tetap hidup saat laptop mati. |
| [RFC 8030 bagian 5.2](https://www.rfc-editor.org/rfc/rfc8030.html#section-5.2) | Layanan push dapat menyimpan pesan lebih singkat daripada TTL yang diminta dan berhenti mencoba setelah TTL berakhir. | Batasi umur pesan dan ukur waktu muncul di perangkat. Pengiriman persis pada detik tertentu tidak dijamin. |

Belum ada uji perangkat. Versi iOS, izin, kondisi jaringan dan ketepatan waktu aktual di iPhone pengguna masih perlu diperiksa saat implementasi. Sinkronisasi data dan izin notifikasi diuji terpisah. Menolak pengingat tidak boleh menghentikan sinkronisasi.

## Implikasi untuk pengujian

| Contoh | Hasil yang diusulkan |
| --- | --- |
| 09.00–10.00 lalu 10.00–10.30 | Keduanya bisa dijadwalkan. Pukul 10.00 hanya tugas kedua yang sedang terjadwal. |
| 09.00–12.00 lalu 10.00–10.15 | Tampilkan konflik dengan tugas pertama sebelum menyimpan. |
| Aplikasi dibuka pukul 14.08 untuk tugas 12.00–15.00 | Tugas tetap tampak dengan sisa 52 menit, termasuk setelah perangkat bangun dari tidur. |

Pola di atas adalah usulan desain. Belum ada bukti bahwa tampilan ini cukup untuk mengubah kebiasaan atau meningkatkan ketepatan waktu pengguna.
