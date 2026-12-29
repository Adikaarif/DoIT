# DoIT · Rencana dan bukti pengujian

**28 Desember 2026** · Acuan penerimaan produk dan rilis pribadi

[Panduan](README.md) · [Produk](PRD.md) · [Desain](DESIGN.md) · [Arsitektur](ARCHITECTURE.md) · [Pekerjaan](TASKS.md) · [Pengujian](TESTING.md) · [Operasi](DEPLOYMENT.md) · [Riset](RESEARCH.md)

## Status bukti

| Pemeriksaan | Hasil yang dapat dinyatakan |
| --- | --- |
| `npm.cmd test` · 28 Desember 2026 | **50 lulus, 0 gagal** terdiri dari 13 [uji jadwal](tests/planner.test.ts), 10 [uji waktu kerja](tests/work.test.ts), 8 [uji rencana harian](tests/day.test.ts), 9 [uji evaluasi](tests/report.test.ts), 5 [uji ekspor](tests/export.test.ts) dan 5 [uji jurnal](tests/journal.test.ts). |
| R1 · Drizzle, build dan M1 lokal | **Lulus.** Pemeriksaan migrasi dan build Next.js termasuk TypeScript berhasil. Latihan PostgreSQL 14.5 dan penerapan lokal dirinci di bawah. |
| Catatan prototipe 0.7 · 27 Desember | Build, pemeriksaan migrasi, Chrome dua sesi, beberapa alur jadwal, ukuran 360/390 px dan pendaftaran service worker pernah diperiksa. Lihat [README](README.md). Pemeriksaan tersebut belum diulang pada tahap dokumentasi. |
| AC1–50 penuh, akun cloud, pengiriman nyata ke iPhone, pemulihan produksi M2 dan G1 | **Belum diverifikasi menyeluruh.** Bukti R1–R8 terbatas pada lingkungan lokal. |

### Persiapan R9 · 28 Desember 2026, WIB

**Latihan lokal lulus. G1 resmi belum dimulai.** Build produksi, TypeScript dan pemeriksaan Drizzle lulus. `npm.cmd run test:r9` menjalankan [simulasi jurnal](scripts/check-r9.ts) dengan akun sintetis dan PostgreSQL sementara. Angka berikut hanya untuk menguji perilaku aplikasi.

| Pemeriksaan | Hasil |
| --- | --- |
| Periode dan kelengkapan | Tujuh tanggal melintasi pergantian tahun. Tanggal mendatang terkunci. Hari tanpa tujuan, ketiadaan durasi, durasi nol, waktu sementara dan pengecualian rutinitas diuji. Sesi contoh dikecualikan. |
| Pembobotan | Satu contoh menghasilkan 2/5 tugas selesai, 1/2 tujuan tercapai, ketepatan awal 1/4 dan terakhir 1/3. Data durasi saja menambah menit terukur tanpa menambah penyebut ketepatan. |
| Dua sesi Chrome | Pada 1280 dan 360 px, enam catatan awal dan pengisian hari ketujuh menghasilkan 7/7. Draf bertahan saat versi berubah dan penyimpanan luring gagal. Simpan ulang, koreksi, batalkan penghapusan dan hapus satu tanggal berhasil. Jadwal dan antrean pengingat identik sebelum dan sesudah. |
| Privasi | Rekap TXT bertanda latihan lokal dan tidak menyalin judul tugas. JSON pemilik memuat catatan hasil koreksi. CSV tidak memuat catatan. Simulasi origin HTTPS publik di loopback menyembunyikan jurnal dan menolak penulisan dengan 403 tanpa perubahan revisi. |

Jumlah pengujian otomatis berbeda dari penerimaan AC1–50. Simulasi tujuh tanggal tidak membuktikan tujuh hari pemakaian, manfaat pengingat atau penerimaan pesan di iPhone. [Catatan G1](TASKS.md#catatan-g1) tetap kosong sampai uji resmi dijalankan.

### Bukti R8 · 28 Desember 2026, WIB

Build produksi Next.js, TypeScript dan pemeriksaan Drizzle lulus tanpa migrasi baru. Seluruh perintah `test:r1` sampai `test:r7` termasuk `test:r2:browser` dan `test:r3:browser` lulus saat regresi lokal. [Latihan R8](scripts/check-r8.ts) memakai `npm.cmd run test:r8 -- --rollback`, dua sesi Chrome, pemilik sintetis serta dua klaster sementara. Dalam satu pengulangan, pg_ctl gagal memulai klaster kedua. Pengulangan bersih berikutnya lulus.

| Kasus | Hasil lokal |
| --- | --- |
| U4, S2–S3 · Unduhan | JSON v1 pada 1280 px dan CSV pada 360 px dapat diunduh. Identitas DoIT, isi, nama berkas, larangan cache, penolakan origin asing, rentang terbalik, tanggal tidak valid dan batas 366 hari diperiksa. Kedua format menolak sesi yang dicabut. Tidak ada data akun atau push dalam contoh ekspor. |
| S3 · Isi CSV | Uji kutip, pemisah, karakter kontrol dan awalan formula biasa atau lebar penuh lulus pada hasil serialisasi. Pengecualian pola, menit sementara, nol dan jam aktual kosong terpisah. Belum diuji simpan ulang melalui aplikasi spreadsheet. |
| M1 · Sumber 0.7 | Pemulihan arsip pra-R1, kegagalan migrasi terkontrol, pembatalan dan dua penerapan lulus. Enam item dan dua centang tetap utuh tanpa mengisi waktu aktual. |
| M2 · Penyimpanan lokal | Pekerjaan otomatis terverifikasi saat penjadwal dimulai. Simulasi tanggal WIB menjaga hari ke-29 dan menghapus arsip berusia 30 hari. Eksekusi ganda, kegagalan sebelum pembuatan, berkas lain, kunci salah dan perubahan satu byte diuji. Retensi diuji dengan waktu simulasi. |
| M2 · Laragon | Arsip 18.13 WIB, pg_dump 14.5, 27.723 byte. Saat berumur 7 menit, pemulihan ke klaster sementara memakan 5,333 detik sampai perbandingan. Enam item dan lima migrasi. Tidak ada selisih pada planner lengkap, pemilik, jumlah item dan migrasi. Tidak ada perubahan pada sumber. |
| M2 · Data sintetis | 5,618 detik sampai perbandingan. Planner, pemilik, perangkat dan migrasi identik. Sesi diputus di salinan, login baru, ekspor dan perubahan lulus. Tidak ada pengiriman nyata. |
| Kembali ke R7 | R8 → R7 → R8 memakai database hasil pemulihan sintetis. Web R7 dapat membaca dan mengubah data, satu siklus worker R7 berstatus dijeda. Timer tunggal, tujuan, riwayat dan perubahan bertahan saat dibuka kembali di R8. |

**Masih terbuka** — Pemisahan fisik dan pemulihan di mesin lain, peringatan saat laptop mati, jaringan luar, Google dan SMTP nyata, iPhone fisik termasuk P1 serta penerimaan lengkap AC1–50 dan keputusan pengguna pada lingkungan rilis. R9 belum dimulai.

### Bukti R7 · 28 Desember 2026

Build produksi dan TypeScript lulus. `npm.cmd run test:r7` menjalankan [uji laporan](scripts/check-r7.ts) di dua sesi Chrome dengan PostgreSQL sementara. Semua tugas dan akun dalam pengujian bersifat sintetis. Pemeriksaan mencakup layar 1280, 390 dan 360 px.

| Pemeriksaan | Hasil lokal |
| --- | --- |
| E1 | Sampai Rabu 18.00 diperoleh 15 dan 10 selesai pada rentang setara, 30 untuk minggu penuh sebelumnya. Uji bulan pendek, Februari kabisat, pembagi nol, riwayat jam, tanggal penambahan dan penghapusan, pembatalan centang serta perbedaan waktu laporan dan aktual. |
| E2 | Dua hari 1/1 dan 1/3 menghasilkan 2/4. Uji dua tujuan tercapai dari tiga dan konsistensi 3/7. Hari tanpa penilaian tidak menghasilkan angka 0%. Periksa pemilih periode, grafik dan rincian harian. |
| E3 | Lima kejadian pada satu tugas, termasuk empat perubahan pada menit yang sama. Dua dari tiga alasan terisi menghasilkan 66,7%. Edit alasan dari riwayat dan segera sesudah penjadwalan ulang. Catatan saja tetap Belum diisi. Sesi kedua menerima statistik baru tanpa perubahan antrean. |
| E4 | Cocokkan rutinitas atau nama dan jenis tujuan, termasuk isian manual. Abaikan duplikat, contoh, tugas terhapus, belum selesai dan tanpa durasi. Lima sesi laporan dengan median 75 menit memberi angka sama di evaluasi dan formulir. |
| E5 | Dua sesi belum menghasilkan estimasi. Pada 3, 4 dan 5 sesi diperoleh 70, 75 dan 80 menit dari 60, 70, 80, 90, 300. Uji median pecahan, pilihan Abaikan, Gunakan, konflik dengan rapat Tetap serta pembatalan. Revisi, jadwal dan pengingat tetap sama saat draf dibatalkan. |
| W4–W7 dan regresi | Uji dua batas, target berulang, selesai lebih awal, waktu tambahan dan data kosong lulus. Uji Chrome R4–R6 serta simulasi worker R3 lulus. |

Perbandingan historis sebelum R7 dibatasi informasi waktu yang tersedia. Hasil uji Chrome tidak membuktikan dukungan Safari dan VoiceOver pada iPhone fisik.

### Bukti R6 · 28 Desember 2026

Build produksi Next.js termasuk TypeScript lulus. Setelah build, `npm.cmd run test:r6` menjalankan [uji interaksi](scripts/check-r6.ts) di dua sesi Chrome terisolasi dengan akun sintetis dan PostgreSQL sementara.

| Pemeriksaan | Hasil lokal |
| --- | --- |
| U1 | Timeline pada 1280 px dan Agenda pada 390 px. Pilihan dibalik, dimuat ulang dan bertahan secara independen. Berganti tampilan saat timer berjalan tidak mengubah revisi maupun data. |
| U2 | Seret 09.00–10.00 ke 10.00–11.00. Batal menjaga revisi dan data. Setelah konfirmasi, tarik akhir menjadi 11.15 dan edit presisi ke 11.17. Riwayat mencatat tiga perubahan dengan rencana awal utuh. Periksa peringatan bintang saat bentrok dan batalkan. Uji usapan serta tekan lama untuk pindah dan ubah durasi memakai peristiwa sentuh Chrome. |
| U3 | Tambah dari celah hari berikutnya, pilih 15 menit dan ciutkan panel. Pada ponsel, pilih Tetap dan Berbasis durasi lalu tutup lanjutan. Simpan tetap terjangkau pada area tampilan 360 × 420 px. |
| U4 | Tema per peramban, Escape dan pengembalian fokus, emulasi pengurangan gerak, lebar 360 dan 390 px, lanskap 844 × 390 serta ruang 640 × 430. Judul spasi ditolak. Saat koneksi diputus, draf tetap tersedia dan percobaan ulang menyimpan satu tugas. |
| AC5–6 dan AC10 | Waktu respons baca disimulasikan pada satu tab. Saat tengah malam, tanggal draf lama tetap utuh dan ditandai sudah lewat. Halaman menampilkan hari baru, menghitung sisa 37 menit pada 10.40, mengganti fokus pada 11.30 dan memuat judul 120 karakter di lebar 360 px. Data dan revisi tetap sama. |
| Regresi | `test:r4` mencakup perubahan lintas sesi dan draf usang, pencabutan akses, timer dan koreksi. `test:r5` mencakup pengaturan lanjutan, pencarian slot dan konflik. `test:r3:browser` memeriksa bahwa tautan pengingat membuka dialog tugas yang benar. |

Pemeriksaan U4 di Chrome belum membuktikan hasil di Safari iPhone, VoiceOver atau papan ketik fisik dan virtual iPhone. Area 640 × 430 mensimulasikan ruang tata letak 1280 × 860 pada pembesaran 200%. Audit penuh kontras, sasaran sentuh dan pembesaran tetap perlu dilakukan. Identitas DoIT pada ekspor diperiksa di R8.

### Bukti R5 · 28 Desember 2026

`npm.cmd run build` dan pemeriksaan TypeScript lulus. Setelah build, `npm.cmd run test:r5` menjalankan [pengujian dua sesi Chrome](scripts/check-r5.ts) pada lebar 1280 dan 390 px dengan data sintetis di PostgreSQL sementara.

| Pemeriksaan | Hasil lokal |
| --- | --- |
| H1 | Satu tujuan per tanggal, kaitan pendukung unik, progres 3/5 dan 8/10 menjadi 4/5 dan 9/10 lalu kembali. Sesi lain memperlihatkan perubahan status ketika pendukung terakhir selesai. |
| H2 | Bintang mandiri, satu pengecualian pada rutinitas, perlindungan tugas Tetap, dua peringatan berantai saat digeser dan satu saat durasi dipersingkat. Batal menjaga jadwal. |
| H3 | Pola mingguan dan jam khusus tersimpan. Tugas lintas batas dibagi dalam dan luar jam aktif. Jatah istirahat berasal dari celah dan durasi manual tanpa jam dipisahkan. |
| H4 | Saran membutuhkan satu rentang yang cukup. Uji formulir 45 menit di layar sempit dan perluasan pencarian ke pukul 22.00 di laptop. Batal tidak menyimpan tugas. |
| AC26–47 | Uji jadwal mencakup bentrok, batas hari, waktu Tetap dan rutinitas. Uji R5 memeriksa perubahan antrean setelah konfirmasi dan penolakan revisi lama (409). Simulasi AC32 menolak penulisan pengingat (503). Data planner, revisi dan antrean tetap utuh. Percobaan ulang berhasil. |
| Regresi | `test:r4` lulus untuk sesi akun, timer tunggal, pergantian tugas, koreksi dan pembatalan. `test:r3:browser` lulus dengan simulasi push saat halaman tertutup. |

Lebar 390 px diperiksa di Chrome komputer. Pengujian lintas perangkat dengan Safari iPhone dan pengiriman nyata masih tertunda.

### Bukti R4 · 28 Desember 2026

| Uji | Hasil lokal |
| --- | --- |
| Migrasi dan build | Cadangan terenkripsi pra-R4 dipulihkan ke PostgreSQL sementara. Dua penerapan mempertahankan planner, pemilik dan sesi. Drizzle check, migrasi Laragon, pemeriksaan isi planner, TypeScript dan build Next.js lulus. |
| W1–W3 dan AC20–24 | Jam simulasi, penundaan 5/10/15 menit, mulai aktual, jeda, tiga pilihan lanjut, perlindungan tugas Tetap, perpindahan, waktu sementara, perpanjangan dan dua kali pindah jadwal. Sesi 09.00–10.00 yang dikonfirmasi selesai 10.15 ketika dilaporkan 11.30 menghasilkan 75 menit aktif. Koreksi cepat dan detail dapat dibatalkan berurutan. |
| W4–W7 dan AC48–50 | Dua penyebut independen, waktu laporan terpisah, riwayat kemarin, hari kosong, target awal dan terakhir, konfirmasi selesai lebih awal, ambang durasi, kelebihan kerja dan tiga jalur selesai tanpa timer. Data durasi belum diketahui tetap kosong. |
| [Dua sesi Chrome](scripts/check-r4.ts) dan AC25 | Lebar 1280 dan 390 px. Dua permintaan mulai dari revisi sama menghasilkan 200 dan 409. Pengulangan permintaan pemenang tidak menaikkan revisi lagi. Upaya menulis dua timer langsung ke database sementara ditolak. Perpindahan, jeda, lanjut, selesai, koreksi di sesi pertama, pembatalan di sesi kedua dan tampilan evaluasi lulus. |

Jalankan `npm.cmd test` dan, sesudah build, `npm.cmd run test:r4`. Pengujian memakai dua sesi browser lokal dengan data sintetis. Pengamatan iPhone fisik, pengiriman push nyata, akses dari luar laptop dan uji tujuh hari tetap terbuka.

### Bukti R3 · 28 Desember 2026

| Uji | Hasil lokal |
| --- | --- |
| Migrasi dan regresi | Cadangan pra-R3 dipulihkan pada klaster terpisah. Dua penerapan menjaga data planner, pemilik, sesi dan langganan. Migrasi Laragon lulus dengan sidik planner identik. Drizzle check, 13 uji aturan, R1, R2 dan Chrome dua sesi lulus. |
| [Simulasi penjadwal](scripts/check-r3.ts) · AC16–19, AC47 | Jam WIB buatan, dua worker bersamaan, dua mode, sesi tidak berlaku dan aktivasi terlambat. Satu kiriman per pemicu dan perangkat yang memenuhi syarat. Judul dan mode terbaru, slot 5 dan 6 menit, perpanjangan, selesai, berhenti, hapus, pindah, buka ulang, pergantian hari, TTL, 410, 429, 503 dan hasil tak pasti lulus. |
| [Chrome HTTPS](scripts/check-r3-browser.ts) · bagian lokal AC15–19 | Server dan worker terpisah pada loopback. Konfigurasi tidak lengkap ditolak. Lebar 390 px, status izin ditolak, pratinjau Detail, Privat sesudah muat ulang, API langganan sintetis, perubahan antrean dan tautan detail lulus. Sesudah halaman dan proses web dihentikan, handler push di service worker terpasang menghasilkan isi yang diharapkan pada simulasi. Worker Node.js terus memperbarui waktu pemeriksaan. |

Ulangi dengan `npm.cmd run test:r3` dan `npm.cmd run test:r3:browser` sesudah build. Pengujian memakai PostgreSQL sementara dan sertifikat lokal. Pengiriman dan penayangan sistem disimulasikan. **P1 masih terbuka** untuk izin dan pengiriman nyata pada iPhone, jaringan luar, Fokus, layar terkunci dan laptop mati. Templat staging diperiksa secara lokal saja.

### Bukti R2 · 28 Desember 2026

| Uji | Bukti lokal |
| --- | --- |
| Migrasi dan regresi | Drizzle check, TypeScript, build, 13 uji aturan dan M1 lulus. Salinan pra-R2 dipulihkan pada PostgreSQL terpisah. Dua penerapan mempertahankan data planner. Dua sesi lama di Laragon tidak ditautkan ke pemilik. Setelah migrasi, API akun dan jadwal mengembalikan 401 tanpa sesi, tidak membuka data atau membuat sesi otomatis. |
| S1 · [uji integrasi](scripts/check-r2.ts) | Penyiapan privat, penolakan pendaftaran publik, sesi lama, email asing dan Origin salah. Login email, penautan dan login Google dengan token uji bertanda tangan mengembalikan jadwal yang sama. Subjek asing, nonce berbeda dan callback yang sudah dipakai ditolak. |
| S2 · [uji integrasi](scripts/check-r2.ts) | Pencabutan sesi menghapus langganan dan membiarkan sesi lain aktif. Alamat asing tidak mendapat pesan uji. Token kedaluwarsa dan penggunaan ulang ditolak. Dari dua reset bersamaan hanya satu berhasil. Sesi lama dicabut. Uji pembatasan login mengembalikan 429. |
| AC12–14 · [Chrome dua sesi](scripts/check-r2-browser.ts) | Lebar 1280 dan 390 px. Aktivasi kata sandi, masuk, tambah, edit, centang dari sesi kedua, penghapusan dan sinkronisasi otomatis dalam batas 10 detik. Draf luring tetap tersedia saat meninjau revisi baru. Cabut sesi, keluar dan jalur pemulihan tanpa SMTP lulus. |

Jalankan `npm.cmd run test:r2` dan, setelah build, `npm.cmd run test:r2:browser` pada komputer dengan Chrome dan alat PostgreSQL lokal di PATH. Keduanya memakai database sementara. S1 memakai penyedia OIDC simulasi dengan tanda tangan dan kunci publik uji. S2 menggunakan transport email lokal tanpa pengiriman keluar. Pengujian penyedia Google dan SMTP nyata, iPhone fisik, ekspor R8 dan pengiriman push tetap terpisah.

### Bukti R1 · 28 Desember 2026

- **Sumber 0.7** — Sebelum migrasi, pulihkan arsip lokal ke klaster terpisah tanpa worker dan cocokkan sidik data jadwal dengan sumber. Hasil cocok. Sesudah migrasi Laragon, dokumen lengkap, ID, versi dan kunci permintaan terakhir tetap sama. Enam item tersimpan dan dua waktu centang menghasilkan nol jam aktual dan nol durasi yang diketahui.
- **M1** — [Skrip uji](scripts/check-r1.ts) menguji salinan 0.7 dan data sintetis. Kegagalan SQL sengaja disisipkan setelah pembuatan view dalam salinan migrasi sementara. Transaksi membatalkan view dan entri migrasi baru. Dua kali penerapan yang benar menghasilkan satu entri R1 dan data yang sama. Pemeriksaan dengan pembacaan format lama tetap berhasil.
- **Regresi data AC1–11 dan AC20–50** — Pola sintetis mencakup perpanjangan, dua laporan termasuk menit 0, penghentian dan pengecualian penghapusan. Jumlah tugas pada empat tanggal berturut-turut tetap 1, 1, 0, 1. Sesi berikutnya tetap muncul. Nilai aktual sintetis yang diisi setelah migrasi dapat dibaca terpisah dari jam centang.
- **Dua sesi Chrome pada build lokal** — Lebar 1280 dan 390 px, tampilan Evaluasi dan detail, penanda waktu kosong, tanpa luapan horizontal. Pada database uji terpisah, perubahan muncul pada sesi kedua dan bertahan sesudah muat ulang. Pengiriman ulang tidak menambah perubahan. Revisi usang menghasilkan 409. Kegagalan tulis saat pergeseran beberapa tugas menghasilkan 503 tanpa perubahan parsial. Setelah dicoba ulang, slot awal dan satu entri riwayat bertahan. Penghapusan satu sesi tidak menghilangkan sesi berikutnya.
- **Batas** — Bukti ini mencakup regresi penyimpanan dan tampilan terkait data. Pengujian lengkap antarmuka, dua indikator waktu, timer lintas perangkat, notifikasi sistem dan pemulihan di cloud mengikuti tahap masing-masing.

## Lingkungan dan cara mencatat

1. Gunakan database uji terpisah dan data sintetis. Siapkan dua sesi pemilik, satu identitas tanpa akses, jam uji WIB dan kontrol kegagalan simpan. Nonaktifkan pengiriman nyata kecuali saat menguji ke perangkat uji terdaftar.
2. Untuk setiap perubahan, jalankan `npm.cmd test` dan `npm.cmd run build`. Untuk skema, tinjau SQL, gunakan `npx.cmd --no-install drizzle-kit check --output json` dan jalankan migrasi di salinan uji sesuai [panduan operasi](DEPLOYMENT.md).
3. Jalankan pengujian integrasi memakai PostgreSQL. Lakukan uji dua peramban dan simulasi layar kecil sebelum pengujian di perangkat fisik. Jam simulasi hanya untuk lingkungan uji.
4. Catat versi kode dan migrasi, tanggal dan zona, perangkat, ID kasus, kondisi awal, harapan, hasil aktual, bukti yang disamarkan serta status Lulus, Gagal, Terblokir atau Belum diuji. Gunakan satu baris per variasi.

## Regresi wajib

Gunakan langkah dan hasil rinci [PRD bagian 5](PRD.md) untuk setiap AC. Ulangi sesudah migrasi dan sebelum rilis.

| ID | Area | Bukti minimum |
| --- | --- | --- |
| AC1–11 | Tambah, edit, fokus, centang dan pergantian hari | Slot bersentuhan lolos, irisan 1 menit ditolak, draf selamat, gagal simpan tidak menggandakan data |
| AC12–14 | Sinkronisasi dan akses | Perubahan muncul ≤10 detik saat kedua layar aktif dan daring normal. Versi usang ditolak. Cabut satu sesi. |
| AC15–19 | Push | Catatan waktu target, server dan layar iPhone untuk izin aktif, izin ditolak, perubahan dan kedaluwarsa |
| AC20–25 | Waktu habis | Lanjut, jadwal ulang dan berhenti mempertahankan rencana awal serta riwayat |
| AC26–38 | Bentrok dan waktu Tetap | Pratinjau tidak menulis. Perubahan yang disetujui tersimpan seluruhnya atau dibatalkan seluruhnya. |
| AC39–47 | Tanggal dan pengulangan | Pengecualian satu tanggal, perubahan mendatang dan penghentian pola menjaga sesi lama |
| AC48–50 | Evaluasi dasar | ID unik per kategori, hari kosong, rencana dan hasil. Untuk produk baru gunakan aktual sesuai 3.11. |

## Skenario keputusan wawancara

### Timer dan target

| ID · keputusan | Percobaan dan hasil yang harus terlihat |
| --- | --- |
| W1 · 2.1 | Pukul 09.00 tanpa respons, status Menunggu dimulai dan aktif 0 menit. Uji Mulai sekarang, Ingatkan lagi 5/10/15, Saya sudah mulai 09.05 saat 09.10, Jadwalkan ulang dan Lewati secara terpisah. Penundaan tidak menggeser slot. |
| W2 · 2.2–2.3 | Jeda 10 menit. Coba pertahankan jadwal (bawaan), tambah 10 menit dan atur sendiri. Mulai tugas lain, uji empat pilihan perpindahan. Minta mulai dua tugas bersamaan dari dua perangkat. Setelah sinkronisasi hanya satu timer dapat berjalan. |
| W3 · 2.4–2.5 | Kerja 09.00–10.00, kembali 11.30. Harapkan 60 menit aktif dan 90 sementara. Konfirmasi selesai 10.15 menjadi 75 menit. Ulangi dengan opsi masih bekerja. Koreksi cepat −15 menit dan batalkan. Uji perubahan jeda detail, pratinjau dan pembatalan dari perangkat kedua. |
| W4 · 3.1–3.3 | Empat tugas tepat waktu. Tugas kelima semula berakhir 10.00 diperpanjang hingga 10.30. Pukul 10.10, awal 4/5, terakhir 4/4. Selesai 10.20 menjadi 4/5 dan 5/5. Koreksi ke 10.00 menjadi 5/5 untuk keduanya. Tugas mendatang tidak masuk. |
| W5 · 3.4–3.6 | Slot 60 menit memberi target 60. Atur 45. Perpanjang 15, uji pertahankan 45, tambah menjadi 60 dan kustom 50. Setelah memilih 50, perpanjangan berikut menawarkan 50, target awal tetap 45. |
| W6 · 3.7–3.9 | Periksa bawaan hasil. Pada tugas durasi 60 menit, batalkan lalu konfirmasi selesai di menit 45. Progres bertambah sekali dan pencapaian 75%. Ulangi sampai 60 menit, pemberitahuan muncul dan timer berjalan terus. Catat 65 menit tanpa memotong kelebihan. |
| W7 · 3.10–3.11 | Selesaikan tanpa timer dengan 07.10–07.55, hanya 45 menit, lalu tanpa durasi dalam kasus terpisah. Semua menambah progres. Kasus kedua dan ketiga tidak dinilai ketepatannya sampai jam aktual dilengkapi. Durasi kosong dikecualikan dari estimasi. |

### Tujuan dan kapasitas

| ID · keputusan | Percobaan dan hasil yang harus terlihat |
| --- | --- |
| H1 · 4.1–4.2, 4.5 | Satu tujuan memiliki 2 pendukung dari 4 tugas. Selesaikan keduanya sehingga tujuan 2/2 Tercapai dan harian 2/4. Cegah tujuan kedua pada tanggal sama. Batal centang mengubah hasil. Tanpa pendukung, tujuan belum tercapai. |
| H2 · 4.3–4.4 | Bintangi tugas Fleksibel di luar tujuan. Geser melalui bentrok dan uji pengurangan durasi. Tiap pratinjau memperingatkan perubahan tugas penting. Batal menjaga seluruh data. Bintang pada tugas Tetap tidak menghapus perlindungannya. |
| H3 · 5.1–5.3 | Pola Senin 07.00–22.00. Tugas 21.30–23.30 mengurangi kapasitas 30 menit dengan 90 menit di luar. Ubah jam aktif hanya Senin ini. Periksa Senin berikutnya. Celah 30+45+45 memberi 120 menit kosong. Jeda di dalam tugas tidak dikurangkan lagi. |
| H4 · 5.4–5.5 | Minta 60 menit saat celah dalam jam aktif paling lama 45 menit. Cari di luar jam aktif secara eksplisit. Pilih saran lalu batalkan. Tidak ada perubahan ke jadwal. Isian manual di luar jam aktif tetap valid. |

### Evaluasi dan rekomendasi

| ID · keputusan | Percobaan dan hasil yang harus terlihat |
| --- | --- |
| E1 · 6.1–6.2 | Uji hari, minggu dan bulan. Sampai Rabu 18.00, bandingkan 15 tugas dengan 10 pada rentang setara (+5 atau +50%). Minggu lalu penuh 30 memberi 15/30 sebagai pendukung. Pisahkan kejadian setelah titik potong. Periksa bulan pendek dan pembagi nol. |
| E2 · 6.3–6.4 | Hari A 1/1 dan B 1/3 menghasilkan 2/4 (50%) untuk periode. Grafik memuat kedua nilai harian. Dua tujuan tercapai dari tiga selama tujuh hari memberi pencapaian 2/3 dan konsistensi 3/7. Tanpa tujuan, tampilkan keterangan tanpa angka kegagalan. |
| E3 · 6.5–6.7 | Lima perubahan termasuk dua untuk tugas yang sama. Tiga alasan diisi, dua di antaranya sama. Tampilkan 2/3 (66,7%) dan dua kosong. Lengkapi dari riwayat. Catatan bebas tidak membuat kategori baru atau menambah kejadian. |
| E4 · 6.8–6.10 | Cocokkan rutinitas yang sama dan tugas manual sesuai nama serta jenis tujuan. Variasikan spasi dan kapitalisasi. Hilangkan duplikat, contoh dan durasi kosong. Saran di evaluasi dan formulir setara. Abaikan tanpa perubahan. Gunakan hanya mengisi draf. |
| E5 · 6.11–6.12 | Tambah durasi 60, 70, 80, 90, 300 menit satu demi satu. Setelah 2 belum ada estimasi, 3 memberi 70, 4 memberi 75, 5 memberi 80 dengan tombol Gunakan. Pertahankan pencilan. Uji bentrok saran dengan tugas Tetap. |

### Antarmuka

| ID · keputusan | Percobaan dan hasil yang harus terlihat |
| --- | --- |
| U1 · 7.1–7.2 | Buka perangkat baru. Timeline di laptop, Agenda di iPhone. Balik preferensi, tutup dan buka. Pilihan bertahan masing-masing. Tujuan, progres, tugas berjalan, jadwal, batas dan berikutnya terbaca tanpa membuka detail. |
| U2 · 7.3–7.4 | Seret atau tekan lama 09.00–10.00 menjadi 10.00–11.00. Batal memulihkan blok. Simpan, ubah akhir ke 11.15 lalu 11.17 via formulir. Setiap perubahan langsung meminta konfirmasi. Gulir biasa tidak menggeser tugas. |
| U3 · 7.5–7.6 | Simpan dengan nama dan rentang di tanggal besok. Ulangi dengan opsi lanjutan. Ciutkan panel kanan atau bawah. Isian tetap ada dan tombol dapat dicapai saat papan ketik muncul. Periksa pratinjau bentrok. |
| U4 · F1–F2 | Periksa DoIT di halaman masuk, judul, ikon pemasangan, push dan ekspor. Periksa kedua tema, kontras, 360/390 px, 200%, fokus papan ketik, VoiceOver, gerakan dikurangi, judul panjang, hari kosong dan data gagal dimuat. |

## Akses, migrasi dan operasi

| ID · keputusan | Percobaan dan hasil yang harus terlihat |
| --- | --- |
| S1 · F3 | Login melalui kedua metode. ID pemilik dan tugas identik. Uji identitas asing, akses tanpa sesi, pendaftaran publik dan sesi lokal pada cloud. Semua ditolak. |
| S2 · F3, F5 | Coba pemulihan kedaluwarsa, pemakaian ulang tautan dan reset sah. Periksa pembatasan laju, respons netral dan pencabutan sesi. Cabut perangkat kedua dari daftar. Pastikan API, ekspor dan pengingatnya berhenti. |
| S3 · F4–F5 | Uji HTTPS dari jaringan lain, database tidak terbuka publik, log bebas judul dan token, ekspor privat JSON/CSV dapat dibaca dan aman dibuka dengan teks mirip rumus. Tidak ada rahasia atau materi push dalam hasil. |
| M1 · F4–F5 | Migrasikan salinan 0.7 dua kali. Cocokkan jumlah, ID, centang, slot awal, pola, pengecualian dan riwayat. Waktu aktual lama tetap kosong. Simulasikan kegagalan migrasi dan pergantian kembali versi. |
| M2 · F5 | Verifikasi pekerjaan harian, enkripsi, pemisahan penyimpanan dan retensi 30 hari. Pulihkan ke database terisolasi. Bandingkan data, uji masuk dan perubahan. Tidak ada push nyata dari salinan. Catat lama pemulihan dan selisih data. |

## P1 · Pengingat nyata di iPhone · F4–F5

Gunakan lingkungan HTTPS yang penjadwalnya independen dari laptop. Ikuti [pemasangan](README.md). Dengan izin aktif, Fokus tidak membatasi dan jaringan stabil, buat tugas uji 10 menit setidaknya tujuh menit ke depan. Tutup halaman, kunci layar dan matikan laptop. Ulangi tiga kali. Gunakan data contoh buatan sendiri karena data demo bawaan tidak memicu pengiriman.

| Pengamatan contoh | Target WIB | Server mencoba | Diterima layanan | Terlihat di layar | Isi dan jumlah |
| --- | --- | --- | --- | --- | --- |
| Mulai 5 menit lagi | 08.55 | - | - | - | - |
| Mulai | 09.00 | — | — | — | — |
| Sisa 5 menit | 09.05 | — | — | — | — |

**Ambang awal usulan** — Setiap pemicu tampil satu kali dalam menit sasaran pada ketiga percobaan terkendali. Jika meleset, telusuri izin, jaringan, Fokus, status worker dan waktu server. Respons sukses layanan saja belum membuktikan pesan terlihat.

- Periksa judul serta jam tugas. Pastikan perangkat lama yang memakai Privat tidak menerima judul sebelum aktivasi ulang. Uji dua akun pada jam yang sama. Periksa layar terkunci sesuai pengaturan pratinjau sistem.
- Ulangi untuk slot 5 dan 6 menit, tugas selesai sebelum pengingat kedua, judul berubah, jadwal digeser, perangkat luring melewati batas dan langganan dicabut. Tidak ada pengiriman ulang pemicu lampau.
- Jalankan dua worker di lingkungan uji, simulasikan gagal sementara dan hasil yang tidak diketahui. Periksa duplikasi. Bedakan pesan yang telanjur diserahkan ke layanan dari pengiriman baru.

## Keputusan rilis

Tahan rilis pribadi bila ada kehilangan data, akses tidak sah, dua timer aktif, perubahan parsial, pengingat inti gagal atau cadangan belum terbukti dapat dipulihkan. Setelah seluruh pemeriksaan wajib lulus dan rilis disetujui, lakukan uji tujuh hari sesuai G1. Ringkas hasil per hari, keterbatasan data dan tindakan perbaikan di [TASKS](TASKS.md).
