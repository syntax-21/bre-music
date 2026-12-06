<p align="center">
  <img src="public/logo-mark.png" alt="Bre Music" width="108" height="108" />
</p>

<h1 align="center">Bre Music</h1>

<p align="center">
  <strong>Pemutar musik Web, PWA & Android APK gratis</strong> bergaya Spotify dengan katalog <a href="https://music.youtube.com">YouTube Music</a> — tanpa akun, 48 bahasa, terjemahan & kartu lirik, import Spotify, pemutar offline + ID3 cover, equalizer, crossfade, A–B loop, mode berkendara, widget layar utama Android, dan Signed Release APK.
</p>

<p align="center">
  <a href="https://bre-music.vercel.app"><strong>Buka Bre Music (Web / PWA)</strong></a>
  ·
  <a href="#build-aplikasi-android-apk"><strong>Build Android APK</strong></a>
  ·
  <a href="#menjalankan-di-lokal"><strong>Jalankan Lokal</strong></a>
  ·
  <a href="#deploy-ke-vercel"><strong>Deploy ke Vercel</strong></a>
</p>

---

## Ringkasan

**Bre Music** adalah pemutar musik modern lintas platform (browser desktop, mobile PWA tanpa peringatan Play Protect, dan aplikasi Android APK) tanpa login atau registrasi. Seluruh koleksi (favorit, playlist lokal + custom cover, lagu offline + cover ID3, riwayat, statistik Bre Wrapped, tema, preset equalizer, crossfade, offset lirik, dan bahasa) tersimpan di perangkatmu dan dapat dipindahkan kapan saja lewat **Backup / Restore JSON**.

> **Catatan:** Audio streaming diputar melalui YouTube IFrame resmi. Bre Music adalah proyek independen dan tidak berafiliasi dengan YouTube, Google, maupun Spotify.

---

## Fitur Utama

### 1. Multi-Bahasa (48 Bahasa Dunia & Daerah)
- Mendukung **48 bahasa** termasuk Bahasa Indonesia, English, Bahasa Melayu, Basa Jawa, Basa Sunda, 日本語, 한국어, 中文 (简体/繁體), العربية, हिन्दी, ไทย, Tiếng Việt, Tagalog, Español, Français, Deutsch, Português, Italiano, Русский, Türkçe, dan lainnya.
- Layout **RTL** otomatis untuk bahasa Arab, Ibrani, Persia, dan Urdu.
- Tombol pemilih bahasa tersedia langsung di **topbar** (Desktop) dan sudut kanan atas **Home** (Smartphone/APK) lengkap dengan pencarian bahasa, serta rak katalog YouTube Music ikut menyesuaikan (`?hl=`).

### 2. Lirik Sinkron, Terjemahan 48 Bahasa, Geser Timing & Share Lyrics Card
- **7 Strategi & Sumber Lirik:** YouTube Music (resolve otomatis via `videoId`/`browseId`), **LRCLIB**, **NetEase Cloud Music**, **KuGou Music**, **Textyl**, **lyrics.ovh**, serta **Deezer Canonical Resolver** untuk membersihkan judul OST/cover/remix panjang.
- **Geser Timing Lirik (`-0.5s` / `+0.5s` / Reset):** selaraskan lirik sinkron jika intro video sedikit berbeda — tersimpan otomatis per lagu.
- **Share Lyrics Card (ala Spotify):** pilih 1–5 baris lirik favorit di tab Lirik → dirender menjadi kartu estetik `1080×1350` PNG (gradien warna cover album + cover + terjemahan + badge Bre Music) siap diunduh atau dibagikan ke IG Story / WhatsApp Status.
- **Pencarian Lirik Manual:** kolom pencarian langsung di tab Lirik jika video non-resmi/remix tidak ketemu otomatis.
- **Mode Karaoke** + **Terjemahan Lirik 48 Bahasa** langsung di bawah setiap baris asli.

### 3. Pemutar Pro: Anti-Macet, Crossfade, A–B Loop, Equalizer, Visualizer & Mode Berkendara
- **Kualitas Adaptif + Watchdog Auto-Recovery:** streaming stabil di jaringan seluler, otomatis *nudge* di 7 detik, *reload stream* di 14,5 detik, *skip* aman di 25 detik, auto-resume saat ter-pause mendadak, dan otomatis lanjut ketika koneksi kembali online. Opsi **Quality Max** tetap tersedia di menu `⋮`.
- **Crossfade Antar Lagu (`Off / 3s / 5s / 8s / 10s`):** transisi *fade-out* dan *fade-in* halus antar lagu.
- **A–B Loop:** tandai detik awal (A) dan akhir (B) untuk mengulang bagian *reff*, solo instrumen, atau belajar lirik.
- **Equalizer & Bass Boost:** preset **Flat, Bass Boost, Pop, Rock, Jazz, Vocal, Electronic** + slider **Bass Boost (0–100%)** memakai DSP hardware Android native di APK.
- **Audio Visualizer:** gelombang spektrum langsung di cover *Now Playing* (real-time Web Audio FFT untuk lagu Offline + animasi adaptif warna cover untuk streaming).
- **Driving Mode (Mode Berkendara):** layar penuh kontras tinggi dengan tombol Prev / Play-Pause / Next ekstra besar + *Screen Wake Lock* agar aman dipakai saat berkendara.
- **Kontrol Lengkap:** Shuffle, Repeat, kecepatan `0.5×–2×`, *Preview* lagu, *Play next* / *Add to queue*, *SponsorBlock*, *Sleep timer*, *Floating Widget / PiP*, *Share*, dan *Download MP3*.

### 4. Library Pintar: Offline MP3 + ID3 Cover, Import Spotify, Custom Cover & Bre Wrapped
- **Tab Offline + Pembaca Tag ID3v2:** import file **MP3 / M4A / WAV / OGG / FLAC** di **Your Library → Offline** — otomatis membaca **judul, artis, album, dan cover art asli yang tertanam di MP3** lalu menyimpannya di IndexedDB untuk diputar tanpa internet.
- **Import Playlist dari Spotify & YouTube Music:** tempel link publik **Spotify** (`open.spotify.com/playlist|album|track/...`) maupun **YouTube Music / youtu.be** → otomatis dicocokkan ke katalog YouTube Music dan dibuatkan playlist lengkap dengan cover-nya.
- **Custom Cover & Share Playlist Link:** ganti sampul playlist lokal dari galeri dan bagikan playlist via tautan `#/sharepl/...` agar teman bisa langsung pratinjau, putar, & simpan dalam 1 tap.
- **Bre Wrapped (Kartu Statistik):** buat & unduh/bagikan kartu visual `1080×1350` PNG berisi total putar, total menit, Top 5 Artis, dan Top 5 Lagu dari **Library → Stats**.

### 5. Pengalaman Smartphone & Aplikasi Android Native (`v1.3.0`)
- **Gestur Mobile:** geser cover album **kiri/kanan** untuk Next/Prev, geser *Now Playing* ke **bawah** untuk minimize, **Pull-to-Refresh** di bagian atas halaman, dan anti pinch-zoom agar layar tetap stabil.
- **Kontrol Lock Screen & Headset/TWS:** `MediaSessionCompat` + `MediaStyle` Notification lengkap dengan cover album & tombol Previous / Play-Pause / Next / Tutup.
- **Auto-Pause Saat Headset / TWS Terputus:** otomatis mem-pause musik (`ACTION_AUDIO_BECOMING_NOISY`) saat kabel headset dicabut atau Bluetooth TWS terputus.
- **Home Screen Widget Android:** widget pemutar mini langsung di layar utama HP Android (cover, judul, artis, Previous / Play-Pause / Next).
- **In-App Check Update & Auto-Download APK dari GitHub:** aplikasi otomatis mengecek **GitHub Releases** saat dibuka (dan punya tombol manual **Cek Update** di Library & menu `⋮`). Jika ada versi lebih baru, pengguna cukup klik **Unduh & Pasang** → APK otomatis diunduh dengan progress bar langsung di dalam aplikasi dan membuka installer Android!
- **Install PWA 1-Tap** (`beforeinstallprompt`, 0 peringatan Play Protect).

---

## Pintasan Keyboard (Desktop)

| Tombol | Aksi |
| --- | --- |
| `Space` | Play / Pause |
| `Shift` + `→` | Lagu berikutnya |
| `Shift` + `←` | Lagu sebelumnya |
| `Esc` | Tutup Driving Mode / Modal / *Now Playing* |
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

```bash
npm i -g vercel
cd bre-music
vercel login
vercel --prod
```

Atau lewat dashboard Vercel: **Add New Project → Import Git Repository → pilih repo Bre Music → Deploy**.

> *(Opsional)* Tambahkan environment variable `LOADER_API_KEY` di Vercel bila layanan konverter MP3 memintanya.

---

## Build Aplikasi Android (APK) & Mengurangi Peringatan Play Protect

Proyek Android WebView berada di `android/` (`com.bremusic.app`, `minSdk 24` / Android 7.0 – `targetSdk 35` / Android 15, kompatibel HP Android & emulator `ARM64`/`x86`/`x86_64`).

### Cara 1 — Signed Release APK via GitHub Actions *(Direkomendasikan)*
Menggunakan **Signed Release APK** (`debuggable=false`, R8 minified, dan ditandatangani dengan *release keystore* tetap) jauh lebih ramah terhadap Google Play Protect dibanding APK debug.

1. **Buat 1 file Release Keystore tetap** (cukup sekali di PC yang punya JDK / `keytool`):
   ```bash
   keytool -genkey -v -keystore bremusic-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias bremusic
   ```
2. **Ubah file `.jks` ke Base64** (PowerShell Windows):
   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("bremusic-release.jks")) | Set-Clipboard
   ```
3. **Tambahkan 4 Secrets di GitHub** (*Settings → Secrets and variables → Actions → New repository secret*):
   - `ANDROID_KEYSTORE_BASE64` → hasil Base64 dari langkah 2
   - `ANDROID_KEYSTORE_PASSWORD` → password keystore
   - `ANDROID_KEY_ALIAS` → `bremusic`
   - `ANDROID_KEY_PASSWORD` → password key
4. **Push ke `main`** atau jalankan tab **Actions → Build Android APK → Run workflow**.
   - Jika 4 secrets terisi → otomatis membangun **`BreMusic-Release-APK`** (`BreMusic-release.apk`).
   - Jika secrets belum diisi → otomatis fallback membangun **`BreMusic-Debug-APK`** (`BreMusic-debug.apk`).
   - Workflow juga otomatis mempublikasikan APK ke **GitHub Releases** (`v<versionName>`) dan menanamkan URL repo GitHub kamu ke APK, sehingga fitur **Cek Update & Unduh Otomatis** di dalam aplikasi Android langsung bekerja setiap kali kamu menaikkan `versionName` di `android/app/build.gradle.kts`!

> **Alternatif 0 Peringatan Play Protect:** buka **[bre-music.vercel.app](https://bre-music.vercel.app)** di Chrome / Brave Android lalu klik tombol **App / Install** (atau menu **⋮ → Install app**).

### Cara 2 — Manual via Android Studio
1. Buka **Android Studio → Open** → pilih folder `android/`.
2. Tunggu **Gradle Sync** selesai.
3. *(Opsional)* Ubah `BASE_URL` atau `UPDATE_CHECK_URL` di `android/app/build.gradle.kts`.
4. Pilih **Build → Generate Signed App Bundle / APK** (untuk Release) atau **Build APK(s)** (untuk Debug).

---

## Endpoint Backend API (`server.js`)

| Endpoint | Metode | Fungsi |
| --- | --- | --- |
| `/api/home`, `/api/charts`, `/api/moods` | `GET` | Katalog beranda, tangga lagu, mood/genre (mendukung `?hl=`) |
| `/api/search`, `/api/suggest` | `GET` | Pencarian katalog & saran otomatis (mendukung `?hl=` & `?filter=`) |
| `/api/next`, `/api/related`, `/api/browse` | `GET` | Antrian radio, rekomendasi terkait, halaman album/artis/playlist |
| `/api/lyrics` | `GET` | Lirik sinkron & teks biasa (YTM, LRCLIB, NetEase, KuGou, Textyl, OVH, Deezer) |
| `/api/translate` | `POST` | Terjemahan lirik & UI ke 48 bahasa dengan deduplikasi & cache |
| `/api/spotify-import` | `GET` | Import playlist/album/lagu publik Spotify & pencocokan ke YouTube Music |
| `/api/sponsorblock` | `GET` | Segmen intro/sponsor untuk auto-skip |
| `/api/download-start`, `/api/download-progress` | `GET` | Konversi & unduh MP3 |
| `/api/thumb`, `/api/resolve` | `GET` | Proxy cover album (CORS-safe) & resolver link YouTube Music / YouTube / Spotify |

---

## Struktur Proyek

```text
bre-music/
├── public/                                  # Frontend SPA + PWA (HTML, CSS, JS, icon)
│   ├── index.html                           # Markup, Driving Mode, Visualizer, PWA & <audio>
│   ├── app.js                               # SPA, YTM + Offline + ID3, EQ, Crossfade, A-B, Cards
│   ├── styles.css                           # Tema gelap/terang, responsif & animasi mobile
│   ├── manifest.webmanifest                 # Konfigurasi PWA Bre Music
│   ├── sw.js                                # Service worker ringan (network pass-through)
│   └── icon-512.png / logo-mark.png / ...   # Set lengkap ikon Bre Music (32px–512px)
├── android/                                 # Proyek APK Android Studio WebView (Kotlin)
│   ├── build.gradle.kts                     # Konfigurasi Gradle proyek
│   ├── settings.gradle.kts                  # Pengaturan modul & repositori
│   └── app/
│       ├── build.gradle.kts                 # Config APK (v1.3.0, minSdk 24, targetSdk 35, Auto-Update)
│       └── src/main/
│           ├── AndroidManifest.xml          # Izin, FileProvider, Foreground Service & Home Widget
│           ├── java/com/bremusic/app/
│           │   ├── MainActivity.kt          # WebView, EQ, Media bridge, IME & In-App APK Updater
│           │   ├── BackgroundWebView.kt     # Menjaga audio aktif saat layar mati/background
│           │   ├── MusicPlaybackService.kt  # Foreground Service, MediaSession & TWS noisy auto-pause
│           │   └── BreMusicWidgetProvider.kt# Home Screen Widget Android (4×1 resizable)
│           └── res/                         # Layout, widget, file_paths, ikon media, & mipmap
├── .github/workflows/
│   ├── ci.yml                               # Static check JS & validasi JSON
│   └── build-apk.yml                        # Auto-build APK & publish ke GitHub Releases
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
  <a href="https://bre-music.vercel.app"><strong>Bre Music</strong></a> · Pemutar Musik Web, PWA & Android Gratis
</p>
