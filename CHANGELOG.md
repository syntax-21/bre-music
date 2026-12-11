# Changelog

## v1.2.1
Perbaikan konflik tombol Play/Pause on-off di Android dan perbaikan tata letak UI tema terang / layar lebar.

- Perbaikan (Android): menghapus permintaan `AudioFocus` ganda di `MusicPlaybackService` yang sebelumnya berebut fokus audio dengan mesin pemutar WebView Chromium dan menyebabkan tombol Play/Pause bolak-balik berhenti sendiri.
- Perbaikan (Pemutar): menstabilkan status ikon tombol Play/Pause saat buffering agar tidak berkedip on/off, serta mempercepat respons saat jeda manual.
- Perbaikan (UI): menyembunyikan tombol Room di topbar saat tidak sedang dalam Room (`.tb-btn.hidden`), mencegah teks kolom pencarian terpotong 3 baris pada layar sedang/landscape, dan memperbaiki kontras tombol Video pada tema Terang.

## v1.2.0
Pembaruan besar lintas Web, PWA, Backend, dan Android APK: mode offline sejati, personalisasi tampilan, pengalaman lirik & video, sinkronisasi tanpa akun, Listening Room, serta peningkatan audio & integrasi native Android.

- Mode Offline & Quick Wins: Service Worker *Network-First with Cache Fallback* (bebas 404 & bebas cache basi) + fallback cache otomatis WebView Android agar tab lagu Offline tetap terbuka tanpa sinyal; upgrade Sleep Timer (Akhir lagu ini, fade-out halus 5 detik, badge hitung mundur); pencarian, sortir, hapus duplikat di Playlist & Favorit, tombol *Simpan Antrian jadi Playlist*; serta pencarian suara (Voice Search).
- Musik, Lirik & Statistik: Romanisasi/transliterasi lirik (Romaji/Hangul/Pinyin/Arab/dll.), cache lirik di IndexedDB, impor file `.lrc` lokal untuk lagu offline; saklar **Audio / Video (MV)** tanpa memutus suara; Equalizer 5-band manual + Bass Boost + 3D Virtualizer + Loudness Boost + profil otomatis Speaker vs Headset/BT (+ Web Audio EQ untuk lagu offline di browser); serta Statistik periode (7 Hari / 30 Hari / Semua Waktu), jam mendengarkan favorit, dan kartu Rekap.
- Sosial & Sinkronisasi Tanpa Akun: Transfer koleksi & pengaturan antar perangkat lewat **Kode 6 Digit & QR Code** (berlaku 10 menit, sekali pakai); serta **Listening Room / Dengar Bareng** sinkron waktu nyata dengan antrian tamu.
- UI & Personalisasi: Tema **AMOLED Hitam Murni**, pemilih warna aksen (termasuk **Dinamis mengikuti sampul lagu**), halaman **Pengaturan Terpusat** (`#/settings`) lengkap dengan status server, kapasitas IndexedDB, dan Catatan Rilis, serta gesture geser kanan/kiri pada baris lagu di mobile.
- Katalog, Pemutaran & Podcast: Pemilih negara/wilayah Charts & Beranda (`gl`), kecepatan putar terpisah untuk Musik vs Podcast, filter episode belum diputar & lencana selesai, Mode Hemat Kuota + opsi Kualitas Maksimal khusus Wi-Fi, dan Daftar Blokir Radio (lagu/artis).
- Android APK: Dukungan **AudioFocus + Auto-Ducking** (otomatis mengecil/jeda saat telepon atau media lain berbunyi), **Share-to-Bre Music** dari Spotify/YouTube & Deep Link, **Scan Musik Lokal HP (`MediaStore`)**, App Shortcuts di ikon launcher, serta Widget layar utama dengan tombol Favorit & baris lirik aktif.
- Backend & Keandalan: Rate limiter ringan pada endpoint berat, `/api/health`, `/api/changelog`, `/api/romanize`, `/api/sync/*`, `/api/room/*`, serta rangkaian unit & integration test otomatis (`npm test`).

## v1.1.0
Pengaturan volume Android native, seekbar lock-screen, peningkatan keamanan, dan pemecahan modul kode.

- Fitur: pengaturan volume Android native (`AudioManager.STREAM_MUSIC`) lengkap dengan modal slider, preset cepat (0%–100%), bisukan, tombol akses cepat di Beranda & Now Playing, serta sinkronisasi langsung dengan tombol volume fisik HP.
- Fitur: seekbar notifikasi / lock-screen Android kini menampilkan durasi, posisi, dan kecepatan pemutaran, serta mendukung geser posisi (seek) langsung dari layar kunci.
- Perbaikan: Crossfade tidak lagi bentrok dengan episode Podcast, A–B Loop, atau perpindahan lagu cepat; tombol Play/Pause dan cover di System PiP kini berfungsi untuk lagu offline; sinkronisasi status pemutaran ke lock-screen lebih cepat.
- Perbaikan: terjemahan otomatis judul topik Podcast sesuai bahasa aktif dan lokalisasi seluruh pesan toast.
- Keamanan: pembatasan origin WebView Android (`isTrustedOrigin` pada seluruh metode `BreAndroidBridge`), validasi URL cover (`safeCover`), validasi tautan playlist bagikan & restore backup, serta proteksi SSRF/timeout & header keamanan pada API backend.
- Internal: pemecahan file besar (`server.js`, `i18n.js`, `styles.css`, `MainActivity.kt`) menjadi modul-modul kecil dan lazy-loading file bahasa di `public/i18n/`.

## v1.0.1
Perbaikan antrian playlist, pemutaran saat layar mati, notifikasi update, lirik Driving Mode, dan dukungan podcast.

- Perbaikan: memutar lagu dari playlist buatan sendiri, Liked Songs, album, atau playlist YouTube kini memakai isi playlist itu sebagai antrian (bukan antrian radio). Shuffle juga hanya mengacak lagu di dalam playlist.
- Perbaikan: mengubah autoplay atau melanjutkan antrian tersimpan tidak lagi mengganti/menghapus lagu playlist; antrian playlist panjang (>80 lagu) tersimpan dengan posisi yang benar.
- Perbaikan: lagu tidak lagi terjeda sesaat saat layar HP dimatikan atau dinyalakan (WebView tetap aktif, kunci Wi-Fi saat layar mati, dan pemulihan pemutaran lebih cepat).
- Fitur: notifikasi update di Android saat rilis baru tersedia, diperiksa saat aplikasi dibuka dan berkala di latar belakang.
- Fitur: Driving Mode menampilkan lirik (baris sebelumnya, sekarang, berikutnya, plus terjemahan jika aktif).
- Fitur: Podcast ala Spotify — menu Podcast (jelajah per topik), filter pencarian Podcast & Episode, halaman acara dengan daftar episode, simpan acara ke Koleksi, tombol mundur 15 detik / maju 30 detik, lanjut dari posisi terakhir, dan pengaturan kecepatan. Episode tidak memakai radio musik maupun pencarian lirik.

## v1.0.0
Rilis Bre Music .

- Streaming musik.
- Lirik sinkron, terjemahan lirik, dan dukungan 48 bahasa.
- Pemutar audio offline (MP3/M4A/WAV/OGG/FLAC) dan impor playlist Spotify/YouTube.
- Tema gelap & terang, Equalizer, Crossfade, A–B Loop, Driving Mode, dan Widget Android.
