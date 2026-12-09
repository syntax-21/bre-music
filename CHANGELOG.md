# Changelog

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
