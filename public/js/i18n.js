/* Bre Music — Multi-language (i18n), lazy-loaded presets, translation cascade & language modal */

/* ================= multi-language (i18n) ================= */
const LANGUAGES = [
  { code: 'id', name: 'Bahasa Indonesia', en: 'Indonesian' },
  { code: 'en', name: 'English', en: 'English' },
  { code: 'ms', name: 'Bahasa Melayu', en: 'Malay' },
  { code: 'jw', name: 'Basa Jawa', en: 'Javanese' },
  { code: 'su', name: 'Basa Sunda', en: 'Sundanese' },
  { code: 'ja', name: '日本語', en: 'Japanese' },
  { code: 'ko', name: '한국어', en: 'Korean' },
  { code: 'zh-CN', name: '中文 (简体)', en: 'Chinese (Simplified)' },
  { code: 'zh-TW', name: '中文 (繁體)', en: 'Chinese (Traditional)' },
  { code: 'es', name: 'Español', en: 'Spanish' },
  { code: 'fr', name: 'Français', en: 'French' },
  { code: 'de', name: 'Deutsch', en: 'German' },
  { code: 'pt', name: 'Português', en: 'Portuguese' },
  { code: 'it', name: 'Italiano', en: 'Italian' },
  { code: 'nl', name: 'Nederlands', en: 'Dutch' },
  { code: 'ru', name: 'Русский', en: 'Russian' },
  { code: 'ar', name: 'العربية', en: 'Arabic' },
  { code: 'hi', name: 'हिन्दी', en: 'Hindi' },
  { code: 'th', name: 'ไทย', en: 'Thai' },
  { code: 'vi', name: 'Tiếng Việt', en: 'Vietnamese' },
  { code: 'tl', name: 'Tagalog / Filipino', en: 'Filipino' },
  { code: 'tr', name: 'Türkçe', en: 'Turkish' },
  { code: 'pl', name: 'Polski', en: 'Polish' },
  { code: 'sv', name: 'Svenska', en: 'Swedish' },
  { code: 'uk', name: 'Українська', en: 'Ukrainian' },
  { code: 'bn', name: 'বাংলা', en: 'Bengali' },
  { code: 'ur', name: 'اردو', en: 'Urdu' },
  { code: 'fa', name: 'فارسی', en: 'Persian' },
  { code: 'he', name: 'עברית', en: 'Hebrew' },
  { code: 'el', name: 'Ελληνικά', en: 'Greek' },
  { code: 'cs', name: 'Čeština', en: 'Czech' },
  { code: 'ro', name: 'Română', en: 'Romanian' },
  { code: 'hu', name: 'Magyar', en: 'Hungarian' },
  { code: 'da', name: 'Dansk', en: 'Danish' },
  { code: 'fi', name: 'Suomi', en: 'Finnish' },
  { code: 'no', name: 'Norsk', en: 'Norwegian' },
  { code: 'sk', name: 'Slovenčina', en: 'Slovak' },
  { code: 'bg', name: 'Български', en: 'Bulgarian' },
  { code: 'hr', name: 'Hrvatski', en: 'Croatian' },
  { code: 'sr', name: 'Српски', en: 'Serbian' },
  { code: 'ca', name: 'Català', en: 'Catalan' },
  { code: 'ta', name: 'தமிழ்', en: 'Tamil' },
  { code: 'te', name: 'తెలుగు', en: 'Telugu' },
  { code: 'mr', name: 'मराठी', en: 'Marathi' },
  { code: 'my', name: 'မြန်မာ', en: 'Burmese' },
  { code: 'km', name: 'ខ្មែរ', en: 'Khmer' },
  { code: 'lo', name: 'ລາວ', en: 'Lao' },
  { code: 'sw', name: 'Kiswahili', en: 'Swahili' },
];
const RTL_LANGS = new Set(['ar', 'he', 'fa', 'ur']);
const I18N_VERSION = 7;
const I18N_VERSION = 8;
const I18N_PRESET_CODES = new Set(['en', 'id', 'ms', 'ja', 'ko', 'zh-CN', 'es', 'ar']);

const I18N_BASE = {
  nav_home: "Home",
  nav_search: "Search",
  nav_charts: "Charts",
  nav_library: "Your Library",
  nav_podcasts: "Podcasts",
  podcasts: "Podcasts",
  podcast: "Podcast",
  episodes: "Episodes",
  podcasts_sub: "Shows and episodes to explore",
  continue_listening: "Continue listening",
  your_podcasts: "Your podcasts",
  podcast_no_lyrics: "Lyrics are not available for podcasts",
  podcast_no_related: "No related items for podcast episodes",
  resuming_from: "Resuming from",
  skip_back_15: "Back 15 seconds",
  skip_fwd_30: "Forward 30 seconds",
  queue: "Queue",
  your_library: "Your Library",
  footer: "Bre Music · free web music player",
  search_placeholder: "What do you want to play?",
  install: "Install",
  toggle_theme: "Toggle theme",
  go_back: "Go back",
  go_forward: "Go forward",
  open_queue: "Open queue",
  clear_queue: "Clear queue",
  open_library: "Open your library",
  collapse_library: "Collapse your library",
  expand_library: "Expand your library",
  now_playing: "Now Playing",
  tab_song: "Song",
  tab_lyrics: "Lyrics",
  tab_queue: "Queue",
  tab_related: "Related",
  play: "Play",
  play_all: "Play all",
  play_next: "Play next",
  add_queue: "Add to queue",
  favorite: "Favorite",
  favorited: "Favorited",
  playlist: "Playlist",
  more: "More",
  download: "Download",
  share: "Share",
  widget: "Widget",
  widget_on: "Widget on",
  close: "Close",
  cancel: "Cancel",
  save: "Save",
  saved: "Saved",
  delete: "Delete",
  rename: "Rename",
  open: "Open",
  clear: "Clear",
  retry: "Retry",
  try_again: "Try again",
  shuffle: "Shuffle",
  repeat: "Repeat",
  speed: "Speed",
  quality: "Quality",
  quality_max: "Max",
  quality_ytm: "YouTube Music",
  driving_mode: "Driving Mode",
  update_app: "Update",
  sleep_timer: "Sleep timer",
  equalizer: "Equalizer",
  crossfade: "Crossfade",
  off: "Off",
  on: "On",
  visualizer_on: "Visualizer on",
  visualizer_off: "Visualizer off",
  autoplay_on: "Autoplay on",
  autoplay_off: "Autoplay off",
  sponsorblock: "SponsorBlock",
  sponsorblock_on: "SponsorBlock on",
  ab_loop: "A–B Loop",
  go_to_artist: "Go to artist",
  move_up: "Move up",
  move_down: "Move down",
  remove_from_queue: "Remove from queue",
  remove_from_playlist: "Remove from playlist",
  remove: "Remove",
  cover: "Cover",
  translate: "Translate",
  original_off: "Original (Off)",
  translating: "Translating…",
  translate_failed: "Translation failed",
  lyrics_translating_note: "Translated to",
  no_lyrics_yet: "No lyrics yet",
  looking_lyrics: "Looking for lyrics…",
  no_lyrics_found: "No lyrics found for this track",
  lyrics_by: "Lyrics provided by",
  search_lyrics_manual: "Search / change lyrics",
  lyrics_manual_hint: "If the lyrics do not match the song, edit the title or artist and search again.",
  song_title: "Song title",
  artist: "Artist",
  artist_optional: "Artist name (optional)…",
  auto: "Auto",
  lyrics_manual_ph: "Song title - Artist…",
  share_lyrics_card: "Share Lyrics Card",
  pick_lyrics_lines: "Pick 1–5 lyric lines:",
  download_png: "Download PNG",
  good_morning: "Good morning",
  good_afternoon: "Good afternoon",
  good_evening: "Good evening",
  recently_played: "Recently played",
  jump_back_in: "Jump back in",
  liked_songs: "Liked Songs",
  your_playlists: "Your playlists",
  mix_for_you: "Mix for you",
  based_on: "based on",
  browse_all: "Browse all",
  searching: "Searching…",
  loading: "Loading…",
  moods_genres: "Moods & genres",
  top_result: "Top result",
  recent_searches: "Recent searches",
  no_results: "No results",
  no_results_sub: "Try a different spelling or another artist, song, or playlist.",
  search_failed: "Search failed",
  no_charts: "No charts right now",
  try_again_moment: "Try again in a moment.",
  could_not_load_moods: "Could not load moods",
  check_connection: "Check your connection and try again.",
  nothing_here: "Nothing here",
  nothing_here_sub: "This page has no songs or related albums yet.",
  go_home: "Go home",
  page_not_found: "Page not found",
  page_not_found_sub: "That link does not exist or the page was removed.",
  failed_to_load: "Failed to load",
  collection: "Collection",
  album: "Album",
  songs: "Songs",
  videos: "Videos",
  albums: "Albums",
  artists: "Artists",
  playlists: "Playlists",
  song_singular: "song",
  songs_plural: "songs",
  col_title: "Title",
  col_time: "Time",
  all: "All",
  recents: "Recents",
  az: "A–Z",
  queue_empty_idle: "Play a song, then tap the queue icon to add tracks here.",
  queue_empty_hint: "Your queue is empty. Tap the queue icon on any song.",
  queue_empty_title: "Queue is empty",
  queue_empty_sub: "Tap the queue icon on any song to add it here. Songs you add play before radio.",
  your_queue: "Your queue",
  playing_from: "Playing from",
  queue_note_autoplay_on: "Your queue plays first. Radio fills in after.",
  queue_note_autoplay_off: "Your queue plays first. Autoplay is off, so playback stops when it ends.",
  queue_nothing_yet: "Nothing queued yet — tap the queue icon on a song, or Play next on Now Playing.",
  from_radio: "From radio",
  play_song_first: "Play a song first",
  related_failed: "Could not load related content",
  similar_songs: "Similar songs",
  lib_empty_title: "Your library is empty",
  lib_empty_sub: "Like songs, save albums & artists, or open Library to create a playlist",
  lib_no_items: "Nothing in this category yet.",
  tab_playlists: "Playlists",
  tab_favorites: "Favorites",
  tab_saved: "Saved",
  tab_history: "History",
  tab_offline: "Offline",
  tab_stats: "Stats",
  new_playlist: "New playlist",
  import_link_btn: "Import YT / Spotify",
  backup: "Backup",
  restore: "Restore",
  import_offline_btn: "Import MP3 / Local Audio",
  no_offline_title: "No offline songs yet",
  no_offline_sub: "Import MP3/M4A/WAV files from your device to play without internet.",
  local_audio: "Local audio",
  no_liked_title: "No liked songs yet",
  no_liked_sub: "Tap the heart on any song to save it here.",
  find_songs: "Find songs",
  no_history_title: "Nothing played yet",
  no_history_sub: "Songs you play will show up here.",
  browse_home: "Browse home",
  no_saved_title: "Nothing saved yet",
  no_saved_sub: "Open any album, playlist or artist and tap Save.",
  browse_moods: "Browse moods",
  no_playlists_title: "No playlists yet",
  no_playlists_sub: "Use New playlist above, or import one from YouTube Music or Spotify.",
  local_playlist: "Local playlist",
  shared_playlist: "Shared Playlist",
  shared_via: "Shared via Bre Music",
  save_to_playlist: "Save to Playlist",
  playlist_empty_title: "This playlist is empty",
  playlist_empty_sub: "Open any song and tap Playlist to add it here.",
  playlist_not_found: "Playlist not found",
  playlist_not_found_sub: "It may have been deleted.",
  invalid_playlist_link: "Invalid playlist link",
  invalid_playlist_sub: "Make sure the full link was shared from Bre Music.",
  this_device_only: "This device only",
  listening_stats: "Listening stats",
  total_plays: "Total plays",
  minutes_listened: "Minutes listened",
  unique_songs: "Unique songs",
  top_artists: "Top artists",
  most_played: "Most played",
  plays_unit: "plays",
  min_unit: "min",
  no_stats_title: "No stats yet",
  no_stats_sub: "Play some music — totals build up as you listen.",
  add_to_playlist: "Add to playlist",
  new_playlist_ph: "New playlist name…",
  create_and_add: "Create & add",
  find_playlist_ph: "Find a playlist…",
  added_tag: "Added",
  create_playlist: "Create playlist",
  playlist_name: "Playlist name",
  my_playlist_ph: "My playlist",
  create_playlist_hint: "Give it a name — you can add songs anytime.",
  create: "Create",
  rename_playlist: "Rename playlist",
  delete_playlist: "Delete playlist",
  delete_playlist_hint: "Delete this playlist? This cannot be undone. The songs stay on YouTube Music.",
  sleep_timer_active: "A timer is already running. Pick a new time to replace it.",
  sleep_timer_hint: "Pause playback after the selected time.",
  custom_minutes: "Custom (minutes)",
  start: "Start",
  cancel_timer: "Cancel timer",
  import_modal_title: "Import YouTube Music / Spotify",
  link_label: "Link",
  import_hint: "Paste a public playlist, album, artist, or song link from YouTube Music or Spotify.",
  import_btn: "Import",
  importing: "Importing…",
  backup_library: "Backup library",
  backup_hint: "Download a JSON file of your playlists, favorites, history, and settings.",
  download_backup: "Download backup",
  restore_library: "Restore library",
  restore_hint: "This replaces your current library with the backup file on this device.",
  choose_file: "Choose file",
  eq_title: "Equalizer & Bass Boost",
  bass_boost: "Bass Boost",
  eq_note_native: "Android hardware equalizer is active in real time.",
  eq_note_web: "Settings are saved. Full hardware equalizer works automatically in the Bre Music Android APK.",
  ab_loop_hint: "Loop a section of the track continuously.",
  set_point_a: "Set Point A",
  set_point_b: "Set Point B",
  reset_loop: "Reset Loop",
  choose_language: "Choose Language",
  choose_lyrics_lang: "Translate Lyrics",
  search_language: "Search language…",
  language_changed: "Language changed",
  no_match: "No match",
  reconnecting: "Connection stalled, recovering playback…",
  track_stalled_skip: "Track stalled, skipping to next…",
  connection_restored: "Connection restored, resuming playback…",
  shuffle_on: "Shuffle on",
  shuffle_off: "Shuffle off",
  repeat_off: "Repeat off",
  repeat_all: "Repeat all",
  repeat_one: "Repeat one",
  added_favorites: "Added to favorites",
  removed_favorites: "Removed from favorites",
  saved_library: "Saved to library",
  removed_library: "Removed from library",
  muted: "Muted",
  unmuted: "Unmuted",
  playing_next: "Playing next",
  added_queue: "Added to queue",
  already_in_queue: "Already in queue",
  queue_cleared: "Queue cleared",
  track_unavailable: "Track unavailable, skipping…",
  link_copied: "Link copied",
  sleep_paused: "Sleep timer: paused",
  sleep_cancelled: "Sleep timer cancelled",
  playlist_renamed: "Playlist renamed",
  playlist_deleted: "Playlist deleted",
  backup_downloaded: "Backup downloaded",
  library_restored: "Library restored",
  karaoke_on: "Karaoke mode on",
  karaoke_off: "Karaoke mode off",
  download_started: "Download started",
  download_failed: "Download failed — try again later",
  volume: "Volume",
  mute: "Mute",
  unmute: "Unmute",
  vol_note_native: "Controls your Android device media volume directly and syncs with hardware volume buttons.",
  vol_note_web: "Adjusts playback volume in this browser tab.",
  settings: "Settings",
  offline_banner: "You are offline — play saved local audio",
  open_offline: "Open Offline",
  video_mode: "Video",
  audio_mode: "Audio",
  romanize_lyrics: "Romanize lyrics",
  import_lrc: "Import .LRC lyrics",
  sleep_end_track: "End of track",
  sleep_fade_out: "Smooth fade-out (5s)",
  save_queue_playlist: "Save queue as playlist",
  search_in_list: "Search songs…",
  sort_default: "Default order",
  sort_title: "Title (A–Z)",
  sort_artist: "Artist (A–Z)",
  sort_newest: "Newest",
  remove_duplicates: "Remove duplicates",
  duplicates_removed: "Duplicates removed",
  voice_search: "Voice search",
  voice_listening: "Listening… speak now",
  voice_unsupported: "Voice search is not supported on this browser",
  period_7d: "7 Days",
  period_30d: "30 Days",
  period_all: "All Time",
  peak_hour: "Peak hour",
  recap_card: "Share Recap",
  region_label: "Charts & catalog region",
  theme_dark: "Dark",
  theme_amoled: "AMOLED Black",
  theme_light: "Light",
  accent_color: "Accent color",
  accent_dynamic: "Dynamic (Cover)",
  data_saver: "Data saver",
  data_saver_sub: "Lower stream quality & pause animations to save mobile data",
  hq_wifi_only: "Max quality on Wi-Fi only",
  hq_wifi_only_sub: "Automatically drop to adaptive audio on cellular data",
  device_sync: "Device Sync (6-Digit Code)",
  device_sync_sub: "Transfer playlists, favorites, podcast progress & settings without an account",
  sync_send: "Send to another device",
  sync_receive: "Receive from code",
  listening_room: "Listening Room",
  listening_room_sub: "Listen together in real time with friends via room code",
  room_create: "Create Room",
  room_join: "Join Room",
  room_leave: "Leave Room",
  add_to_room: "Add to Room queue",
  dont_recommend: "Don't recommend this song",
  block_artist: "Block artist from radio",
  radio_blacklist: "Radio Blacklist",
  radio_blacklist_sub: "Blocked songs and artists are skipped automatically in radio autoplay",
  scan_local_audio: "Scan Phone Music",
  podcast_unplayed: "Unplayed",
  podcast_played: "Played",
  eq_virtualizer: "3D Virtualizer",
  eq_loudness: "Loudness Boost",
  eq_profile_speaker: "Speaker",
  eq_profile_headset: "Headset / BT",
  storage_data: "Storage & Data",
  clear_lyrics_cache: "Clear lyrics cache",
  whats_new: "What's New",
  backend_status: "Server status",
  set_appearance: "Appearance & Personalization",
  set_theme_sub: "Choose Dark, AMOLED Pure Black (saves OLED battery), or Light",
  set_accent_sub: "Button & highlight color, including Dynamic mode matching song cover",
  set_region_sub: "Changes Charts and Home recommendations by country",
  set_playback_audio: "Playback & Audio",
  set_eq_sub: "5-Band Custom EQ, Bass Boost, 3D Virtualizer & Speaker/Headset profiles",
  set_sb_sub: "Automatically skip non-music intros and outros",
  manage: "Manage",
  set_sync_social: "Sync & Social (No Account)",
  set_local_storage: "Local Storage (IndexedDB)",
  set_local_storage: "Local Storage",
  calculating: "Calculating…",
  set_backup_title: "JSON Backup & Restore",
  set_backup_title: "Backup & Restore",
  set_backup_sub: "Back up all playlists, favorites, podcast progress & settings",
  status: "Status",
  checking: "Checking…",
  offline_local_active: "Offline — Local mode active",
  lyrics_cache_cleared: "Lyrics cache cleared",
  offline_songs_unit: "offline songs",
  cached_lyrics_unit: "cached lyrics",
  blacklist_empty: "No songs or artists blocked from radio autoplay yet.",
  unblock: "Unblock",
  sync_code_hint: "Valid for 10 minutes (one-time use). Enter this code on the target device.",
  copy_code: "Copy Code",
  sync_code_label: "6-Digit Code",
  sync_code_failed: "Failed to create code",
  sync_pull_failed: "Sync failed",
  room_host: "Host",
  room_guest: "Guest",
  room_listeners: "listeners",
  room_created: "Room created",
  room_joined: "Joined Room",
  room_left: "Left Listening Room",
  room_ended: "Listening Room ended",
  room_not_found: "Room not found",
  room_code_invalid: "Room code must be 6 characters",
  room_share_link: "Share Link",
  room_sync_now: "Sync Now",
  room_synced: "Room state synced",
  room_or_join: "OR JOIN A FRIEND'S ROOM",
  room_code_ph: "6-character code…",
  room_added_track: "Added to Room",
  room_add_failed: "Failed to add to Room",
  scan_no_audio: "No local audio files found on this device (or storage permission was denied).",
  scan_found_hint: "local audio files found (max 25MB/file). Select tracks to import:",
  select_all: "Select All",
  lrc_loaded: "Local .LRC lyrics loaded",
};

const I18N_PRESETS = { en: I18N_BASE };

function isCompleteCachedDict(dict) {
  if (!dict || typeof dict !== 'object' || dict._v !== I18N_VERSION) return false;
  for (const k of Object.keys(I18N_BASE)) {
    if (typeof dict[k] !== 'string' || !dict[k]) return false;
  }
  return true;
}

async function loadPresetDict(code) {
  if (I18N_PRESETS[code]) return I18N_PRESETS[code];
  if (!I18N_PRESET_CODES.has(code)) return null;
  const cached = store.get('i18n_' + code, null);
  if (isCompleteCachedDict(cached)) {
    I18N_PRESETS[code] = cached;
    return cached;
  }
  try {
    const r = await fetch(`/i18n/${encodeURIComponent(code)}.json?v=${I18N_VERSION}`);
    if (!r.ok) return null;
    const dict = await r.json();
    if (!dict || typeof dict !== 'object') return null;
    const built = { ...I18N_BASE, ...dict, _v: I18N_VERSION };
    I18N_PRESETS[code] = built;
    store.set('i18n_' + code, built);
    return built;
  } catch {
    return null;
  }
}

let _appLang = store.get('lang', '') || (String(navigator.language || 'id').toLowerCase().startsWith('id') ? 'id' : 'en');
let _activeDict = (() => {
  if (I18N_PRESETS[_appLang]) return I18N_PRESETS[_appLang];
  const cached = store.get('i18n_' + _appLang, null);
  if (cached && typeof cached === 'object') return cached;
  return I18N_BASE;
})();
let _langReqId = 0;

const INTL_LOCALE_MAP = { jw: 'jv', tl: 'fil', no: 'nb' };
function currentLang() { return _appLang || 'id'; }
function intlLocale(code = currentLang()) { return INTL_LOCALE_MAP[code] || code; }
function langInfo(code) { return LANGUAGES.find((l) => l.code === code) || { code, name: code.toUpperCase(), en: code }; }
function t(key) { return (_activeDict && _activeDict[key]) || I18N_BASE[key] || key; }
function tSongs(n) { return `${n} ${n === 1 ? t('song_singular') : t('songs_plural')}`; }

function applyStaticI18n() {
  const code = currentLang();
  document.documentElement.lang = intlLocale(code);
  document.documentElement.dir = RTL_LANGS.has(code) ? 'rtl' : 'ltr';
  $$('[data-i18n]').forEach((el) => {
    const k = el.getAttribute('data-i18n');
    if (k) el.textContent = t(k);
  });
  $$('[data-i18n-title]').forEach((el) => {
    const k = el.getAttribute('data-i18n-title');
    if (k) el.title = t(k);
  });
  const shortCode = code.split('-')[0].toUpperCase();
  const lc = $('#lang-code');
  if (lc) lc.textContent = shortCode;
  const hlc = $('#home-lang-code');
  if (hlc) hlc.textContent = shortCode;
  if (typeof updateLyricsTransButton === 'function') updateLyricsTransButton();
}

/* ---- Resilient multi-provider translation (Client Direct IP -> Server Fallback) ----
   Calling Google's CORS-enabled endpoints directly from the user's device avoids shared
   Vercel datacenter 429 rate-limits, with automatic cascade to /api/translate if needed. */
const _clientTrCache = new Map();
async function translateLinesReliable(rawLines, target, source = 'auto') {
  const lines = (rawLines || []).map((x) => String(x ?? '').replace(/\r/g, '').replace(/\n+/g, ' ').trim());
  const uniqueMap = new Map();
  const unique = [];
  for (const line of lines) {
    if (!line || line === '♪' || line === '…') continue;
    if (!uniqueMap.has(line)) {
      uniqueMap.set(line, unique.length);
      unique.push(line);
    }
  }
  if (!unique.length) return lines.map(() => '');

  const src = source || 'auto';
  const cKey = `${src}>${target}:${unique.join('\u0001')}`;
  let trUnique = _clientTrCache.get(cKey);
  if (!trUnique) {
    // Split into clean chunks (max 24 lines / ~1200 chars)
    const chunks = [];
    let cur = [], curLen = 0;
    for (let i = 0; i < unique.length; i++) {
      const s = unique[i];
      if (cur.length >= 24 || (cur.length && curLen + s.length + 10 > 1200)) {
        chunks.push(cur); cur = []; curLen = 0;
      }
      cur.push({ idx: i, text: s });
      curLen += s.length + 10;
    }
    if (cur.length) chunks.push(cur);

    const out = new Array(unique.length).fill('');
    let okAll = true;
    const translateOneChunk = async (chunk) => {
      const texts = chunk.map((c) => c.text);
      let res = null;
      // Provider 1: clients5 dict-chrome-ex (returns exact 1-to-1 JSON array, ACAO: *)
      try {
        const body = new URLSearchParams();
        for (const s of texts) body.append('q', s);
        const r = await fetch(`https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=${encodeURIComponent(src)}&tl=${encodeURIComponent(target)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
          body: body.toString(),
        });
        if (r.ok) {
          const j = await r.json();
          if (Array.isArray(j)) {
            if (texts.length === 1 && typeof j[0] === 'string') res = [j[0].trim()];
            else if (j.length === texts.length) res = j.map((it) => (Array.isArray(it) ? String(it[0] || '') : String(it || '')).trim());
          }
        }
      } catch {}

      // Provider 2: translate.googleapis.com gtx GET directly from user IP (ACAO: *)
      if (!res) {
        try {
          const u = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(src)}&tl=${encodeURIComponent(target)}&dt=t&q=${encodeURIComponent(texts.join('\n'))}`;
          const r = await fetch(u);
          if (r.ok) {
            const j = await r.json();
            const full = Array.isArray(j && j[0]) ? j[0].map((seg) => (seg && seg[0]) || '').join('') : '';
            const sp = full.split('\n').map((x) => x.trim());
            if (sp.length) res = texts.map((orig, i) => sp[i] || orig);
          }
        } catch {}
      }

      if (!res) { okAll = false; return; }
      for (let k = 0; k < chunk.length; k++) out[chunk[k].idx] = res[k] || '';
    };

    // Translate up to 3 chunks concurrently so switching UI language is snappy
    for (let i = 0; i < chunks.length; i += 3) {
      await Promise.all(chunks.slice(i, i + 3).map(translateOneChunk));
      if (!okAll) break;
    }

    // Provider 3: Backend /api/translate fallback (multi-provider on server)
    if (!okAll) {
      const r = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target, source: src, lines: unique }),
      });
      if (!r.ok) throw new Error('translate failed');
      const d = await r.json();
      if (!Array.isArray(d.translations)) throw new Error('bad translate response');
      trUnique = d.translations;
    } else {
      trUnique = out;
    }

    if (_clientTrCache.size > 120) {
      const first = _clientTrCache.keys().next().value;
      if (first !== undefined) _clientTrCache.delete(first);
    }
    _clientTrCache.set(cKey, trUnique);
  }

  return lines.map((line) => {
    if (!line || line === '♪' || line === '…') return '';
    const i = uniqueMap.get(line);
    return i !== undefined ? (trUnique[i] || '') : '';
  });
}

function refreshAllLocalizedUI() {
  applyStaticI18n();
  if (typeof renderNav === 'function') renderNav();
  if (typeof renderSideQueue === 'function') renderSideQueue();
  if (typeof renderQueue === 'function') renderQueue();
  else if (typeof updateQueueTab === 'function') updateQueueTab();
  if (typeof updateLikeButtons === 'function') updateLikeButtons();
  if (typeof updateQualityButton === 'function') updateQualityButton();
  if (typeof applyKaraoke === 'function') applyKaraoke();
  if (typeof syncDrivingMode === 'function') syncDrivingMode();
  if (typeof syncAbLoopPill === 'function') syncAbLoopPill();
  if (typeof renderLyrics === 'function') renderLyrics();
  if (typeof Player !== 'undefined') {
    Player._relatedLoaded = false;
    if (typeof loadRelated === 'function' && (!Player.current || $('#np-related')?.classList.contains('active'))) {
      loadRelated(true);
    }
  }
  if (typeof route === 'function') route();
}

async function setAppLanguage(code, { silent = false } = {}) {
  const myReq = ++_langReqId;
  const info = langInfo(code);
  _appLang = info.code;
  store.set('lang', _appLang);
  if (I18N_PRESETS[_appLang]) {
    _activeDict = I18N_PRESETS[_appLang];
  } else if (I18N_PRESET_CODES.has(_appLang)) {
    const loaded = await loadPresetDict(_appLang);
    if (myReq !== _langReqId) return;
    _activeDict = loaded || I18N_BASE;
  } else {
    const cached = store.get('i18n_' + _appLang, null);
    if (isCompleteCachedDict(cached)) {
      _activeDict = cached;
    } else {
      const baseCached = (cached && typeof cached === 'object') ? cached : {};
      _activeDict = { ...I18N_BASE, ...baseCached };
      applyStaticI18n();
      if (!silent) toast(`${t('translating')} (${info.name})`);
      try {
        const allKeys = Object.keys(I18N_BASE);
        // Only translate missing keys when upgrading a partial cache, or all keys on fresh/old version
        const reuseOld = cached && cached._v === I18N_VERSION;
        const missingKeys = reuseOld
          ? allKeys.filter((k) => typeof baseCached[k] !== 'string' || !baseCached[k])
          : allKeys;
        const vals = missingKeys.map((k) => I18N_BASE[k]);
        const trVals = await translateLinesReliable(vals, _appLang, 'en');
        if (myReq !== _langReqId) return; // user switched to another language while translating
        if (Array.isArray(trVals) && trVals.length === missingKeys.length) {
          const built = reuseOld ? { ...baseCached } : {};
          missingKeys.forEach((k, i) => { built[k] = (trVals[i] || '').trim() || I18N_BASE[k]; });
          // Ensure every key exists before persisting
          allKeys.forEach((k) => { if (!built[k]) built[k] = I18N_BASE[k]; });
          built._v = I18N_VERSION;
          _activeDict = built;
          store.set('i18n_' + _appLang, built);
        }
      } catch {
        if (myReq !== _langReqId) return;
      }
    }
  }
  if (myReq !== _langReqId) return;
  refreshAllLocalizedUI();
  if (!silent) toast(`${t('language_changed')}: ${info.name}`);
}

/* On boot, if the user saved one of the 40 auto-translated languages and its cached
   dictionary is missing keys from a newer app version, refresh it silently in background. */
function ensureActiveLanguage() {
  const code = currentLang();
  if (I18N_PRESETS[code]) return;
  const cached = store.get('i18n_' + code, null);
  if (!isCompleteCachedDict(cached)) {
    setAppLanguage(code, { silent: true });
  } else if (I18N_PRESET_CODES.has(code)) {
    I18N_PRESETS[code] = cached;
  }
}

function openLanguageModal(mode = 'app') {
  const isLyrics = mode === 'lyrics';
  const selected = isLyrics ? (Player.lyricsLang || '') : currentLang();
  $('#modal-title').textContent = isLyrics ? t('choose_lyrics_lang') : t('choose_language');
  const body = $('#modal-body');
  body.innerHTML = `
    <input type="search" id="lang-search" class="lang-search-inp" placeholder="${esc(t('search_language'))}" autocomplete="off" />
    <div id="lang-list" class="lang-list"></div>
  `;
  const listEl = $('#lang-list', body);
  const searchEl = $('#lang-search', body);

  const renderList = (filter = '') => {
    const q = filter.trim().toLowerCase();
    const items = [];
    if (isLyrics && (!q || 'original off asli matikan'.includes(q))) {
      items.push(`<button type="button" class="lang-row${!selected ? ' active' : ''}" data-lang=""><span>${esc(t('original_off'))}</span><small>OFF</small></button>`);
    }
    for (const l of LANGUAGES) {
      if (q && !l.name.toLowerCase().includes(q) && !l.en.toLowerCase().includes(q) && !l.code.toLowerCase().includes(q)) continue;
      items.push(`<button type="button" class="lang-row${selected === l.code ? ' active' : ''}" data-lang="${esc(l.code)}"><span>${esc(l.name)}</span><small>${esc(l.en)}</small></button>`);
    }
    listEl.innerHTML = items.join('') || `<div class="empty-note" style="padding:20px 0">${esc(t('no_match'))}</div>`;
    $$('.lang-row', listEl).forEach((btn) => btn.addEventListener('click', () => {
      const code = btn.dataset.lang || '';
      $('#modal').classList.add('hidden');
      if (isLyrics) setLyricsTranslationLang(code);
      else setAppLanguage(code);
    }));
  };
  renderList('');
  searchEl.addEventListener('input', () => renderList(searchEl.value));
  $('#modal').classList.remove('hidden');
}
