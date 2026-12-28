# DoIT · Rencana pengembangan

**28 Desember 2026** · Persiapan R9 lokal · Uji iPhone dan penyedia nyata tertunda · Rilis pribadi belum siap

[Panduan](README.md) · [Produk](PRD.md) · [Desain](DESIGN.md) · [Arsitektur](ARCHITECTURE.md) · [Pekerjaan](TASKS.md) · [Pengujian](TESTING.md) · [Operasi](DEPLOYMENT.md) · [Riset](RESEARCH.md)

## Urutan implementasi

Keputusan di [PRD](PRD.md) menjadi acuan. Urutan berikut adalah rekomendasi teknis tanpa tenggat atau komitmen biaya. Tanda centang menunjukkan pekerjaan dengan bukti. Fitur dalam spesifikasi tetap harus diimplementasikan dan diuji.

- [x] Dokumentasikan arah produk, 44 keputusan sesi 2–7 dan F1–F5.
- [x] Catat batas prototipe dan jalankan ulang sembilan uji aturan lokal.
- [x] R1 · Migrasi aditif diterapkan di Laragon setelah latihan pemulihan, simulasi kegagalan dan migrasi ulang. [Bukti M1 dan regresi data](TESTING.md).
- [x] R2 · Implementasi lokal akun privat, email dan kata sandi, integrasi Google, pemulihan serta sesi. [Bukti S1–S2 dan AC12–14](TESTING.md).
- [ ] R2 · Aktivasi oleh pemilik dan verifikasi login Google serta pengiriman email memakai kredensial nyata.
- [x] R3 lokal · Penjadwal mandiri, perubahan jadwal atomik, izin, mode Detail dan Privat, pratinjau, pemeriksaan layanan dan [uji simulasi](TESTING.md).
- [ ] R3 P1 · Setelah ada persetujuan untuk unggahan dan biaya, siapkan HTTPS di luar laptop dan uji pengingat tiga kali di iPhone fisik saat laptop mati. Belum ada layanan yang dibuat.
- [x] R4 lokal · Timer tunggal, jeda, perpindahan, konfirmasi waktu sementara, koreksi dan pembatalan, jenis tujuan, target aktif, penyelesaian manual dan evaluasi dua batas. [Bukti W1–W7 dan pengujian dua sesi](TESTING.md).
- [x] R5 lokal · Tujuan dan progres pendukung, bintang serta peringatan berantai, pola jam aktif dan pengecualian, kapasitas dan saran waktu kosong. [Bukti H1–H4 dan pengujian transaksi](TESTING.md).
- [x] R6 lokal · Fokus dan tugas berikutnya, Agenda dan Timeline, konfirmasi seret dan ubah durasi, formulir adaptif, tema dan akses papan ketik. [Bukti U1–U4 lokal serta batas pengujian perangkat](TESTING.md).
- [x] R7 lokal · Evaluasi harian, mingguan dan bulanan, perbandingan setara dan penuh, tren dua batas, alasan per kejadian, analisis dan saran median opsional. [Bukti E1–E5 serta regresi waktu kerja](TESTING.md).
- [x] R8 lokal · Ekspor privat, arsip harian terenkripsi, retensi 30 hari, uji pemulihan terisolasi dan kembali ke versi sebelumnya. [Bukti S2–S3, M1–M2 dan regresi](TESTING.md).
- [ ] R8 sebelum rilis · Pisahkan penyimpanan dan kunci dari laptop. Uji pemulihan di mesin lain, peringatan operasional, S1–S3 nyata, P1 di iPhone serta seluruh AC dan keputusan dalam lingkungan tujuan. R9 menunggu hasil dan persetujuan.
- [x] Persiapan R9 lokal · [Jurnal 7 hari](README.md#mencoba-jurnal-7-hari) dengan rekap otomatis, catatan pengalaman, pertanyaan hari ketujuh dan unduhan TXT. Uji hanya memakai data sintetis.
- [ ] R9 resmi · Setelah prasyarat rilis terpenuhi, amati tujuh hari pemakaian nyata. Tinjau manfaat pengingat, fleksibilitas jam aktif dan hambatan penggunaan bersama Adika.

| Tahap | Ketergantungan | Hasil yang bisa diperiksa | Syarat selesai di [TESTING](TESTING.md) |
| --- | --- | --- | --- |
| R1 · Pertahankan data | Prototipe 0.7 | Siapkan data uji dan baseline jumlah tugas, migrasi aditif, waktu aktual kosong untuk data lama, riwayat utuh, pemulihan salinan lokal | M1 dan regresi AC1–11, AC20–50 yang terkait data |
| R2 · Pemilik tunggal | R1 | Identitas Google dan email/kata sandi menuju satu pemilik, pemulihan, daftar dan pencabutan sesi, blokir akses lokal di cloud | F3, S1–S2 dan AC12–14 |
| R3 · Uji risiko pengingat sejak awal | R2, lingkungan HTTPS uji dan perangkat | Pisahkan web/worker, siapkan PostgreSQL privat serta izin dan mode per perangkat. Uji ketika laptop mati sebelum bergantung pada push untuk pemakaian harian. | F4–F5, P1 dan AC15–19. Jika terblokir, lanjutkan pekerjaan lokal R4–R7. |
| R4 · Waktu kerja | R1–R2 | Satu timer, jeda, waktu sementara, perpindahan, koreksi dan pembatalan. Jenis tujuan, target, selesai manual dan dua indikator ketepatan. | 2.1–3.11, W1–W7, AC20–25 dan AC48–50 |
| R5 · Rencana harian | R1 | Tujuan tunggal, pendukung, bintang, peringatan bentrok, jam aktif dan rekomendasi slot | 4.1–5.5, H1–H4 dan AC26–47 |
| R6 · Interaksi | R4–R5 | Hari Ini terpadu, dua tampilan dan formulir adaptif, konfirmasi gerakan Timeline, tema dan aksesibilitas sesuai [desain](DESIGN.md) | F1–F2, 7.1–7.6, U1–U4 dan AC1–14 |
| R7 · Evaluasi | R4–R5 | Tren, pembanding setara, alasan per kejadian, median dan saran opsional pada evaluasi dan formulir | 6.1–6.12, E1–E5 dan W4–W7 |
| R8 · Kesiapan operasi | R2–R7 | Ekspor JSON/CSV, cadangan terpisah terenkripsi harian 30 hari, uji pemulihan dan kembali ke versi sebelumnya | S1–S3, M1–M2, P1, seluruh AC1–50 serta uji keputusan. Ikuti [operasi](DEPLOYMENT.md). |
| R9 · Pemakaian pribadi | R8, persetujuan rilis dan biaya | Jalankan tujuh hari, lihat dampak pada kebiasaan, catat keterbatasan dan tindakan perbaikan | G1 dan catatan observasi per hari |

**Selesai per tahap** — Bukti menyebut versi, data uji, hasil dan kegagalan yang tersisa. Perubahan server diuji pada dua sesi. Perubahan antarmuka diperiksa di laptop dan iPhone. Untuk perubahan data, tunjukkan bahwa kegagalan tidak mengubah sebagian jadwal. Tandai tahap yang belum terbukti sebagai terblokir atau belum diuji.

## Rincian penerimaan menurut sesi

1. **Keputusan 2.1–2.5 disepakati** — Ikuti alur mulai hibrida, pilihan setelah jeda, konfirmasi perpindahan tugas, konfirmasi waktu aktual dan koreksi waktu di [PRD](PRD.md).
   - Uji kelima tindakan saat mulai, kondisi tanpa respons dan ketiga pilihan setelah jeda dengan **Pertahankan jadwal** sebagai bawaan. Periksa pratinjau bentrok jika waktu ditambah.
   - Uji keempat pilihan saat berpindah tugas. Pastikan hanya satu timer aktif di seluruh perangkat, termasuk saat laptop dan iPhone meminta mulai secara bersamaan.
   - Uji keempat pilihan saat timer terlupakan. Pastikan waktu sementara terpisah dari total kerja aktif sampai dikonfirmasi. Periksa hasil di kedua perangkat dan pastikan pilihan Masih mengerjakan tidak membuat timer kedua.
   - Uji koreksi cepat dan detail, pratinjau, riwayat dan pembatalan setiap koreksi. Periksa durasi aktif dan evaluasi di kedua perangkat. Koreksi cepat tanpa jam jeda tidak boleh membuat rentang waktu fiktif.
2. **Sesi 3 · Perhitungan waktu, keterlambatan dan akurasi estimasi**
   - **Keputusan 3.1 disepakati** — Tampilkan ketepatan selesai terhadap jadwal awal dan terakhir berdampingan. Uji jadwal yang tetap sama, batas yang berubah, koreksi waktu selesai dan pembatalannya. Pastikan progres tidak menghitung tugas yang sama dua kali.
   - **Keputusan 3.2 disepakati** — Nilai tugas yang sudah selesai atau melewati batas waktu. Uji contoh 4 dari 7 tepat waktu (57,1%) dengan progres 5 dari 10 (50%). Pastikan tugas terlambat yang kemudian selesai tidak dihitung dua kali.
   - **Keputusan 3.3 disepakati** — Nilai setiap indikator secara independen. Uji jumlah tugas yang dinilai saat perpanjangan masih berlangsung, setelah tugas selesai, setelah batas baru terlewati serta setelah koreksi dan pembatalannya.
   - **Keputusan 3.4 disepakati** — Saat membuat tugas, gunakan durasi jadwal sebagai target kerja aktif bawaan. Uji penyesuaian target dari 120 menjadi 100 menit tanpa mengubah jam selesai, alokasi istirahat 20 menit dan sisa target setelah jeda.
   - **Keputusan 3.5 disepakati** — Uji ketiga pilihan target saat memperpanjang jadwal dengan Pertahankan target saat ini sebagai bawaan. Periksa sisa kerja aktif, penyimpanan target awal untuk evaluasi dan pembatalan saat terjadi bentrok.
   - **Keputusan 3.6 disepakati** — Uji perpanjangan berulang dari target awal 100 menit ke target yang disetujui 130 menit. Perpanjangan berikutnya selama 30 menit mempertahankan 130 menit secara bawaan atau menjadi 160 menit jika pengguna memilih menambah target. Uji juga target khusus dan pembatalan pratinjau.
   - **Keputusan 3.7 disepakati** — Pastikan Berbasis hasil terpilih saat membuat tugas. Uji juga Berbasis durasi. Untuk 40 menit aktif dari rencana 60 menit, periksa selisih estimasi 20 menit pada laporan yang selesai dan pencapaian 66,7% pada latihan.
   - **Keputusan 3.8 disepakati** — Uji konfirmasi selesai lebih awal pada tugas Berbasis durasi. Pastikan hanya Tetap selesaikan yang menaikkan progres dari 4/5 ke 5/5, sementara pencapaian latihan tetap 40/60 menit (66,7%). Bedakan hasilnya dari Berhenti sesuai AC24.
   - **Keputusan 3.9 disepakati** — Uji pemberitahuan dalam aplikasi saat target tercapai. Periksa kedua pilihan dan kondisi tanpa respons. Pastikan timer tetap berjalan sampai pengguna mengakhirinya atau menjeda, tambahan waktu aktif tercatat dan pengingat mengikuti BR7. Periksa batas waktu sementara sesuai keputusan 2.4.
   - **Keputusan 3.10 disepakati** — Uji isian jam mulai dan selesai, durasi saja, serta penyelesaian tanpa durasi. Periksa bahwa catatan tanpa durasi tidak memengaruhi rata-rata durasi atau akurasi estimasi. Lengkapi lewat riwayat dan pastikan evaluasi berubah tanpa menghitung tugas selesai dua kali.
   - **Keputusan 3.11 disepakati** — Hitung tugas selesai dalam progres dan gunakan durasi aktif jika tersedia. Kecualikan tugas dari kedua indikator ketepatan waktu sampai jam selesai aktual dikonfirmasi. Uji pengisian lewat riwayat dan pastikan progres tidak bertambah lagi.
   - Pisahkan waktu mulai, durasi aktif, jeda dan hasil akhir. Pastikan pengukuran tidak menganggap tugas contoh atau sesi tanpa catatan sebagai bukti kebiasaan pengguna.
3. **Sesi 4 · Tujuan utama dan prioritas harian**
   - **Keputusan 4.1 disepakati** — Hubungkan tujuan harian dengan satu atau beberapa tugas pendukung. Uji progres tujuan 3/5 dan progres harian 8/10, termasuk saat tugas dicentang dan centangnya dibatalkan. Pastikan penautan tidak menggandakan tugas.
   - **Keputusan 4.2 disepakati** — Batasi tujuan utama menjadi satu per tanggal. Uji beberapa tugas pendukung, upaya menambahkan tujuan kedua pada tanggal yang sama dan tujuan terpisah untuk besok.
   - **Keputusan 4.3 disepakati** — Uji pemasangan dan pelepasan bintang pada tugas pendukung dan tugas di luar tujuan utama. Pastikan bintang tidak mengubah kaitan tugas dengan tujuan atau perhitungan progres.
   - **Keputusan 4.4 disepakati** — Uji peringatan dalam pratinjau untuk setiap tugas berbintang yang bergeser atau berubah durasi, termasuk pergeseran berantai. Periksa pergantian pilihan, penerapan, pembatalan dan perlindungan tugas Tetap.
   - **Keputusan 4.5 disepakati** — Uji pencapaian otomatis tanpa konfirmasi saat tugas pendukung terakhir selesai. Periksa status dan progres setelah menambah tugas pendukung atau membatalkan centang. Uji juga hari dengan banyak tugas kecil selesai tetapi tujuan utama tertunda.
4. **Sesi 5 · Kapasitas harian dan istirahat**
   - **Keputusan 5.1 untuk dicoba** — Uji pola jam aktif mingguan dan perubahan khusus satu tanggal. Pastikan pola minggu berikutnya tetap utuh, tugas lama tidak bergeser dan pengguna bebas menjadwalkan tugas 15 menit atau dua jam di luar jam aktif. Periksa ketepatan waktu terhadap jadwal tugas.
   - **Keputusan 5.2 disepakati** — Uji tugas di luar jam aktif dan tugas yang melintasi batas awal atau akhir. Hanya menit di dalam rentang yang mengurangi kapasitas. Periksa catatan di luar jam aktif secara terpisah dan pastikan setiap tugas dihitung sekali dalam progres.
   - **Keputusan 5.3 disepakati** — Jumlahkan waktu kosong dalam jam aktif sebagai kesempatan istirahat tanpa membuat blok istirahat atau jeda wajib. Uji celah terpisah, tugas berurutan, tugas di luar jam aktif dan jeda di dalam tugas. Pastikan perhitungan kapasitas tidak memotong waktu yang sama dua kali.
   - **Keputusan 5.4 disepakati** — Uji input manual dan pencarian atas permintaan. Periksa rentang yang pas, celah terpisah, hasil kosong, pembatalan dan perubahan jadwal dari perangkat lain sebelum disimpan. Pencarian harus menjaga jadwal yang ada.
   - **Keputusan 5.5 disepakati** — Cari dalam jam aktif tanggal terpilih terlebih dahulu. Uji perluasan atas permintaan dengan dan tanpa hasil awal, pilihan manual serta pencatatan terpisah waktu di luar jam aktif.
5. **Sesi 6 · Evaluasi dan analisis produktivitas**
   - **Keputusan 6.1 disepakati** — Uji ringkasan harian, mingguan dan bulanan beserta perbandingan dengan periode sebelumnya. Periksa rentang tanggal, nilai kedua periode dan selisihnya saat berganti tampilan. Pastikan catatan yang belum lengkap mengikuti aturan evaluasi.
   - **Keputusan 6.2 disepakati** — Uji perbandingan harian, mingguan dan bulanan hingga batas waktu yang setara. Bedakan kenaikan 50% terhadap 10 tugas pada rentang setara dari pencapaian 50% terhadap 30 tugas selama periode penuh.
   - **Keputusan 6.3 disepakati** — Hitung ketepatan mingguan dan bulanan dari total tugas yang dinilai per indikator. Uji ringkasan 12/20 (60%) dengan grafik harian 100%, 50% dan 60%. Bedakan hari tanpa data dari hari dengan nilai 0% dan periksa pengecualian tugas selesai tanpa jam selesai aktual.
   - **Keputusan 6.4 disepakati** — Uji pencapaian 4/5 (80%) sebagai indikator utama dan konsistensi 5/7 (71,4%) sebagai informasi pendukung. Bedakan periode tanpa tujuan dari periode dengan tujuan yang belum tercapai. Periksa rentang setara dan periode penuh.
   - **Keputusan 6.5 disepakati** — Uji pengisian alasan saat kejadian dan setelah melewatinya melalui riwayat. Periksa dua perubahan pada tugas yang sama. Pastikan setiap alasan terkait dengan kejadian yang benar, tanpa mengubah jadwal atau menggandakan hitungan.
   - **Keputusan 6.6 disepakati** — Uji satu alasan utama per kejadian dengan dan tanpa catatan tambahan. Pastikan isi catatan tidak menambah kategori, catatan saja tetap menyisakan alasan Belum diisi dan perubahan alasan tidak menggandakan kejadian.
   - **Keputusan 6.7 disepakati** — Hitung persentase penyebab hanya dari kejadian yang memiliki alasan utama. Uji kelengkapan sebelum dan sesudah pengisian lewat riwayat, catatan tanpa alasan, periode tanpa alasan terisi dan periode tanpa kejadian.
   - **Keputusan 6.8 disepakati** — Uji statistik, analisis otomatis dan rekomendasi opsional berdasarkan riwayat pengguna. Periksa dasar setiap saran, kondisi data terbatas dan contoh estimasi 60 menit dengan median aktual 75 menit. Pastikan melihat atau mengabaikan saran tidak mengubah jadwal maupun pengingat.
   - **Keputusan 6.9 disepakati** — Uji rekomendasi di halaman evaluasi dan formulir tugas yang relevan. Periksa bahwa saran tidak mengalihkan fokus atau menghalangi penyimpanan. Uji penggunaan saran 75 menit, pratinjau bentrok dengan tugas Tetap dan pembatalan.
   - **Keputusan 6.10 disepakati** — Uji kecocokan lewat rutinitas yang sama atau nama dan jenis tujuan yang sama, termasuk tugas manual. Periksa variasi kapitalisasi dan spasi, sesi yang cocok lewat kedua cara, judul sama dengan jenis tujuan berbeda di luar rutinitas, serta durasi yang belum diketahui.
   - **Keputusan 6.11 disepakati** — Uji batas 2, 3, 4 dan 5 sesi unik yang memenuhi syarat di halaman evaluasi dan formulir. Pastikan estimasi awal pada 3–4 sesi hanya berupa informasi. Uji kemunculan tombol Gunakan setelah durasi sesi kelima dilengkapi, tanpa mengubah isian otomatis.
   - **Keputusan 6.12 disepakati** — Uji median untuk jumlah sesi ganjil dan genap, termasuk durasi yang jauh lebih panjang dari sesi lain. Periksa konsistensi estimasi awal dan rekomendasi pada formulir serta halaman evaluasi.
6. **Sesi 7 · UI/UX dan identitas visual**
   - **Keputusan 7.1 disepakati** — Satukan tujuan utama, tugas aktif, jadwal dan progres harian di halaman Hari Ini. Uji keterbacaan progres tujuan dan progres harian di laptop serta iPhone. Pastikan tugas aktif, jam selesai dan tugas berikutnya langsung terlihat sesuai US1.
   - **Keputusan 7.2 disepakati** — Uji Timeline sebagai bawaan laptop dan Agenda sebagai bawaan iPhone. Tukar pilihan, buka ulang aplikasi dan pastikan setiap perangkat mengingat pilihannya. Periksa sinkronisasi tugas dan progres serta kelangsungan timer ketika tampilan berganti.
   - **Keputusan 7.3 disepakati** — Uji pemindahan dan perubahan durasi dengan seret di laptop serta tekan lama di iPhone. Periksa bahwa usapan biasa hanya menggulir, formulir tetap presisi hingga satu menit, dan pembatalan pratinjau bentrok tidak mengubah jadwal.
   - **Keputusan 7.4 disepakati** — Uji konfirmasi sebelum menyimpan setiap pergeseran atau perubahan durasi di Timeline, termasuk tugas Fleksibel tanpa bentrok. Periksa posisi blok, riwayat, pengingat dan perangkat kedua sebelum konfirmasi, setelah pembatalan dan setelah penyimpanan.
   - **Keputusan 7.5 disepakati** — Uji penambahan tugas di laptop dan iPhone hanya dengan nama serta rentang waktu. Periksa tanggal terpilih, durasi cepat, penyimpanan pilihan lanjutan setelah bagian ditutup, validasi waktu dan pratinjau bentrok.
   - **Keputusan 7.6 disepakati** — Uji panel samping kanan di laptop dan panel dari bawah di iPhone. Pastikan jadwal dapat dilihat tanpa kehilangan isian dan tombol simpan mudah dijangkau.
7. **Keputusan penutup F1–F5**
   - **1B dan 2A** — Gunakan identitas DoIT, Modern Colorful, Plus Jakarta Sans, Lucide dan Framer Motion. Terang sebagai bawaan, gelap opsional.
   - **3C** — Uji kedua metode login dan penolakan akun asing, termasuk pembukaan aplikasi melalui notifikasi.
   - **4B** — Validasi akses terkelola dari jaringan luar rumah dengan laptop mati. Periksa biaya dan ketersediaan worker sebelum memilih paket.
   - **5B** — Verifikasi perlindungan data, mode Detail sebagai bawaan setelah izin, mode Privat, ekspor, pencabutan dan pemulihan.

## Risiko yang menahan rilis

| Gejala | Bukti yang perlu ditinjau | Tindakan |
| --- | --- | --- |
| Pengingat terlambat, ganda atau usang | P1, catatan server dan pengamatan perangkat | Hentikan pengiriman yang salah, periksa versi tugas dan izin perangkat |
| Perubahan hilang atau hanya tersimpan sebagian | AC11–14, AC31–32, W2 | Tolak revisi lama, pertahankan draf, periksa batas transaksi per pemilik |
| Tugas Tetap tergeser atau sesi yang dihapus muncul kembali | AC33–47, H2 | Cek versi pola dan pengecualian per tanggal serta hasil pratinjau |
| Riwayat awal tertimpa atau laporan mengarang data aktual | M1, W3–W7, E1–E5 | Tahan migrasi atau laporan, cocokkan ID, target dan waktu pelaporan dengan sumber |
| Akses tidak sah atau cadangan gagal dipulihkan | S1–S3, M2 | Tutup akses terdampak, ikuti panduan pemulihan dan ulangi uji |

## Catatan G1

**Uji resmi belum dimulai.** Adika memilih persiapan dan pengujian lokal tanpa biaya atau unggahan. Hasil latihan tidak mengisi tabel ini. Setelah rilis pribadi, gunakan satu baris per hari dengan angka agregat dan catatan yang sudah disamarkan. Pakai hitungan berdasarkan sesi unik. Setelah tujuh hari, hitung ulang persentase dari total pembilang dan penyebut sesuai PRD 6.3.

| Hari | Tugas selesai/total | Tujuan | Tepat awal | Tepat terakhir | Aktual belum lengkap | Menit aktif | Pengingat dan kendala |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | — | — | — | — | — | — | — |
| 2 | — | — | — | — | — | — | — |
| 3 | — | — | — | — | — | — | — |
| 4 | — | — | — | — | — | — | — |
| 5 | — | — | — | — | — | — | — |
| 6 | — | — | — | — | — | — | — |
| 7 | — | — | — | — | — | — | — |

## Riwayat perencanaan prototipe 0.7

Tahap T0–T6 di bawah merekam rencana awal 27 Desember untuk menelusuri asal AC1–50. Sebagian fitur lokal dikembangkan sebelum T1. Status dan urutan terkini mengikuti R1–R9 di atas. Kriteria yang berkembang mengikuti PRD terbaru, khususnya aturan 3.11 dan F5.

### Urutan awal T0–T6

| Tahap | Hasil | Prasyarat | Penanggung jawab dan bukti |
| --- | --- | --- | --- |
| T0 · Tinjauan | Jadwal hari ini dan mendatang, pengulangan harian atau pada hari pilihan, riwayat, pilihan saat waktu habis, pratinjau bentrok dan waktu Fleksibel atau Tetap sudah disepakati. Tinjau cakupan edit rutinitas, pemindahan tugas lintas tanggal, slot pendek dan privasi layar terkunci. | Draf perencanaan | Adika memutuskan aturan yang masih terbuka dan kapan mulai implementasi. |
| T1 · Uji risiko terbesar | Kirim dua pengingat dari server uji HTTPS untuk satu tugas contoh dengan halaman tertutup dan laptop mati. | T0, izin implementasi, lingkungan uji dan akses perangkat | Pengembang menyiapkan pengiriman. Adika memeriksa iPhone fisik. Catat hasil AC15–16 dan AC19 sebelum mengembangkan antarmuka lengkap. |
| T2 · Satu tugas di dua layar | Akun tertutup, pemilih tanggal, penyimpanan rentang awal dan terkini, tambah tugas sekali dengan pilihan Fleksibel atau Tetap, daftar terurut dan pembaruan otomatis di kedua perangkat. | T1, pilihan server dan zona waktu | Pengembang mendemokan AC1–3, AC9, AC12–14, AC33 dan AC39 untuk operasi yang tersedia. Sertakan uji dua pembuatan yang bentrok. |
| T3 · Satu hari lengkap | Edit, hapus, fokus, jeda, selesai, batal selesai dan progres. Saat waktu habis, tawarkan tiga pilihan. Simpan riwayat dan bandingkan hasil dengan rencana awal. | T2 | Pengembang membuktikan AC1–14 dan bagian jadwal AC20–25 termasuk tengah malam, perubahan berulang dan keputusan bersamaan di dua perangkat. |
| T3a · Penyelesaian bentrok | Bandingkan geser otomatis, pengurangan durasi dan penataan manual. Lindungi jam tugas Tetap saat pratinjau dan penyimpanan. Simpan perubahan yang dikonfirmasi bersama riwayat tiap tugas. | T3 | Pengembang memeriksa AC3, AC22 dan AC26–38 dengan bentrok langsung dan berantai, jeda, batas hari, dua perangkat dan simulasi kegagalan simpan. |
| T3b · Rutinitas | Buat pola harian dan hari pilihan, pisahkan status per sesi, kelola pengecualian dan pratinjau bentrok pada tanggal mendatang. | T3a | Pengembang menguji AC10 dan AC39–46 termasuk akhir pekan, perubahan satu sesi, penghentian pola dan bentrok pada minggu berikutnya. |
| T4 · Pengingat nyata | Hubungkan pemicu dengan tindakan pengguna. Siapkan sesi tanpa membuka aplikasi. Periksa perubahan pola, pembatalan, pemulihan izin dan pengulangan proses. | T1 dan T3b | Pengembang menguji AC15–47 dengan jam simulasi dan mengulang pengujian di iPhone bersama Adika. |
| T4a · Evaluasi B | Bandingkan jadwal awal, jadwal terakhir, waktu selesai dan penghentian. Hitung setiap sesi sekali per kategori. | T3b | Periksa AC48–50 melalui uji fungsi dan halaman evaluasi. |
| T5 · Kesiapan pakai | Periksa tata letak, akses privat, pemulihan data dan panduan pemasangan. | T4 dan T4a | Pengembang menjalankan ulang AC1–50, uji layar 360 piksel, papan ketik, perubahan menit dan pemulihan cadangan di lingkungan terpisah. |
| T6 · Uji tujuh hari | Nilai manfaat harian dan hambatan nyata setelah rilis pribadi disetujui. | T5 dan izin rilis | Adika meninjau G1, waktu kemunculan pesan, jumlah tugas yang dijadwal ulang dan kegunaan kedua pengingat. |
