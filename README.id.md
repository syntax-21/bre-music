<p align="center">
  <img src="public/logo-mark.png" alt="Bre Music" width="96" height="96" />
</p>

<h1 align="center">Bre Music</h1>

<p align="center">
  Pemutar musik web, PWA, dan wrapper Android (WebView) berbasis katalog YouTube Music tanpa login.
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>Bahasa Indonesia</strong>
</p>

<p align="center">
  <a href="https://bre-music.vercel.app">Demo Web</a> ·
  <a href="#menjalankan-lokal">Jalankan Lokal</a> ·
  <a href="#deploy-ke-vercel">Deploy Vercel</a> ·
  <a href="#build-android-apk">Build APK</a>
</p>

---

## Tentang Proyek

Bre Music menggunakan backend Express sebagai proxy ke InnerTube API YouTube Music, dan memutar audio di sisi klien lewat YouTube IFrame Player. Tidak ada sistem akun — koleksi, playlist, riwayat, lagu offline, cache lirik, dan pengaturan disimpan di perangkat (`localStorage` & `IndexedDB`) serta dapat dipindahkan antar perangkat lewat **Kode Sinkronisasi 6 Digit / QR** maupun file Backup/Restore JSON.

Proyek ini independen dan tidak berafiliasi dengan YouTube, Google, maupun Spotify.

---

## Fitur

### Pemutaran, Podcast & Audio
- Pemutaran streaming lewat YouTube IFrame dengan saklar **Audio / Video (MV)** tanpa memutus suara, kontrol antrian (*Play next*, *Add to queue*, *Simpan antrian jadi playlist*, *Shuffle*, *Repeat*, *SponsorBlock*), serta **Daftar Blokir Radio** (blokir lagu/artis dari autoplay).
- Kecepatan putar (`0.5×–2×`) **terpisah antara Musik dan Podcast**, **Mode Hemat Kuota**, dan opsi **Kualitas Maksimal hanya di Wi-Fi**.
- **Sleep Timer** lengkap: pilihan menit, **Akhir lagu ini**, efek **fade-out halus 5 detik** sebelum jeda, serta badge hitung mundur langsung di Now Playing.
- Dukungan Podcast: halaman **Podcast** (`/api/podcasts`), filter pencarian *Podcast* & *Episode*, tombol lompat `-15d` / `+30d`, simpan posisi terakhir (`podpos`), lencana selesai (`poddone`), dan filter episode *Belum diputar*.
- Pemulihan otomatis saat stream berhenti (*watchdog* retry/skip saat *stalled* dan lanjut otomatis saat koneksi kembali).
- Crossfade antar lagu (`Off`, `3s`, `5s`, `8s`, `10s`; otomatis dilewati saat Podcast atau A–B Loop aktif), A–B Loop, Mode Berkendara (*Driving Mode* dengan *Wake Lock* dan tampilan lirik + terjemahan), *Audio Visualizer*, dan *Floating Widget / Picture-in-Picture*.
- **Equalizer 5-Band Custom**, 7 preset, *Bass Boost*, **Virtualizer 3D**, **Loudness Boost**, profil otomatis **Speaker vs Headset/Bluetooth** (DSP hardware Android + Web Audio API untuk lagu offline di browser), serta menu Volume dalam aplikasi (mengatur `STREAM_MUSIC` Android langsung dan sinkron dengan tombol volume fisik).
- **Pemilih Negara/Wilayah Charts & Katalog (`gl`)** untuk menjelajahi tangga lagu dan beranda berbagai negara (Indonesia, Global, Jepang, Korea, AS, Malaysia, dll.).
- Unduh MP3 melalui layanan konverter pihak ketiga (`/api/download-start`).

### Lirik & Bahasa
- Pencarian lirik sinkron (LRC) dan teks biasa dari beberapa sumber: YouTube Music, LRCLIB, NetEase, KuGou, dan lyrics.ovh (dengan normalisasi judul via Deezer), tersimpan di **cache IndexedDB** agar cepat dimuat ulang dan bisa dibaca saat offline.
- **Romanisasi / Transliterasi Lirik** (`Aa` — Romaji, Hangul Latin, Pinyin, Arab, dll.), impor file `.lrc` lokal untuk lagu offline, pengaturan *offset* timing (`-0.5s` / `+0.5s`), mode karaoke, pencarian lirik manual, dan ekspor gambar kartu lirik (`1080×1350` PNG).
- Terjemahan UI dan lirik untuk **48 bahasa**: 8 preset terjemahan manual (`en` bawaan + lazy-load `public/i18n/{id,ms,ja,ko,zh-CN,es,ar}.json`) dan 40 bahasa lainnya diterjemahkan otomatis dari bahasa Inggris lalu disimpan di cache lokal. Bahasa yang tidak didukung langsung oleh YouTube Music (seperti `jw` dan `su`) otomatis memakai fallback `hl=id` sambil melokalisasi judul rak.
- Dukungan arah teks RTL (`ar`, `he`, `fa`, `ur`).

### Koleksi, Personalisasi, Sosial & Mode Offline Sejati
- **Mode Offline Sejati:** Service Worker *Network-First with Cache Fallback* (`public/sw.js`) dan fallback cache WebView Android membuat aplikasi tetap bisa dibuka tanpa sinyal untuk memutar audio lokal di `IndexedDB` (`MP3`, `M4A`, `WAV`, `OGG`, `FLAC` + pembacaan tag ID3v2 & sampul).
- **Pencarian Suara (Voice Search)**, pencarian & sortir di dalam Playlist/Favorit/Offline, hapus duplikat otomatis, serta gesture geser baris lagu di mobile (geser kanan = *Play Next*, geser kiri = *Favorit*).
- **Tema & Pengaturan Terpusat (`#/settings`):** Tema Gelap (ramah AMOLED) dan Terang, pemilih warna aksen termasuk **Dinamis mengikuti sampul lagu**, pemilih wilayah Charts & katalog beranda, informasi penyimpanan `IndexedDB`, dan status koneksi.
- **Sinkronisasi Perangkat & Dengar Bareng (Tanpa Akun):** Transfer koleksi & pengaturan antar perangkat lewat **Kode 6 Digit & QR Code** (sekali pakai, berlaku 10 menit), serta **Listening Room / Dengar Bareng** sinkron waktu nyata dengan antrian tamu bersama.
- Impor link publik Spotify (`playlist`, `album`, `track`) dan YouTube/YouTube Music, playlist lokal dengan ganti sampul & tautan berbagi (`#/sharepl/...`), statistik putar per periode (**7 Hari / 30 Hari / Semua Waktu** + jam favorit + ekspor **Bre Recap / Bre Wrapped** PNG), serta Backup/Restore JSON v3.

### Android APK (`v1.2.1`)
- Wrapper WebView Kotlin (`com.bremusic.app`, `minSdk 24`, `targetSdk 35`) dengan pemutaran latar belakang (`WakeLock` + `WifiLock` + pemulihan layar mati), notifikasi media (`MediaSessionCompat`) lengkap dengan durasi, kecepatan putar & seek bar lock screen, penanganan AudioFocus bawaan WebView Chromium, serta *auto-pause* saat headset/Bluetooth terputus.
- **Share-to-Bre Music (`ACTION_SEND`) & Deep Link (`ACTION_VIEW`):** bagikan tautan Spotify/YouTube langsung ke Bre Music untuk langsung memutar atau mengimpor playlist.
- **Scan Musik Lokal HP (`MediaStore`):** pindai dan impor massal lagu MP3/FLAC di penyimpanan perangkat ke tab Offline (izin penyimpanan diminta hanya saat tombol ditekan).
- **Widget Layar Utama & App Shortcuts:** widget diperbarui dengan tombol Favorit (♥) dan baris lirik aktif, plus pintasan tekan lama ikon launcher (*Cari Lagu*, *Lagu Disukai*, *Lagu Offline*, *Podcast*).
- Pengaturan volume media Android native (`AudioManager.STREAM_MUSIC`), pergantian otomatis profil EQ **Speaker vs Headset/Bluetooth** (`AudioDeviceCallback`), dan pengamanan origin `isTrustedOrigin()` pada seluruh 20 metode `BreAndroidBridge`.
- Tema Gelap dan Terang tersinkronisasi dengan *status bar* & *navigation bar* Android, pembaruan otomatis dari GitHub Releases (`AppUpdater` + `UpdateNotifier`), serta opsional pelaporan perangkat ke Turso + notifikasi Telegram.

---

## Menjalankan Lokal

Membutuhkan Node.js 18+ (disarankan Node.js 20).

```bash
git clone <url-repo>
cd bre-music
npm install
npm test
npm start
```

Buka `http://localhost:3000`.

---

## Deploy ke Vercel

```bash
npm i -g vercel
vercel login
vercel --prod
```

Atau hubungkan repositori langsung dari dashboard Vercel.

### Environment Variables (Opsional)

Atur di **Vercel → Project → Settings → Environment Variables** lalu redeploy:

| Variabel | Keterangan |
| --- | --- |
| `TURSO_DATABASE_URL` | URL database Turso (`libsql://...`) untuk data perangkat Android, Sinkronisasi Perangkat, dan Listening Room |
| `TURSO_AUTH_TOKEN` | Token Read & Write database Turso |
| `TELEGRAM_BOT_TOKEN` | Token bot dari `@BotFather` untuk notifikasi install baru & update |
| `TELEGRAM_CHAT_ID` | ID chat pribadi atau grup tujuan notifikasi |
| `TELEGRAM_THREAD_ID` | ID topic jika mengirim ke grup forum Telegram |
| `ADMIN_SECRET` | Kunci akses endpoint `/api/admin/devices` |
| `LOADER_API_KEY` | API key bila layanan konverter MP3 memerlukannya |

Jika `TURSO_*` dan `ADMIN_SECRET` sudah diisi, rekap perangkat dapat dibuka di:
- HTML: `https://<domain>/api/admin/devices?key=<ADMIN_SECRET>&view=html`
- JSON: `https://<domain>/api/admin/devices?key=<ADMIN_SECRET>`

---

## Build Android APK

Source Android berada di direktori `android/`.

### Via GitHub Actions

Workflow [`.github/workflows/build-apk.yml`](.github/workflows/build-apk.yml) berjalan saat ada push ke `main` pada folder `android/`, `CHANGELOG.md`, atau file workflow-nya (atau dijalankan manual lewat tab **Actions**) lalu mempublikasikan APK ke **GitHub Releases** sesuai `versionName` di `android/app/build.gradle.kts`.

Agar setiap update APK bisa langsung menimpa versi lama tanpa perlu hapus aplikasi terlebih dahulu, gunakan keystore rilis tetap:

1. Buat keystore (cukup sekali):
   ```bash
   keytool -genkey -v -keystore bremusic-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias bremusic
   ```
2. Encode ke Base64 (PowerShell):
   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("bremusic-release.jks")) | Set-Clipboard
   ```
3. Simpan 4 secret berikut di **GitHub → Settings → Secrets and variables → Actions**:
   - `ANDROID_KEYSTORE_BASE64`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`

Jika 4 secret tersebut tidak diisi, workflow akan membangun Debug APK dengan cache `~/.android/debug.keystore` (cache GitHub Actions dapat kedaluwarsa jika lama tidak dipakai, sehingga keystore rilis tetap lebih disarankan).

### Via Android Studio

1. Buka folder `android/` di Android Studio dan tunggu Gradle sync.
2. Sesuaikan `BASE_URL` di `android/app/build.gradle.kts` jika menggunakan domain sendiri.
3. Jalankan **Build → Generate Signed App Bundle / APK** atau **Build APK(s)**.

---

## Pintasan Keyboard (Desktop)

| Tombol | Fungsi |
| --- | --- |
| `Space` | Play / Pause |
| `Shift` + `→` | Lagu berikutnya |
| `Shift` + `←` | Lagu sebelumnya |
| `Esc` | Tutup Driving Mode / Modal / Now Playing |
| `L` | Ganti tema Gelap / Terang |
| `M` | Mute / Unmute |
| `P` | Buka / Tutup Widget Mengambang |

---

## Endpoint API (`server.js` + `lib/`)

| Endpoint | Metode | Deskripsi |
| --- | --- | --- |
| `/api/home`, `/api/charts`, `/api/moods`, `/api/podcasts` | `GET` | Katalog beranda, tangga lagu, mood/genre, dan topik podcast (`?hl=`, `?gl=`) |
| `/api/search`, `/api/suggest` | `GET` | Pencarian & saran kata kunci (`?q=`, `?filter=`, `?hl=`, `?gl=`) |
| `/api/next`, `/api/related`, `/api/browse` | `GET` | Antrian radio, rekomendasi terkait, detail album/artis/playlist (`?hl=`, `?gl=`) |
| `/api/lyrics` | `GET` | Pengambilan lirik sinkron & teks biasa multi-sumber |
| `/api/translate`, `/api/romanize` | `POST` | Terjemahan teks/lirik dan romanisasi/transliterasi aksara (dengan rate-limit) |
| `/api/sync/push`, `/api/sync/pull/:code` | `POST` / `GET` | Transfer sinkronisasi antar perangkat dengan kode 6 digit sekali pakai (TTL 10 menit) |
| `/api/room/create`, `/api/room/:code`, `/api/room/:code/state`, `/api/room/:code/queue` | `POST` / `GET` | Pembuatan Listening Room (Dengar Bareng), polling sinkron, kontrol host, dan antrian tamu |
| `/api/spotify-import` | `GET` | Membaca metadata publik Spotify dan mencocokkan track ke YouTube Music (dengan rate-limit) |
| `/api/sponsorblock` | `GET` | Daftar segmen non-musik untuk auto-skip |
| `/api/download-start`, `/api/download-progress` | `GET` | Memulai & memantau konversi MP3 |
| `/api/thumb`, `/api/resolve` | `GET` | Proxy gambar cover (domain Google/YT) & parser link YT/Spotify/Bre Music |
| `/api/health` | `GET` | Status kesehatan koneksi server |
| `/api/device-register` | `POST` | Mencatat perangkat Android ke Turso dan mengirim notifikasi Telegram |
| `/api/admin/devices` | `GET` | Rekap perangkat Android (JSON / `?view=html`, memerlukan `ADMIN_SECRET`) |

---

## Struktur Proyek

```text
bre-music/
├── lib/
│   ├── utils.js
│   ├── ytm.js
│   ├── media.js
│   ├── lyrics.js
│   ├── translate.js
│   ├── social.js
│   └── devices.js
├── public/
│   ├── index.html
│   ├── app.js
│   ├── manifest.webmanifest
│   ├── sw.js
│   ├── css/
│   │   ├── base.css
│   │   ├── views.css
│   │   ├── player.css
│   │   ├── modals.css
│   │   └── responsive.css
│   ├── i18n/
│   │   └── {id,ms,ja,ko,zh-CN,es,ar}.json
│   └── js/
│       ├── core.js
│       ├── i18n.js
│       ├── library.js
│       ├── player.js
│       ├── lyrics.js
│       ├── ui.js
│       ├── router.js
│       ├── features.js
│       ├── modals.js
│       ├── widgets.js
│       └── views/
│           ├── home.js
│           ├── search.js
│           ├── library.js
│           ├── import-backup.js
│           └── settings.js
├── android/
│   └── app/
│       ├── build.gradle.kts
│       └── src/main/
│           ├── AndroidManifest.xml
│           ├── java/com/bremusic/app/
│           │   ├── MainActivity.kt
│           │   ├── AppUpdater.kt
│           │   ├── UpdateNotifier.kt
│           │   ├── DeviceRegistrar.kt
│           │   ├── AudioEffectsController.kt
│           │   ├── LocalAudioScanner.kt
│           │   ├── FileSaver.kt
│           │   ├── BackgroundWebView.kt
│           │   ├── MusicPlaybackService.kt
│           │   └── BreMusicWidgetProvider.kt
│           └── res/
├── test/
│   └── unit.test.js
├── .github/workflows/
│   ├── ci.yml
│   └── build-apk.yml
├── api/index.js
├── server.js
├── vercel.json
├── package.json
├── CHANGELOG.md
├── README.md
└── README.id.md
```

---

## Catatan & Keterbatasan

- **Ketergantungan pihak ketiga:** katalog dan pemutaran bergantung pada YouTube Music / YouTube IFrame; impor Spotify bergantung pada halaman embed publik Spotify; unduh MP3 bergantung pada ketersediaan konverter eksternal (`loader.to`).
- **Akurasi lirik:** lagu cover, live, remix, atau rilisan lokal jarang tersedia di database lirik publik sehingga mungkin perlu dicari manual di tab Lirik.
- **APK di luar Play Store:** pemasangan APK sideload di Android tetap dapat menampilkan peringatan Google Play Protect meskipun sudah ditandatangani dengan keystore rilis. Jika ingin menghindari pemasangan APK, aplikasi bisa dipasang sebagai PWA langsung dari browser.
- **Data lokal:** karena tidak memakai akun, menghapus data browser atau uninstall aplikasi akan menghapus playlist/riwayat lokal kecuali sudah dipindahkan lewat **Sinkronisasi Perangkat (Kode 6 Digit / QR)** atau dicadangkan lewat file Backup JSON.
- **Prasyarat Mode Offline Sejati:** aplikasi perlu dibuka minimal sekali saat terhubung internet agar Service Worker / WebView menyimpan cache antarmuka. Saat offline, hanya lagu lokal yang sudah diimpor ke tab Offline (`IndexedDB`) yang dapat diputar; streaming YouTube tetap memerlukan koneksi internet.

---

## Lisensi

Bebas digunakan dan dimodifikasi sesuai kebutuhan.
