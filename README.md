<p align="center">
  <img src="public/logo-mark.png" alt="Bre Music" width="108" height="108" />
</p>

<h1 align="center">Bre Music</h1>

<p align="center">
  <strong>Pemutar musik Web, PWA & Android APK gratis</strong> bergaya Spotify dengan katalog <a href="https://music.youtube.com">YouTube Music</a> — tanpa akun, mendukung 48 bahasa, terjemahan lirik, dan pemutaran latar belakang.
</p>

<p align="center">
  <a href="https://bre-music.vercel.app"><strong>Buka Bre Music (Web)</strong></a>
  ·
  <a href="#build-aplikasi-android-apk"><strong>Build Android APK</strong></a>
  ·
  <a href="#menjalankan-di-lokal"><strong>Jalankan Lokal</strong></a>
  ·
  <a href="#deploy-ke-vercel"><strong>Deploy ke Vercel</strong></a>
</p>

---

## Ringkasan

**Bre Music** adalah pemutar musik modern lintas platform (browser desktop, mobile PWA, dan aplikasi Android APK) tanpa login atau registrasi. Seluruh koleksi pribadi (favorit, playlist lokal, riwayat, statistik, tema, preferensi bahasa) tersimpan aman di perangkatmu dan bisa dipindahkan kapan saja lewat **Backup / Restore JSON**.

> **Catatan:** Audio diputar melalui YouTube IFrame resmi. Bre Music adalah proyek independen dan tidak berafiliasi dengan YouTube, Google, maupun Spotify.

---

## Fitur Utama

### 1. Multi-Bahasa (48 Bahasa Dunia & Daerah)
- Mendukung **48 bahasa** termasuk Bahasa Indonesia, English, Bahasa Melayu, Basa Jawa, Basa Sunda, 日本語, 한국어, 中文 (简体/繁體), العربية, हिन्दी, ไทย, Tiếng Việt, Tagalog, Español, Français, Deutsch, Português, Italiano, Русский, Türkçe, dan lainnya.
- Mendukung layout **RTL** otomatis untuk bahasa Arab, Ibrani, Persia, dan Urdu.
- Tombol pemilih bahasa tersedia langsung di **topbar** (Desktop) maupun di sudut kanan atas **Home** (Smartphone/APK) lengkap dengan kotak pencarian bahasa.
- Rak katalog YouTube Music (Home, Charts, Moods, Search) ikut menyesuaikan bahasa yang dipilih (`?hl=`).

### 2. Lirik Sinkron, Mode Karaoke & Terjemahan Lirik
- Pengambilan lirik otomatis multi-sumber (**YouTube Music**, **LRCLIB**, **NetEase**, **Textyl**, **lyrics.ovh**).
- Lirik sinkron mengikuti detik lagu — ketuk baris mana saja untuk langsung loncat ke bagian tersebut.
- **Mode Karaoke** untuk tampilan teks besar.
- **Terjemahan Lirik 48 Bahasa:** pilih bahasa terjemahan langsung dari tab **Lirik** (`Terjemahkan` / `Asli (Matikan)`). Hasil terjemahan tampil rapi tepat di bawah setiap baris lirik asli (baik lirik sinkron maupun teks biasa) dan tetap aktif otomatis saat pindah ke lagu berikutnya.

### 3. Pemutar Stabil & Anti-Macet
- **Kualitas Adaptif Default:** pemutar menggunakan kualitas adaptif ringan agar audio tetap lancar di jaringan seluler tanpa terjebak buffering video berat. Opsi **Quality Max** tetap tersedia di menu `⋮` bila ingin bitrate maksimum.
- **Watchdog Auto-Recovery:**
  - Otomatis melakukan *nudge* (`seekTo` + `play`) jika buffering/waktu lagu macet **7 detik**.
  - Otomatis memuat ulang stream di detik terakhir jika macet **14,5 detik**.
  - Otomatis melewati track jika tetap tidak merespons di **25 detik** saat online.
  - Otomatis melanjutkan lagu saat terjadi pause tak terduga atau ketika koneksi internet sempat terputus lalu kembali online.
- **Kontrol Lengkap:** Shuffle, Repeat (mati / semua / satu), kecepatan `0.5×–2×`, *Preview* lagu tanpa memutus lagu yang sedang jalan, *Play next* / *Add to queue*, *SponsorBlock* (auto-skip intro/sponsor), *Sleep timer*, *Floating Widget* / *Picture-in-Picture*, *Share*, dan *Download MP3*.

### 4. Pengalaman Smartphone & Aplikasi Android (APK)
- **Navigasi Mobile Responsif:** bottom navigation bar (`Home`, `Search`, `Charts`, `Your Library`) tetap dapat diklik langsung bahkan saat layar *Now Playing* sedang terbuka.
- **Keyboard Instan di Search:** mengetuk tab **Search** atau area kotak pencarian langsung memfokuskan input dan membuka keyboard di semua smartphone.
- **Native Android WebView (`android/`):**
  - Mendukung **Android 7.0 – Android 15** (`minSdk 24` – `targetSdk 35`) serta semua arsitektur HP & emulator (`ARM64`, `x86`, `x86_64`).
  - **Background Playback:** *Foreground Service* + `BackgroundWebView` menjaga audio tetap berjalan saat layar HP mati atau pindah aplikasi, lengkap dengan notifikasi judul lagu & tombol **Tutup**.
  - **Download & Restore Native:** *Download MP3* dan *Backup JSON* langsung tersimpan ke folder `Downloads`, dan *Restore JSON* mendukung file picker Android.
  - **Tombol Back Pintar:** menutup modal / *Now Playing* terlebih dahulu, lalu riwayat halaman, sebelum memindahkan aplikasi ke latar belakang tanpa memutus musik.

### 5. Koleksi & Eksplorasi Tanpa Akun
| Menu | Fitur |
| --- | --- |
| **Home** | Sapaan waktu sesuai bahasa, *Recently played*, *Mix for you*, *Liked Songs*, playlist lokal, *Saved*, rak YouTube Music |
| **Search** | Saran ketik otomatis, filter (*All, Songs, Videos, Albums, Artists, Playlists*), *Top result*, riwayat pencarian, *Browse all* mood & genre |
| **Charts** | Tangga lagu, playlist genre, artis teratas |
| **Your Library** | Tab *Playlists*, *Favorites*, *Saved*, *History*, *Stats*, buat/ubah/urutkan playlist, import dari tautan YouTube Music, serta *Backup / Restore JSON* (termasuk tema, volume, bahasa, & bahasa terjemahan lirik) |

---

## Pintasan Keyboard (Desktop)

| Tombol | Aksi |
| --- | --- |
| `Space` | Play / Pause |
| `Shift` + `→` | Lagu berikutnya |
| `Shift` + `←` | Lagu sebelumnya |
| `Esc` | Tutup *Now Playing* |
| `L` | Ganti tema Gelap / Terang |
| `M` | Mute / Unmute |
| `P` | Buka / Tutup Widget Mengambang |

---

## Menjalankan di Lokal

Membutuhkan [Node.js](https://nodejs.org) **18+** (disarankan Node.js 20).

```bash
git clone <url-repo-bre-music>
cd bre-music
npm install
npm start
```

Lalu buka **http://localhost:3000** di browser.

---

## Deploy ke Vercel

Proyek ini sudah dikonfigurasi untuk Vercel melalui `vercel.json` dan `api/index.js`.

```bash
npm i -g vercel
cd bre-music
vercel login
vercel --prod
```

Atau lewat dashboard Vercel: **Add New Project → Import Git Repository → pilih repo Bre Music → Deploy**.

> *(Opsional)* Jika layanan konverter download memerlukan API key, tambahkan environment variable `LOADER_API_KEY` di pengaturan proyek Vercel.

---

## Build Aplikasi Android (APK)

Proyek Android Studio WebView berada di folder `android/` dengan `applicationId = com.bremusic.app` dan diarahkan ke `https://bre-music.vercel.app/`.

### Cara 1 — Otomatis lewat GitHub Actions *(Tanpa Install Android Studio)*
1. Push kode ke branch `main` (atau buka tab **Actions → Build Android APK → Run workflow**).
2. Tunggu build selesai (~2–3 menit).
3. Buka hasil run → bagian **Artifacts** → unduh **`BreMusic-APK`**.
4. Ekstrak file `.zip` lalu install **`BreMusic-debug.apk`** di HP Android atau emulator (BlueStacks, LDPlayer, MuMu, AVD, dll.).

### Cara 2 — Manual lewat Android Studio
1. Buka **Android Studio → Open** → pilih folder `android/`.
2. Tunggu **Gradle Sync** selesai.
3. *(Opsional)* Ganti nilai `BASE_URL` di `android/app/build.gradle.kts` jika menggunakan domain sendiri.
4. Klik **Build → Build Bundle(s) / APK(s) → Build APK(s)** (atau **Generate Signed App Bundle / APK** untuk versi rilis).

---

## Endpoint Backend API (`server.js`)

| Endpoint | Metode | Fungsi |
| --- | --- | --- |
| `/api/home`, `/api/charts`, `/api/moods` | `GET` | Katalog beranda, tangga lagu, dan mood/genre (mendukung `?hl=`) |
| `/api/search`, `/api/suggest` | `GET` | Pencarian katalog & saran otomatis (mendukung `?hl=` dan `?filter=`) |
| `/api/next`, `/api/related`, `/api/browse` | `GET` | Antrian radio, rekomendasi terkait, halaman album/artis/playlist |
| `/api/lyrics` | `GET` | Pengambilan lirik sinkron & teks biasa multi-sumber |
| `/api/translate` | `POST` | Terjemahan lirik & UI ke 48 bahasa dengan deduplikasi & cache |
| `/api/sponsorblock` | `GET` | Segmen intro/sponsor untuk auto-skip |
| `/api/download-start`, `/api/download-progress` | `GET` | Konversi & unduh MP3 |
| `/api/thumb`, `/api/resolve` | `GET` | Proxy cover album (CORS-safe) & resolver link YouTube Music |

---

## Struktur Proyek

```text
bre-music/
├── public/                                  # Frontend SPA + PWA (HTML, CSS, JS, icon)
│   ├── index.html                           # Markup utama, SVG sprite & PWA meta
│   ├── app.js                               # SPA router, player + stall watchdog, i18n, lirik
│   ├── styles.css                           # Tema gelap/terang & layout responsif mobile/desktop
│   ├── manifest.webmanifest                 # Konfigurasi PWA Bre Music
│   ├── sw.js                                # Service worker ringan (network pass-through)
│   └── icon-512.png / logo-mark.png / ...   # Set lengkap ikon Bre Music (32px–512px)
├── android/                                 # Proyek APK Android Studio WebView (Kotlin)
│   ├── build.gradle.kts                     # Konfigurasi Gradle proyek
│   ├── settings.gradle.kts                  # Pengaturan modul & repositori
│   └── app/
│       ├── build.gradle.kts                 # Config APK (minSdk 24, targetSdk 35, BASE_URL)
│       └── src/main/
│           ├── AndroidManifest.xml          # Izin internet, notifikasi & foreground media service
│           ├── java/com/bremusic/app/
│           │   ├── MainActivity.kt          # WebView, download/blob bridge, IME & navigasi Back
│           │   ├── BackgroundWebView.kt     # Menjaga audio aktif saat layar mati/background
│           │   └── MusicPlaybackService.kt  # Foreground Service + notifikasi pemutaran
│           └── res/                         # Layout, tema, & ikon launcher semua kepadatan
├── .github/workflows/
│   ├── ci.yml                               # Static check JS & validasi JSON
│   └── build-apk.yml                        # Build & upload artifact BreMusic-APK otomatis
├── api/index.js                             # Entry serverless Vercel
├── server.js                                # Server Express API proxy
├── vercel.json                              # Konfigurasi routing & build Vercel
├── package.json                             # Metadata & dependensi (`bre-music`)
└── README.md
```

---

## Lisensi

**Gratis & bebas dipakai.** Silakan jalankan, modifikasi, bagikan, atau deploy ulang sesukamu.

---

<p align="center">
  <a href="https://bre-music.vercel.app"><strong>Bre Music</strong></a> · Pemutar Musik Web & Android Gratis
</p>
