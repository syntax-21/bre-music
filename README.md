<p align="center">
  <img src="public/logo-mark.png" alt="Bre Music" width="96" height="96" />
</p>

# Bre Music

**Pemutar musik web & Android gratis** bergaya Spotify, katalog [YouTube Music](https://music.youtube.com). Tanpa akun.

- **Website:** [bre-music.vercel.app](https://bre-music.vercel.app)

Project **Bre Music** ini **gratis** dan **bebas dipakai**. Fork, ubah, deploy sendiri, atau bagikan — silakan.

---

## Tentang

Bre Music adalah pemutar musik di browser. Cari lagu, buka album dan artis, buat playlist, lihat lirik, atur antrian — semuanya tanpa daftar akun.

Library (favorit, playlist, riwayat, statistik) tersimpan di perangkatmu. Audio diputar lewat pemutar resmi YouTube.

Tidak berafiliasi dengan YouTube, Google, atau Spotify.

---

## Cara memakai website

1. Buka **[bre-music.vercel.app](https://bre-music.vercel.app)** (atau install APK Android-nya)
2. Cari lagu, atau pilih dari Home / Charts / Browse all
3. Lagu pertama langsung play. Kalau klik lagu lain, Now Playing menampilkan lagu baru — tekan **Play** untuk mengganti putaran
4. Ikon hati = favorit. **Playlist** = simpan ke folder. Di halaman album/artis, **Save** masuk tab Saved
5. Pindah HP? Library → **Backup**, di perangkat baru **Restore**
6. Ganti bahasa lewat ikon bola dunia (pojok kanan atas di desktop atau di halaman Home pada HP)

### Desktop / PC

Di laptop atau komputer, Bre Music langsung siap. Buka situsnya, pilih lagu, dan putar — tidak perlu pengaturan tambahan.

### Putar di latar belakang (Android)

Musik tetap jalan saat layar terkunci atau pindah aplikasi:

- **Via APK Bre Music:** sudah dilengkapi *Foreground Service* & custom WebView agar audio tetap berlanjut di latar belakang dan notifikasi kontrol aktif.
- **Via Browser:** buka [bre-music.vercel.app](https://bre-music.vercel.app) di **[Brave Browser](https://play.google.com/store/apps/details?id=com.brave.browser)** — putar lagu, lalu keluar dari tab atau kunci HP. Di Chrome, aktifkan **⋮ → Situs desktop** jika ingin hasil serupa.

---

## Fitur

### Home
- Sapaan sesuai waktu dan tanggal
- Recently played
- Mix for you — rekomendasi dari favorit & riwayat
- Liked songs, playlist lokal, item Saved
- Rak YouTube Music
- Carousel geser; di desktop ada panah

### Search
- Saran otomatis saat mengetik
- Filter: All, Songs, Videos, Albums, Artists, Playlists
- Top result sebagai kartu besar
- Hasil dikelompokkan (lagu, album, artis, playlist)
- Riwayat pencarian
- Browse all — mood & genre

### Charts
- Tangga lagu, playlist genre, artis teratas

### Library
Tanpa login, tersimpan di perangkat ini.

| Tab | Isi |
| --- | --- |
| Playlists | Playlist buatanmu + kartu Liked Songs |
| Favorites | Lagu yang di-heart, Play all / Shuffle |
| Saved | Album, playlist, artis yang di-Save |
| History | Yang baru diputar |
| Stats | Total putar, menit, top artis, lagu terbanyak |

- New playlist
- Import dari link YouTube Music (playlist, album, artis, lagu)
- Backup / Restore file JSON
- Rename, hapus, urutkan lagu (panah atau drag di desktop)

### Player
- Streaming YouTube IFrame (audio adaptif YouTube Music — tidak mudah macet di jaringan seluler)
- Auto-recovery pemutaran otomatis saat buffering tersendat, ter-pause sendiri, atau koneksi terputus lalu kembali online
- Quality di menu ⋮ — bisa dinaikkan ke YouTube max
- Preview lagu lain tanpa memutus yang sedang play
- Shuffle & Repeat (mati / semua / satu)
- Kecepatan 0.5×–2×
- Antrian: Your queue dulu, lalu radio. Tersimpan saat refresh
- Play next / Add to queue
- Related: lagu, album, playlist, artis
- Lirik sinkron — tap baris untuk loncat, mode Karaoke, dan **terjemahan lirik ke 48 bahasa** langsung di bawah baris asli
- **Multi-bahasa (48 bahasa dunia & daerah)** — termasuk Indonesia, Inggris, Melayu, Jawa, Sunda, Jepang, Korea, Mandarin, Arab (RTL), dan lainnya
- Share (menu HP atau salin tautan)
- Download MP3
- SponsorBlock — skip intro/sponsor (bisa dimatikan)
- Sleep timer
- Widget mengambang + Picture-in-Picture
- Mode gelap / terang
- Nama artis bisa diklik ke halaman artis

### Pintasan keyboard

| Tombol | Aksi |
| --- | --- |
| `Space` | Play / Pause |
| `Shift` + `→` | Berikutnya |
| `Shift` + `←` | Sebelumnya |
| `Esc` | Tutup Now Playing |
| `L` | Ganti tema |
| `P` | Widget |

---

## Menjalankan di komputer sendiri

Perlu [Node.js](https://nodejs.org) 18+ (disarankan 20).

```bash
git clone <url-repo-bre-music>
cd bre-music
npm install
npm start
```

Buka **http://localhost:3000**

---

## Deploy ke Vercel

```bash
npm i -g vercel
cd bre-music
vercel login
vercel --prod
```

Atau di dashboard Vercel: **Import Git Repository** → pilih repo **Bre Music** → Deploy.

---

## Build Aplikasi Android (APK)

Proyek Android WebView (Kotlin, `minSdk 24` / Android 7.0 – Android 15, jalan di HP Android & emulator) tersedia di folder `android/` dan langsung terhubung ke **[bre-music.vercel.app](https://bre-music.vercel.app)**.

### Opsi 1 — Otomatis via GitHub Actions (Tanpa Android Studio)
1. Push perubahan ke branch `main`, atau buka tab **Actions** → **Build Android APK** → klik **Run workflow**.
2. Setelah selesai (~2–3 menit), unduh artifact **`BreMusic-APK`**.
3. Ekstrak file `.zip` lalu install **`BreMusic-debug.apk`** di HP Android atau emulator.

### Opsi 2 — Manual via Android Studio
1. Buka **Android Studio** → **Open** → pilih folder `android/`.
2. Tunggu **Gradle Sync** selesai.
3. Pilih **Build → Build Bundle(s) / APK(s) → Build APK(s)** (ubah `BASE_URL` di `android/app/build.gradle.kts` jika menggunakan domain sendiri).

---

## Isi repo

```
bre-music/
├── public/                        # website Bre Music (HTML, CSS, JS, icon)
├── android/                       # proyek APK Android Studio WebView (Kotlin)
├── .github/workflows/             # CI static checks & build APK otomatis
├── server.js                      # API: YouTube Music, lirik, terjemahan, download
├── api/index.js                   # entry Vercel
├── vercel.json
├── package.json
└── README.md
```

---

## Lisensi

**Gratis. Bebas dipakai.**

Jalankan, bagikan, ubah, dan deploy ulang sesukamu. Tidak ada biaya.

---

**[Buka Bre Music](https://bre-music.vercel.app)** — free web & Android music player.
