# Changelog

## v1.2.1

### English
Fixes for the Android Play/Pause on-off conflict, Light theme accent colors, regional Charts & Home switching, and Settings/UI polish.

- Fix (Android): removed duplicate `AudioFocus` requests in `MusicPlaybackService` that previously competed with Chromium WebView's built-in audio focus and caused the Play/Pause button to toggle on/off unexpectedly.
- Fix (Player): stabilized Play/Pause button icon state during buffering to prevent flickering and improved manual pause responsiveness.
- Fix (Themes & Accent): fixed **Accent color** overrides on Light theme (`html[data-theme="light"]`), streamlined themes to **Dark** (AMOLED-friendly black) and **Light**, and improved Video button contrast on Light theme.
- Fix (Regional Catalog): fixed **Charts & catalog region** (`gl`) by passing `formData.selectedValues` to YouTube Music Charts and surfacing regional chart shelves on Home, plus showing the region selector on desktop Charts.
- Fix (UI & Settings): hid the topbar Room button when not in a Room (`.tb-btn.hidden`), prevented the search bar placeholder from wrapping into 3 lines on medium/landscape screens, removed redundant version/language/changelog clutter in Settings, and cleaned up Indonesian & English labels.

### Bahasa Indonesia
Perbaikan konflik tombol Play/Pause on-off di Android, warna aksen tema Terang, perpindahan wilayah Charts & Beranda, serta penyempurnaan tata letak UI & Pengaturan.

- Perbaikan (Android): menghapus permintaan `AudioFocus` ganda di `MusicPlaybackService` yang sebelumnya berebut fokus audio dengan mesin pemutar WebView Chromium dan menyebabkan tombol Play/Pause bolak-balik berhenti sendiri.
- Perbaikan (Pemutar): menstabilkan status ikon tombol Play/Pause saat buffering agar tidak berkedip on/off, serta mempercepat respons saat jeda manual.
- Perbaikan (Tema & Warna Aksen): memperbaiki **Warna aksen** yang sebelumnya tidak berfungsi pada tema Terang, menyederhanakan pilihan tema menjadi **Gelap** (hitam ramah AMOLED) dan **Terang**, serta memperbaiki kontras tombol Video pada tema Terang.
- Perbaikan (Wilayah Katalog): memperbaiki **Wilayah Charts & Katalog** (`gl`) agar tangga lagu dan rak rekomendasi Beranda benar-benar berubah mengikuti negara pilihan, serta menampilkan pemilih negara di halaman Charts versi desktop.
- Perbaikan (UI & Pengaturan): menyembunyikan tombol Room di topbar saat tidak sedang dalam Room (`.tb-btn.hidden`), mencegah teks kolom pencarian terpotong 3 baris pada layar sedang/landscape, serta merapikan tampilan dan label bahasa pada halaman Pengaturan.

## v1.2.0

### English
Major update across Web, PWA, Backend, and Android APK: true offline mode, UI personalization, lyrics & video experience, accountless sync, Listening Room, and native Android audio integration.

- Offline Mode & Quick Wins: *Network-First with Cache Fallback* Service Worker (no 404 & no stale cache) + automatic Android WebView cache fallback so the Offline tab opens without signal; upgraded Sleep Timer (*End of track*, smooth 5-second fade-out, countdown badge); in-list search, sorting, and duplicate removal for Playlists & Favorites; *Save Queue as Playlist*; and Voice Search.
- Music, Lyrics & Statistics: lyrics romanization/transliteration (Romaji/Hangul/Pinyin/Arabic/etc.), `IndexedDB` lyrics cache, local `.lrc` file import for offline songs; seamless **Audio / Video (MV)** toggle; 5-band manual Equalizer + Bass Boost + 3D Virtualizer + Loudness Boost + automatic Speaker vs Headset/BT profiles (+ Web Audio EQ for offline tracks in browser); plus period-filtered Statistics (**7 Days / 30 Days / All Time**), peak listening hour, and shareable Recap cards.
- Accountless Sync & Social: transfer playlists, favorites, podcast progress, and settings across devices via **6-Digit Code & QR Code** (10-minute TTL, one-time use); plus real-time **Listen Together** rooms with a shared guest queue.
- UI & Personalization: customizable accent colors (including **Dynamic cover accent**), centralized **Settings** page (`#/settings`) with server status and `IndexedDB` storage usage, plus mobile left/right swipe gestures on track rows.
- Catalog, Playback & Podcasts: Charts & Home country/region selector (`gl`), separate playback speed for Music vs Podcasts, unplayed episode filter & played badge, Data Saver mode + Wi-Fi-only Max Quality option, and Radio Blacklist (songs & artists).
- Android APK: **Share-to-Bre Music** from Spotify/YouTube & Deep Links, **Scan Phone Music (`MediaStore`)**, launcher App Shortcuts, and upgraded Home Screen Widget with Favorite toggle & active synced lyric line.
- Backend & Reliability: lightweight rate limiter on heavy endpoints, `/api/health`, `/api/romanize`, `/api/sync/*`, `/api/room/*`, plus automated unit & integration test suite (`npm test`).

### Bahasa Indonesia
Pembaruan besar lintas Web, PWA, Backend, dan Android APK: mode offline sejati, personalisasi tampilan, pengalaman lirik & video, sinkronisasi tanpa akun, Listening Room, serta peningkatan audio & integrasi native Android.

- Mode Offline & Quick Wins: Service Worker *Network-First with Cache Fallback* (bebas 404 & bebas cache basi) + fallback cache otomatis WebView Android agar tab lagu Offline tetap terbuka tanpa sinyal; upgrade Sleep Timer (Akhir lagu ini, fade-out halus 5 detik, badge hitung mundur); pencarian, sortir, hapus duplikat di Playlist & Favorit, tombol *Simpan Antrian jadi Playlist*; serta pencarian suara (Voice Search).
- Musik, Lirik & Statistik: Romanisasi/transliterasi lirik (Romaji/Hangul/Pinyin/Arab/dll.), cache lirik di IndexedDB, impor file `.lrc` lokal untuk lagu offline; saklar **Audio / Video (MV)** tanpa memutus suara; Equalizer 5-band manual + Bass Boost + 3D Virtualizer + Loudness Boost + profil otomatis Speaker vs Headset/BT (+ Web Audio EQ untuk lagu offline di browser); serta Statistik periode (7 Hari / 30 Hari / Semua Waktu), jam mendengarkan favorit, dan kartu Rekap.
- Sosial & Sinkronisasi Tanpa Akun: Transfer koleksi & pengaturan antar perangkat lewat **Kode 6 Digit & QR Code** (berlaku 10 menit, sekali pakai); serta **Dengar Bareng** sinkron waktu nyata dengan antrian tamu.
- UI & Personalisasi: Pemilih warna aksen (termasuk **Dinamis mengikuti sampul lagu**), halaman **Pengaturan Terpusat** (`#/settings`) lengkap dengan status server dan kapasitas IndexedDB, serta gesture geser kanan/kiri pada baris lagu di mobile.
- Katalog, Pemutaran & Podcast: Pemilih negara/wilayah Charts & Beranda (`gl`), kecepatan putar terpisah untuk Musik vs Podcast, filter episode belum diputar & lencana selesai, Mode Hemat Kuota + opsi Kualitas Maksimal khusus Wi-Fi, dan Daftar Blokir Radio (lagu/artis).
- Android APK: **Share-to-Bre Music** dari Spotify/YouTube & Deep Link, **Scan Musik Lokal HP (`MediaStore`)**, App Shortcuts di ikon launcher, serta Widget layar utama dengan tombol Favorit & baris lirik aktif.
- Backend & Keandalan: Rate limiter ringan pada endpoint berat, `/api/health`, `/api/romanize`, `/api/sync/*`, `/api/room/*`, serta rangkaian unit & integration test otomatis (`npm test`).

## v1.1.0

### English
Native Android volume control, lock-screen seekbar, security hardening, and modular codebase refactor.

- Feature: native Android media volume control (`AudioManager.STREAM_MUSIC`) with slider modal, quick presets (0%–100%), mute toggle, quick-access buttons on Home & Now Playing, and direct sync with hardware volume buttons.
- Feature: Android notification / lock-screen seekbar now shows duration, playback position, and playback speed, and supports seeking directly from the lock screen.
- Fix: Crossfade no longer conflicts with Podcast episodes, A–B Loop, or rapid track switching; System PiP Play/Pause & artwork now work for offline tracks; faster playback state sync to lock screen.
- Fix: automatic translation of Podcast topic titles based on active UI language and full localization of toast notifications.
- Security: Android WebView origin guard (`isTrustedOrigin` on all `BreAndroidBridge` methods), cover URL validation (`safeCover`), shared playlist link & backup restore validation, plus SSRF/timeout protection & security headers on backend APIs.
- Internal: split monolithic files (`server.js`, `i18n.js`, `styles.css`, `MainActivity.kt`) into focused modules and added lazy-loaded language packs in `public/i18n/`.

### Bahasa Indonesia
Pengaturan volume Android native, seekbar lock-screen, peningkatan keamanan, dan pemecahan modul kode.

- Fitur: pengaturan volume Android native (`AudioManager.STREAM_MUSIC`) lengkap dengan modal slider, preset cepat (0%–100%), bisukan, tombol akses cepat di Beranda & Now Playing, serta sinkronisasi langsung dengan tombol volume fisik HP.
- Fitur: seekbar notifikasi / lock-screen Android kini menampilkan durasi, posisi, dan kecepatan pemutaran, serta mendukung geser posisi (seek) langsung dari layar kunci.
- Perbaikan: Crossfade tidak lagi bentrok dengan episode Podcast, A–B Loop, atau perpindahan lagu cepat; tombol Play/Pause dan cover di System PiP kini berfungsi untuk lagu offline; sinkronisasi status pemutaran ke lock-screen lebih cepat.
- Perbaikan: terjemahan otomatis judul topik Podcast sesuai bahasa aktif dan lokalisasi seluruh pesan toast.
- Keamanan: pembatasan origin WebView Android (`isTrustedOrigin` pada seluruh metode `BreAndroidBridge`), validasi URL cover (`safeCover`), validasi tautan playlist bagikan & restore backup, serta proteksi SSRF/timeout & header keamanan pada API backend.
- Internal: pemecahan file besar (`server.js`, `i18n.js`, `styles.css`, `MainActivity.kt`) menjadi modul-modul kecil dan lazy-loading file bahasa di `public/i18n/`.

## v1.0.1

### English
Playlist queue fixes, screen-off playback reliability, update notifications, Driving Mode lyrics, and Podcast support.

- Fix: playing a song from custom playlists, Liked Songs, albums, or YouTube playlists now uses that playlist's tracks as the queue (instead of radio autoplay); Shuffle also shuffles strictly within the playlist.
- Fix: toggling autoplay or resuming a saved queue no longer overwrites/clears playlist tracks; long playlist queues (>80 tracks) restore at the correct position.
- Fix: music no longer pauses briefly when turning the phone screen off or on (active WebView, screen-off Wi-Fi lock, and faster playback recovery).
- Feature: Android update notifications when a new release is available, checked on app launch and periodically in the background.
- Feature: Driving Mode now displays lyrics (previous, current, and next lines, plus translation when enabled).
- Feature: Spotify-style Podcasts — Podcasts menu (browse by topic), Podcast & Episode search filters, show pages with episode lists, save shows to Library, -15s / +30s skip buttons, resume from last position, and playback speed control (without music radio or lyrics lookup).

### Bahasa Indonesia
Perbaikan antrian playlist, pemutaran saat layar mati, notifikasi update, lirik Driving Mode, dan dukungan podcast.

- Perbaikan: memutar lagu dari playlist buatan sendiri, Liked Songs, album, atau playlist YouTube kini memakai isi playlist itu sebagai antrian (bukan antrian radio). Shuffle juga hanya mengacak lagu di dalam playlist.
- Perbaikan: mengubah autoplay atau melanjutkan antrian tersimpan tidak lagi mengganti/menghapus lagu playlist; antrian playlist panjang (>80 lagu) tersimpan dengan posisi yang benar.
- Perbaikan: lagu tidak lagi terjeda sesaat saat layar HP dimatikan atau dinyalakan (WebView tetap aktif, kunci Wi-Fi saat layar mati, dan pemulihan pemutaran lebih cepat).
- Fitur: notifikasi update di Android saat rilis baru tersedia, diperiksa saat aplikasi dibuka dan berkala di latar belakang.
- Fitur: Driving Mode menampilkan lirik (baris sebelumnya, sekarang, berikutnya, plus terjemahan jika aktif).
- Fitur: Podcast ala Spotify — menu Podcast (jelajah per topik), filter pencarian Podcast & Episode, halaman acara dengan daftar episode, simpan acara ke Koleksi, tombol mundur 15 detik / maju 30 detik, lanjut dari posisi terakhir, dan pengaturan kecepatan. Episode tidak memakai radio musik maupun pencarian lirik.

## v1.0.0

### English
Initial release of Bre Music.

- Music streaming backed by YouTube Music catalog.
- Synced lyrics, lyrics translation, and 48-language UI support.
- Offline audio player (MP3/M4A/WAV/OGG/FLAC) and Spotify/YouTube playlist import.
- Dark & Light themes, Equalizer, Crossfade, A–B Loop, Driving Mode, and Android Home Screen Widget.

### Bahasa Indonesia
Rilis perdana Bre Music.

- Streaming musik berbasis katalog YouTube Music.
- Lirik sinkron, terjemahan lirik, dan dukungan 48 bahasa.
- Pemutar audio offline (MP3/M4A/WAV/OGG/FLAC) dan impor playlist Spotify/YouTube.
- Tema gelap & terang, Equalizer, Crossfade, A–B Loop, Driving Mode, dan Widget Android.
