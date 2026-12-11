<p align="center">
  <img src="public/logo-mark.png" alt="Bre Music" width="96" height="96" />
</p>

<h1 align="center">Bre Music</h1>

<p align="center">
  Web, PWA, and Android WebView music player backed by the YouTube Music catalog, with no account required.
</p>

<p align="center">
  <strong>English</strong> · <a href="README.id.md">Bahasa Indonesia</a>
</p>

<p align="center">
  <a href="https://bre-music.vercel.app">Web Demo</a> ·
  <a href="#local-development">Local Development</a> ·
  <a href="#deploy-to-vercel">Deploy to Vercel</a> ·
  <a href="#build-android-apk">Build APK</a>
</p>

---

## Overview

Bre Music uses an Express backend as a proxy to the YouTube Music InnerTube API and plays audio on the client via the official YouTube IFrame Player. There is no user account system — favorites, playlists, playback history, offline audio files, cached lyrics, and preferences are stored locally (`localStorage` and `IndexedDB`) and can be transferred between devices via **6-Digit Sync Code / QR** or JSON Backup/Restore.

This is an independent project and is not affiliated with YouTube, Google, or Spotify.

---

## Features

### Playback, Podcasts & Audio
- Streaming playback via YouTube IFrame with seamless **Audio / Video (MV)** toggle, queue controls (*Play next*, *Add to queue*, *Save queue as playlist*, *Shuffle*, *Repeat*, *SponsorBlock*), and **Radio Blacklist** (block unwanted songs or artists from autoplay).
- Separate playback speed (`0.5×–2×`) for **Music** vs **Podcasts**, **Data Saver** mode, and **Max quality on Wi-Fi only** option.
- Enhanced **Sleep Timer**: fixed minutes, **End of track**, smooth **5-second volume fade-out**, and a live countdown badge in Now Playing.
- Podcast support: dedicated **Podcasts** section (`/api/podcasts`), search filters for *Podcasts* and *Episodes*, `-15s` / `+30s` skip buttons, automatic resume position (`podpos`), finished-episode badge (`poddone`), and *Unplayed* filter.
- Stall watchdog that attempts stream recovery/skip on stalled playback and resumes when network connectivity returns.
- Crossfade (`Off`, `3s`, `5s`, `8s`, `10s`; skipped during podcasts and active A–B loops), A–B Loop, Driving Mode (with *Wake Lock* and live lyrics + translation), Audio Visualizer, and Floating Widget / Picture-in-Picture.
- **Custom 5-Band Equalizer**, 7 presets, Bass Boost, **3D Virtualizer**, **Loudness Boost**, automatic **Speaker vs Headset/Bluetooth** EQ profiles (native Android hardware DSP + Web Audio API for offline tracks in browsers), and in-app Volume modal (controls Android `STREAM_MUSIC` directly and syncs with physical volume buttons).
- **Charts & Catalog Region Selector (`gl`)** to browse trending charts and home shelves across countries (Indonesia, Global, Japan, Korea, US, Malaysia, etc.).
- MP3 download via a third-party converter endpoint (`/api/download-start`).

### Lyrics & Localization
- Synced (LRC) and plain lyrics fetched from multiple sources: YouTube Music, LRCLIB, NetEase, KuGou, and lyrics.ovh (with Deezer metadata normalization), cached locally in `IndexedDB` for instant replay and offline use.
- **Lyrics Romanization / Transliteration** (`Aa` — Romaji, romanized Hangul, Pinyin, Arabic, etc.), manual `.lrc` file import for offline tracks, timing offset controls (`-0.5s` / `+0.5s`), karaoke mode, manual lyrics search, and PNG lyrics card export (`1080×1350`).
- UI and lyrics support for **48 languages**: 8 manually translated presets (`en` built-in + lazy-loaded `public/i18n/{id,ms,ja,ko,zh-CN,es,ar}.json`) and 40 auto-translated languages cached locally. Languages not directly supported by YouTube Music (such as `jw` and `su`) automatically fall back to `hl=id` while localizing shelf titles.
- Automatic RTL layout for `ar`, `he`, `fa`, and `ur`.

### Library, Personalization, Social & True Offline
- **True Offline Mode:** *Network-First with Cache Fallback* Service Worker (`public/sw.js`) and Android WebView cache fallback allow opening the app and playing `IndexedDB` local tracks (`MP3`, `M4A`, `WAV`, `OGG`, `FLAC`, ID3v2 tags & cover art) without an internet connection.
- **Voice Search** (Web Speech API), in-playlist search & sorting, duplicate track removal, and mobile swipe gestures on track rows (swipe right = *Play Next*, swipe left = *Favorite*).
- **Themes & Settings (`#/settings`):** Dark (AMOLED-friendly) and Light themes, customizable accent colors including **Dynamic Cover Accent**, regional Charts & Home catalog switcher, storage usage inspector, and connection status.
- **Accountless Device Sync & Listening Room:** Transfer libraries & settings across devices via one-time **6-Digit Code & QR Code** (10-minute TTL), or host/join a real-time **Listening Room (Jam Session)** with a shared guest queue.
- Public link import from Spotify (`playlist`, `album`, `track`) and YouTube/YouTube Music, local playlists with custom covers, shareable playlist links (`#/sharepl/...`), period-filtered listening stats (**7 Days / 30 Days / All Time** + peak listening hour + **Bre Recap / Bre Wrapped** PNG export), and JSON Backup/Restore v3.

### Android APK (`v1.2.1`)
- Kotlin WebView wrapper (`com.bremusic.app`, `minSdk 24`, `targetSdk 35`) with background playback (`WakeLock` + `WifiLock` + screen-toggle recovery), `MediaSessionCompat` lock-screen controls with duration, playback speed & seek bar, Chromium WebView native AudioFocus handling, and auto-pause on headset/Bluetooth disconnect.
- **Share-to-Bre Music (`ACTION_SEND`) & Deep Links (`ACTION_VIEW`):** share any Spotify or YouTube link directly into Bre Music to play or import immediately.
- **Local Phone Music Scanner (`MediaStore`):** scan and batch-import local audio files from device storage into the Offline tab (runtime permission requested only on demand).
- **Home Screen Widget & App Shortcuts:** upgraded widget with Like toggle (♥) and active synced lyric line, plus launcher long-press shortcuts (*Search*, *Liked Songs*, *Offline*, *Podcasts*).
- Native Android media volume control (`AudioManager.STREAM_MUSIC`), automatic **Headset/Bluetooth EQ profile switching** (`AudioDeviceCallback`), and origin-guarded `BreAndroidBridge` (`isTrustedOrigin()` enforced on all 20 methods).
- Dark and Light themes synced with Android system status and navigation bars, in-app GitHub Releases updater (`AppUpdater` + `UpdateNotifier`), and optional Turso device registration + Telegram alerts.

---

## Local Development

Requires Node.js 18+ (Node.js 20 recommended).

```bash
git clone <repo-url>
cd bre-music
npm install
npm test
npm start
```

Open `http://localhost:3000`.

---

## Deploy to Vercel

```bash
npm i -g vercel
vercel login
vercel --prod
```

Or import the repository directly from the Vercel dashboard.

### Optional Environment Variables

Configure these under **Vercel → Project → Settings → Environment Variables**, then redeploy:

| Variable | Description |
| --- | --- |
| `TURSO_DATABASE_URL` | Turso database URL (`libsql://...`) for Android device records, Device Sync, and Listening Rooms |
| `TURSO_AUTH_TOKEN` | Turso Read & Write auth token |
| `TELEGRAM_BOT_TOKEN` | Bot token from `@BotFather` for install/update notifications |
| `TELEGRAM_CHAT_ID` | Target Telegram user or group chat ID |
| `TELEGRAM_THREAD_ID` | Optional forum topic ID when posting to a Telegram supergroup |
| `ADMIN_SECRET` | Secret key protecting `/api/admin/devices` |
| `LOADER_API_KEY` | Optional API key if the third-party MP3 converter requires one |

When `TURSO_*` and `ADMIN_SECRET` are set, device stats are available at:
- HTML table: `https://<domain>/api/admin/devices?key=<ADMIN_SECRET>&view=html`
- JSON: `https://<domain>/api/admin/devices?key=<ADMIN_SECRET>`

---

## Build Android APK

Android source code lives in `android/`.

### Via GitHub Actions

[`.github/workflows/build-apk.yml`](.github/workflows/build-apk.yml) runs on pushes to `main` touching `android/`, `CHANGELOG.md`, or the workflow file (or manually from the **Actions** tab) and publishes the APK to **GitHub Releases** using `versionName` from `android/app/build.gradle.kts`.

To allow seamless in-place APK upgrades without uninstalling the previous version, configure a persistent release keystore:

1. Generate a keystore once:
   ```bash
   keytool -genkey -v -keystore bremusic-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias bremusic
   ```
2. Base64-encode the file (PowerShell):
   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("bremusic-release.jks")) | Set-Clipboard
   ```
3. Add these 4 secrets under **GitHub → Settings → Secrets and variables → Actions**:
   - `ANDROID_KEYSTORE_BASE64`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`

If the secrets are not set, the workflow falls back to building a Debug APK with a cached `~/.android/debug.keystore` (GitHub Actions caches expire after inactivity, so a fixed release keystore is recommended for production releases).

### Via Android Studio

1. Open the `android/` directory in Android Studio and wait for Gradle sync.
2. Update `BASE_URL` in `android/app/build.gradle.kts` if deploying to a custom domain.
3. Run **Build → Generate Signed App Bundle / APK** or **Build APK(s)**.

---

## Keyboard Shortcuts (Desktop)

| Key | Action |
| --- | --- |
| `Space` | Play / Pause |
| `Shift` + `→` | Next track |
| `Shift` + `←` | Previous track |
| `Esc` | Close Driving Mode / Modal / Now Playing |
| `L` | Toggle Dark / Light theme |
| `M` | Mute / Unmute |
| `P` | Toggle Floating Widget |

---

## API Endpoints (`server.js` + `lib/`)

| Endpoint | Method | Description |
| --- | --- | --- |
| `/api/home`, `/api/charts`, `/api/moods`, `/api/podcasts` | `GET` | Home shelves, charts, mood/genre categories, and curated podcast topics (`?hl=`, `?gl=`) |
| `/api/search`, `/api/suggest` | `GET` | Catalog search and autocomplete suggestions (`?q=`, `?filter=`, `?hl=`, `?gl=`) |
| `/api/next`, `/api/related`, `/api/browse` | `GET` | Radio queue, related items, and album/artist/playlist details (`?hl=`, `?gl=`) |
| `/api/lyrics` | `GET` | Multi-source synced and plain lyrics lookup |
| `/api/translate`, `/api/romanize` | `POST` | Text/lyrics translation and script romanization/transliteration (rate-limited) |
| `/api/sync/push`, `/api/sync/pull/:code` | `POST` / `GET` | One-time 6-digit accountless device sync transfer (10-minute TTL) |
| `/api/room/create`, `/api/room/:code`, `/api/room/:code/state`, `/api/room/:code/queue` | `POST` / `GET` | Real-time Listening Room (Jam Session) creation, polling, host playback control, and guest queue |
| `/api/spotify-import` | `GET` | Reads public Spotify embed metadata and matches tracks to YouTube Music (rate-limited) |
| `/api/sponsorblock` | `GET` | Non-music segments for auto-skip |
| `/api/download-start`, `/api/download-progress` | `GET` | Starts and polls third-party MP3 conversion jobs |
| `/api/thumb`, `/api/resolve` | `GET` | Cover image proxy (Google/YT domains only) and YT/Spotify/Bre Music URL resolver |
| `/api/health` | `GET` | Server connection health status |
| `/api/device-register` | `POST` | Stores Android device info in Turso and sends Telegram alerts |
| `/api/admin/devices` | `GET` | Device statistics and table (JSON or `?view=html`, requires `ADMIN_SECRET`) |

---

## Project Structure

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

## Notes & Limitations

- **Third-party dependencies:** catalog and playback depend on YouTube Music and YouTube IFrame; Spotify import depends on public Spotify embed pages; MP3 downloads depend on external converter availability (`loader.to`).
- **Lyrics coverage:** covers, live recordings, remixes, and obscure releases are often absent from public lyrics databases and may require manual lookup in the Lyrics tab.
- **Sideloaded APKs:** installing an APK outside Google Play can still trigger Google Play Protect prompts even when signed with a release keystore. To avoid APK installation, install the web app as a PWA from your browser.
- **Local storage only:** without user accounts, clearing browser storage or uninstalling the app deletes local playlists and history unless transferred via **Device Sync (6-Digit Code / QR)** or exported via Backup JSON beforehand.
- **True Offline prerequisite:** the app must be opened at least once while online so the Service Worker / WebView can cache the app shell. Only local audio files imported into the Offline tab (`IndexedDB`) play without internet; YouTube streams require a connection.

---

## License

Free to use and modify.
