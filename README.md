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

Bre Music uses an Express backend as a proxy to the YouTube Music InnerTube API and plays audio on the client via the official YouTube IFrame Player. There is no user account system — favorites, playlists, playback history, offline audio files, and preferences are stored locally (`localStorage` and `IndexedDB`) and can be moved between devices via JSON Backup/Restore.

This is an independent project and is not affiliated with YouTube, Google, or Spotify.

---

## Features

### Playback, Podcasts & Audio
- Streaming playback via YouTube IFrame with queue controls (*Play next*, *Add to queue*, *Shuffle*, *Repeat*, playback speed `0.5×–2×`, *Sleep timer*, and *SponsorBlock*).
- Podcast support: dedicated **Podcasts** section (`/api/podcasts`), search filters for *Podcasts* and *Episodes*, `-15s` / `+30s` skip buttons, and automatic resume position per episode (`podpos`).
- Stall watchdog that attempts stream recovery/skip on stalled playback and resumes when network connectivity returns.
- Crossfade (`Off`, `3s`, `5s`, `8s`, `10s`; skipped during podcasts and active A–B loops), A–B Loop, Driving Mode (with *Wake Lock* and live lyrics + translation), Audio Visualizer, and Floating Widget / Picture-in-Picture.
- 7-preset Equalizer, Bass Boost (native Android hardware DSP effects), and in-app Volume modal (controls Android `STREAM_MUSIC` directly and syncs with physical volume buttons).
- MP3 download via a third-party converter endpoint (`/api/download-start`).

### Lyrics & Localization
- Synced (LRC) and plain lyrics fetched from multiple sources: YouTube Music, LRCLIB, NetEase, KuGou, and lyrics.ovh (with Deezer metadata normalization).
- Title, artist, and duration validation to filter mismatched lyrics, plus timing offset controls (`-0.5s` / `+0.5s`), karaoke mode, manual lyrics search, and PNG lyrics card export (`1080×1350`).
- UI and lyrics support for **48 languages**: 8 manually translated presets (`en` built-in + lazy-loaded `public/i18n/{id,ms,ja,ko,zh-CN,es,ar}.json`) and 40 auto-translated languages cached locally. Languages not directly supported by YouTube Music (such as `jw` and `su`) automatically fall back to `hl=id` while localizing shelf titles.
- Automatic RTL layout for `ar`, `he`, `fa`, and `ur`.

### Library & Offline
- Local audio player (`MP3`, `M4A`, `WAV`, `OGG`, `FLAC`) stored in `IndexedDB`, with ID3v2 metadata parsing (title, artist, album, embedded cover art).
- Public link import from Spotify (`playlist`, `album`, `track`) and YouTube/YouTube Music, matched against the YouTube Music catalog.
- Local playlists with custom cover upload, shareable playlist links (`#/sharepl/...`), listening stats card export (`1080×1350` PNG), and JSON Backup/Restore.

### Android APK (`v1.1.0`)
- Kotlin WebView wrapper (`com.bremusic.app`, `minSdk 24`, `targetSdk 35`) with background playback (`WakeLock` + `WifiLock` + screen-toggle recovery), `MediaSessionCompat` lock-screen controls with duration, playback speed & seek bar, auto-pause on headset/Bluetooth disconnect, and a home screen widget.
- Native Android media volume control (`AudioManager.STREAM_MUSIC`) with quick-access buttons in Home and Now Playing, synced bidirectionally with hardware volume keys.
- Origin-guarded `BreAndroidBridge` and WebView navigation (main frame locked to `BASE_URL`, third-party links open externally).
- Light/dark theme synced with Android system status and navigation bars.
- In-app update check against GitHub Releases (on startup, periodically in the background via `UpdateNotifier`, or via the **Update** button) with direct APK download and signature mismatch detection.
- Optional device registration (hashed `ANDROID_ID`, device model, OS/APK version, IP, city/country) stored in Turso with Telegram alerts for new installs and version updates.

---

## Local Development

Requires Node.js 18+ (Node.js 20 recommended).

```bash
git clone <repo-url>
cd bre-music
npm install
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
| `TURSO_DATABASE_URL` | Turso database URL (`libsql://...`) for storing Android device records |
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
| `/api/home`, `/api/charts`, `/api/moods`, `/api/podcasts` | `GET` | Home shelves, charts, mood/genre categories, and curated podcast topics (`?hl=`) |
| `/api/search`, `/api/suggest` | `GET` | Catalog search and autocomplete suggestions (`?q=`, `?filter=`, `?hl=`) |
| `/api/next`, `/api/related`, `/api/browse` | `GET` | Radio queue, related items, and album/artist/playlist details (`?hl=`) |
| `/api/lyrics` | `GET` | Multi-source synced and plain lyrics lookup |
| `/api/translate` | `POST` | Text/lyrics translation (`target`, `source`, `lines`) |
| `/api/spotify-import` | `GET` | Reads public Spotify embed metadata and matches tracks to YouTube Music |
| `/api/sponsorblock` | `GET` | Non-music segments for auto-skip |
| `/api/download-start`, `/api/download-progress` | `GET` | Starts and polls third-party MP3 conversion jobs |
| `/api/thumb`, `/api/resolve` | `GET` | Cover image proxy (Google/YT domains only) and YT/Spotify URL resolver |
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
│       ├── modals.js
│       ├── widgets.js
│       └── views/
│           ├── home.js
│           ├── search.js
│           ├── library.js
│           └── import-backup.js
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
│           │   ├── FileSaver.kt
│           │   ├── BackgroundWebView.kt
│           │   ├── MusicPlaybackService.kt
│           │   └── BreMusicWidgetProvider.kt
│           └── res/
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
- **Local storage only:** without user accounts, clearing browser storage or uninstalling the app deletes local playlists and history unless exported via Backup JSON beforehand.

---

## License

Free to use and modify.
