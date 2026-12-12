/* Bre Music — Player state, YouTube IFrame / local audio dual engine, queue, watchdog, SponsorBlock & download */

/* ================= player state ================= */
const Player = {
  yt: null,
  ready: false,
  queue: [],
  index: -1,
  shuffle: false,
  repeat: 0, // 0 none, 1 all, 2 one
  lyrics: { synced: null, plain: null, source: null, lines: [], translatedLines: null, translatedPlain: null, translatedLang: '', romanizedLines: null, romanizedPlain: null },
  lyricsLang: store.get('lyrics_tl', ''),
  lyricsRoman: !!store.get('lyrics_rm', false),
  lyricsBrowseId: null,
  lyricsBrowseFor: null,
  relatedBrowseId: null,
  sleepTimer: null,
  sleepEndAt: 0,
  sleepEndOfTrack: false,
  sleepFadeOut: store.get('sleep_fade', true) !== false,
  speed: Number(store.get('music_speed', 1)) || 1,
  sbSegments: [],
  sbEnabled: store.get('sb_on', true),
  autoplay: store.get('autoplay', true), // when on, a radio queue is built after the current song
  hq: store.get('yt_hq', false), // false = adaptive YouTube Music audio, true = YouTube max quality
  dataSaver: !!store.get('data_saver', false),
  hqWifiOnly: !!store.get('hq_wifi_only', false),
  videoMode: false,
  _ducked: false,
  _sleepFaded: false,
  quality: 'default',
  muted: store.get('muted', false),
  preMuteVol: store.get('vol', 100), // volume to restore after unmute
  cued: false,
  context: '', // human label of where the queue came from (e.g. "Liked Songs")
  wantPlay: false, // true while the user intends playback; false after an explicit pause
  pipResumeTries: 0, // capped retries to resume a background-blocked play
  _lastCur: 0,
  _stuckSince: 0,
  _stallStep: 0,
  _lastPauseRetry: 0,
  _pauseRetries: 0,
  _errRetries: 0,
  pending: null, // song shown in Now Playing while previous track keeps playing
  loadId: 0,
  get current() { return this.queue[this.index] || null; },
};

/* Playback uses the official YouTube IFrame.
   Default: adaptive YouTube Music audio (no forced hd720 lock, prevents mobile stalls).
   Quality ON: YouTube max (1080p–4K) for the highest audio bitrate. */
const QUALITY_RANK = ['highres', 'hd2160', 'hd1440', 'hd1080', 'hd720', 'large', 'medium', 'small', 'tiny'];
const qualityRank = (q) => { const i = QUALITY_RANK.indexOf(q); return i < 0 ? 99 : i; };
function bestQuality() {
  if (!Player.yt || !Player.ready || !Player.yt.getAvailableQualityLevels) return 'highres';
  const levels = Player.yt.getAvailableQualityLevels() || [];
  return QUALITY_RANK.find((q) => levels.includes(q)) || levels[0] || 'highres';
}
function isOnWifi() {
  try {
    if (window.BreAndroid && typeof window.BreAndroid.isWifiConnected === 'function') {
      return !!window.BreAndroid.isWifiConnected();
    }
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (conn && conn.type) return conn.type === 'wifi' || conn.type === 'ethernet';
  } catch (_e) {}
  return true;
}
function shouldUseHq() {
  if (Player.dataSaver) return false;
  if (!Player.hq) return false;
  if (Player.hqWifiOnly && !isOnWifi()) return false;
  return true;
}
function suggestedQuality() {
  if (Player.dataSaver) return 'small';
  return shouldUseHq() ? 'highres' : 'default';
}
function applyPlaybackQuality() {
  if (!Player.yt || !Player.ready) return;
  if (Player.dataSaver) {
    Player.quality = 'small';
    try { Player.yt.setSize(256, 144); } catch (_e) {}
    try { Player.yt.setPlaybackQuality('small'); } catch (_e) {}
    return;
  }
  if (shouldUseHq()) {
    const best = bestQuality();
    Player.quality = best;
    try { Player.yt.setSize(1920, 1080); } catch (_e) {}
    try { Player.yt.setPlaybackQuality(best); } catch (_e) {}
  } else {
    // Adaptive bitrate: let YouTube smoothly step down on mobile 4G/flaky networks instead of stalling.
    Player.quality = 'default';
    try { Player.yt.setSize(320, 180); } catch (_e) {}
    try { Player.yt.setPlaybackQuality('default'); } catch (_e) {}
  }
}
function syncVideoOverlay() {
  const holder = $('#yt-holder');
  const btn = $('#np-video-btn');
  const artWrap = $('.np-art-wrap');
  const np = $('#nowplaying');
  const pane = $('#np-player');
  const canVideo = !!(Player.current && !isOfflineSong(Player.current));
  if (btn) {
    btn.classList.toggle('hidden', !canVideo);
    btn.classList.toggle('on', canVideo && Player.videoMode);
    const sp = btn.querySelector('span');
    if (sp) sp.textContent = Player.videoMode ? t('audio_mode') : t('video_mode');
  }
  const show = !!(canVideo && Player.videoMode && np && !np.classList.contains('hidden') && pane && pane.classList.contains('active') && artWrap);
  document.body.classList.toggle('video-mode', show);
  if (!holder) return;
  if (show) {
    const r = artWrap.getBoundingClientRect();
    if (r.width > 40 && r.height > 40) {
      holder.style.left = `${Math.round(r.left)}px`;
      holder.style.top = `${Math.round(r.top)}px`;
      holder.style.width = `${Math.round(r.width)}px`;
      holder.style.height = `${Math.round(r.height)}px`;
      holder.classList.add('video-visible');
      return;
    }
  }
  holder.classList.remove('video-visible');
  holder.style.left = '';
  holder.style.top = '';
  holder.style.width = '';
  holder.style.height = '';
}
function toggleVideoMode() {
  if (!Player.current || isOfflineSong(Player.current)) {
    toast(t('play_song_first'));
    return;
  }
  Player.videoMode = !Player.videoMode;
  syncVideoOverlay();
  syncNpMore();
  toast(Player.videoMode ? t('video_mode') : t('audio_mode'));
}
window.addEventListener('resize', () => { if (Player.videoMode) syncVideoOverlay(); });
function updateQualityButton() {
  const btn = $('#np-quality');
  if (!btn) return;
  btn.classList.toggle('on', !!Player.hq);
  const span = btn.querySelector('span');
  if (span) span.textContent = Player.hq ? t('quality_max') : t('quality');
  btn.title = Player.hq
    ? `${t('quality')} · ${t('quality_max')}`
    : `${t('quality')} · ${t('quality_ytm')}`;
  document.body.classList.toggle('hq-audio', !!Player.hq);
  syncNpMore();
}
function toggleQuality() {
  Player.hq = !Player.hq;
  store.set('yt_hq', Player.hq);
  updateQualityButton();
  toast(Player.hq ? `${t('quality')} · ${t('quality_max')}` : `${t('quality')} · ${t('quality_ytm')}`);
  if (Player.cued || isOfflineSong() || !Player.yt || !Player.ready || !Player.current) {
    applyPlaybackQuality();
    return;
  }
  const t = (Player.yt.getCurrentTime && Player.yt.getCurrentTime()) || 0;
  Player.yt.loadVideoById({
    videoId: Player.current.videoId,
    startSeconds: t,
    suggestedQuality: suggestedQuality(),
  });
  applyPlaybackQuality();
  setTimeout(applyPlaybackQuality, 400);
  setTimeout(applyPlaybackQuality, 1600);
}

window.onYouTubeIframeAPIReady = () => {
  Player.yt = new YT.Player('yt-player', {
    height: '320', width: '180',
    host: 'https://www.youtube.com',
    playerVars: {
      playsinline: 1,
      controls: 0,
      disablekb: 1,
      origin: location.origin,
      modestbranding: 1,
      rel: 0,
      iv_load_policy: 3,
      fs: 0,
    },
    events: {
      onReady: () => {
        Player.ready = true;
        applyVolumeUI(); // apply saved volume, honoring mute state
        applyPlaybackQuality();
        try {
          const iframe = Player.yt.getIframe && Player.yt.getIframe();
          if (iframe) iframe.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share');
        } catch (_e) {}
      },
      onStateChange: (e) => {
        if (e.data === YT.PlayerState.ENDED) {
          try {
            const vid = Player.yt.getVideoData && Player.yt.getVideoData().video_id;
            if (vid && Player.current && vid !== Player.current.videoId) return;
          } catch (_e) {}
          Player._stuckSince = 0;
          Player._stallStep = 0;
          nextTrack(true);
        }
        if (e.data === YT.PlayerState.PLAYING) {
          setTimeout(maybeRetryLyrics, 600);
          if (Player.hq) applyPlaybackQuality();
          Player.pipResumeTries = 0;
          Player._pauseRetries = 0;
          Player._errRetries = 0;
          Player._stuckSince = 0;
          Player._stallStep = 0;
        }
        const visuallyPlaying = e.data === YT.PlayerState.PLAYING || (e.data === YT.PlayerState.BUFFERING && Player.wantPlay);
        document.body.classList.toggle('paused', !visuallyPlaying);
        renderPlayButtons();
        syncPipVideo(); // keep the system PiP play/pause icon in step with the music
        if (e.data === YT.PlayerState.PLAYING || e.data === YT.PlayerState.PAUSED) {
          syncAndroidMedia();
          syncAndroidPlayback(true);
        }
      },
      onPlaybackQualityChange: (e) => {
        if (!Player.hq) return;
        const best = bestQuality();
        if (e.data && qualityRank(e.data) > qualityRank(best)) applyPlaybackQuality();
      },
      onError: (e) => {
        const code = e && e.data;
        // Transient HTML5 / decoder glitch (2 or 5): retry once from current timestamp before skipping.
        if ((code === 2 || code === 5) && Player.current && Player._errRetries < 1) {
          Player._errRetries++;
          const cur = (Player.yt && Player.yt.getCurrentTime && Player.yt.getCurrentTime()) || 0;
          try {
            Player.yt.loadVideoById({ videoId: Player.current.videoId, startSeconds: Math.max(0, cur), suggestedQuality: suggestedQuality() });
            Player.yt.playVideo();
            return;
          } catch (_e) {}
        }
        Player._errRetries = 0;
        toast(t('track_unavailable'));
        setTimeout(() => nextTrack(true), 800);
      },
    },
  });
};
(() => { const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s); })();

function playSong(song, queue = null, index = null, context = '') {
  if (!song || !song.videoId) return;
  song = normalizeSong(song);
  Player.cued = false;
  Player.pending = null;
  Player.context = context || '';
  Player._npDismissed = false; // explicit new playback — allow the desktop panel to show
  if (queue) {
    Player.queue = queue.map((q) => Object.assign({}, normalizeSong(q), { _user: false }));
    let idx = (index !== null && index !== undefined) ? index : queue.findIndex((q) => q.videoId === song.videoId);
    if (!Number.isFinite(idx) || idx < 0) idx = 0;
    Player.index = idx;
  } else { Player.queue = [Object.assign({}, song, { _user: false })]; Player.index = 0; }
  startCurrent();
  // Podcast episodes never get a music radio / lyrics lookup. Standalone song → build a radio queue.
  // Collection (playlist/album/liked) → keep the queue exactly as the collection, only fetch
  // lyrics/related ids (never inject radio tracks).
  if (song.podcast) return;
  if (!queue || queue.length <= 1) fetchQueue(song, { radio: !context });
  else fetchQueue(song, { radio: false });
}

function userQueueCount() {
  return Player.queue.filter((q, i) => i > Player.index && q._user).length;
}
function alreadyQueued(videoId) {
  return Player.queue.some((q, i) => i > Player.index && q._user && q.videoId === videoId);
}
function queueSong(song, playNext = false) {
  if (!song || !song.videoId) return;
  const s = Object.assign({}, normalizeSong(song), { _user: true });
  if (!Player.current) { playSong(s); return; }
  if (!playNext && alreadyQueued(song.videoId)) {
    toast(t('already_in_queue'));
    renderQueue();
    return;
  }
  if (playNext) {
    Player.queue.splice(Player.index + 1, 0, s);
    toast(t('playing_next'));
  } else {
    let i = Player.index + 1;
    while (i < Player.queue.length && Player.queue[i]._user) i++;
    Player.queue.splice(i, 0, s);
    toast(t('added_queue'));
  }
  renderQueue();
}
function removeQueued(i) {
  if (i === Player.index || i < 0 || i >= Player.queue.length) return;
  if (i < Player.index) Player.index--;
  Player.queue.splice(i, 1);
  renderQueue();
}
function clearUserQueue() {
  Player.queue = Player.queue.filter((q, i) => i <= Player.index || !q._user);
  renderQueue();
  toast(t('queue_cleared'));
}
function slimSong(s) {
  if (!s || !s.videoId) return null;
  return {
    videoId: s.videoId,
    _offlineId: s._offlineId || undefined,
    title: s.title || '',
    artist: s.artist || s.subtitle || '',
    thumbnail: s.thumbnail || '',
    duration: s.duration || '',
    playlistId: s.playlistId || '',
    podcast: s.podcast ? true : undefined,
    _user: !!s._user,
  };
}
function persistQueue() {
  try {
    if (!Player.queue.length) {
      localStorage.removeItem('smw_qstate');
      return;
    }
    const start = Player.queue.length > 80 ? Math.max(0, Math.min(Player.index - 5, Player.queue.length - 80)) : 0;
    const q = Player.queue.slice(start, start + 80).map(slimSong).filter(Boolean);
    store.set('qstate', {
      queue: q,
      index: Math.min(Math.max(0, Player.index - start), q.length - 1),
      shuffle: !!Player.shuffle,
      repeat: Player.repeat || 0,
      speed: Player.speed || 1,
      context: Player.context || '',
    });
  } catch (_e) {}
}
function restoreQueue() {
  const st = store.get('qstate', null);
  if (!st || !Array.isArray(st.queue) || !st.queue.length) return false;
  Player.queue = st.queue.map((s) => Object.assign({}, normalizeSong(s), { _user: !!s._user }));
  Player.index = Math.min(Math.max(0, Number(st.index) || 0), Player.queue.length - 1);
  Player.shuffle = !!st.shuffle;
  Player.repeat = (st.repeat === 1 || st.repeat === 2) ? st.repeat : 0;
  if (typeof st.speed === 'number' && st.speed > 0) Player.speed = st.speed;
  Player.context = typeof st.context === 'string' ? st.context : '';
  Player.cued = true;
  Player.pending = null;
  const s = Player.current;
  if (!s) return false;
  const loadId = ++Player.loadId;
  if (!isOfflineSong(s)) {
    const tryCue = () => {
      if (loadId !== Player.loadId) return;
      if (!Player.ready) return setTimeout(tryCue, 300);
      try {
        Player.yt.cueVideoById({ videoId: s.videoId, startSeconds: podResume(s) || undefined, suggestedQuality: suggestedQuality() });
        Player.yt.setPlaybackRate(Player.speed);
      } catch (_e) {}
    };
    tryCue();
  }
  renderNowPlaying();
  renderQueue();
  updateLikeButtons();
  renderPlayButtons();
  $('#miniplayer').classList.remove('hidden');
  document.body.classList.add('has-player', 'paused');
  syncPodcastMode();
  document.title = `${s.title} • Bre Music`;
  applyTint(s.videoId || s.title);
  const shOn = Player.shuffle;
  $('#mini-shuffle') && $('#mini-shuffle').classList.toggle('on', shOn);
  $('#np-shuffle') && $('#np-shuffle').classList.toggle('on', shOn);
  const on = Player.repeat > 0;
  const ic = icon(Player.repeat === 2 ? 'i-repeat-1' : 'i-repeat');
  [$('#mini-repeat'), $('#np-repeat')].forEach((b) => {
    if (!b) return;
    b.classList.toggle('on', on);
    b.innerHTML = ic;
  });
  const sp = $('#np-speed span');
  if (sp) sp.textContent = Player.speed + '×';
  return true;
}
function moveQueued(i, dir) {
  const to = i + dir;
  if (!Number.isFinite(i) || i <= Player.index || to <= Player.index) return;
  if (to >= Player.queue.length) return;
  if (!Player.queue[i] || !Player.queue[i]._user) return;
  if (!Player.queue[to] || !Player.queue[to]._user) return;
  const [item] = Player.queue.splice(i, 1);
  Player.queue.splice(to, 0, item);
  renderQueue();
}

const localAudio = () => $('#local-audio');
let _localObjUrl = null;
function isOfflineSong(s = Player.current) { return !!(s && s._offlineId); }
function stopLocalAudio() {
  const a = localAudio();
  if (!a) return;
  try { a.pause(); a.removeAttribute('src'); a.load(); } catch (_e) {}
  if (_localObjUrl) { try { URL.revokeObjectURL(_localObjUrl); } catch (_e) {} _localObjUrl = null; }
}
function activeCurrentTime() {
  if (isOfflineSong()) return (localAudio() && localAudio().currentTime) || 0;
  return (Player.yt && Player.ready && Player.yt.getCurrentTime && Player.yt.getCurrentTime()) || 0;
}
function activeDuration() {
  if (isOfflineSong()) {
    const d = localAudio() && localAudio().duration;
    return Number.isFinite(d) ? d : 0;
  }
  return (Player.yt && Player.ready && Player.yt.getDuration && Player.yt.getDuration()) || 0;
}
function activeIsPlaying() {
  if (isOfflineSong()) {
    const a = localAudio();
    return !!(a && !a.paused && !a.ended);
  }
  if (!Player.yt || !Player.ready || !Player.yt.getPlayerState) return false;
  const st = Player.yt.getPlayerState();
  const ps = window.YT && window.YT.PlayerState;
  const PLAYING = ps ? ps.PLAYING : 1;
  const BUFFERING = ps ? ps.BUFFERING : 3;
  return st === PLAYING || (st === BUFFERING && Player.wantPlay && !Player.cued);
}
function activeSeekTo(sec) {
  const tSec = Math.max(0, Number(sec) || 0);
  if (isOfflineSong()) {
    const a = localAudio();
    if (a) a.currentTime = tSec;
    syncAndroidPlayback(true);
    return;
  }
  if (Player.yt && Player.ready) { try { Player.yt.seekTo(tSec, true); } catch (_e) {} }
  syncAndroidPlayback(true);
  if (typeof RoomSync !== 'undefined' && RoomSync.onHostPlaybackChange) RoomSync.onHostPlaybackChange();
}

let _lastWidgetExtraKey = '';
function syncWidgetExtra(lyricLine) {
  if (!window.BreAndroid || typeof window.BreAndroid.updateWidgetExtra !== 'function') return;
  const s = Player.current;
  const liked = !!(s && Library.isFav(s.videoId));
  const line = lyricLine !== undefined ? String(lyricLine || '') : String(Player._lastWidgetLyric || '');
  Player._lastWidgetLyric = line;
  const key = `${liked ? 1 : 0}|${line}`;
  if (key === _lastWidgetExtraKey) return;
  _lastWidgetExtraKey = key;
  try { window.BreAndroid.updateWidgetExtra(liked, line.slice(0, 120)); } catch (_e) {}
}

let _lastAndroidMediaKey = '';
let _lastAndroidPosSync = 0;
function syncAndroidMedia() {
  if (!window.BreAndroid || typeof window.BreAndroid.updateMediaState !== 'function') return;
  const s = Player.current;
  if (!s) return;
  const title = displayTitle(s.title) || s.title || 'Bre Music';
  const artist = s.artist || s.subtitle || '';
  const artUrl = s.thumbnail && String(s.thumbnail).startsWith('http') ? s.thumbnail : '';
  const playing = activeIsPlaying();
  const key = `${title}|${artist}|${artUrl}|${playing}`;
  if (key === _lastAndroidMediaKey) return;
  _lastAndroidMediaKey = key;
  try { window.BreAndroid.updateMediaState(title, artist, artUrl, playing); } catch (_e) {}
  syncAndroidPlayback(true);
}
function syncAndroidPlayback(force = false) {
  const s = Player.current;
  if (!s) return;
  const now = Date.now();
  if (!force && now - _lastAndroidPosSync < 4000) return;
  const cur = activeCurrentTime();
  const dur = activeDuration();
  const playing = activeIsPlaying();
  const spd = Number(Player.speed) || 1;
  _lastAndroidPosSync = now;
  if ('mediaSession' in navigator && typeof navigator.mediaSession.setPositionState === 'function' && dur > 0) {
    try {
      navigator.mediaSession.setPositionState({
        duration: dur,
        playbackRate: spd,
        position: Math.min(cur, dur),
      });
    } catch (_e) {}
  }
  if (window.BreAndroid && typeof window.BreAndroid.updateMediaPlayback === 'function' && dur > 0) {
    try { window.BreAndroid.updateMediaPlayback(Math.round(cur * 1000), Math.round(dur * 1000), playing, spd); } catch (_e) {}
  }
}

window.__breMediaCmd = (cmd) => {
  if (cmd === 'play') userPlay();
  else if (cmd === 'pause') userPause();
  else if (cmd === 'toggle') togglePlay();
  else if (cmd === 'next') nextTrack(false);
  else if (cmd === 'prev') prevTrack();
  else if (cmd === 'like') { if (Player.current) Library.toggleFav(Player.current); }
  else if (cmd === 'duck:on') {
    Player._ducked = true;
    applyVolumeUI({ syncNative: false });
  } else if (cmd === 'duck:off') {
    Player._ducked = false;
    applyVolumeUI({ syncNative: false });
  } else if (typeof cmd === 'string' && cmd.startsWith('seek:')) {
    const ms = Number(cmd.slice(5));
    if (Number.isFinite(ms) && ms >= 0) activeSeekTo(ms / 1000);
  }
};
window.__breExternalLink = (rawUrl) => {
  const url = String(rawUrl || '').trim();
  if (!url) return;
  try {
    const u = new URL(url);
    if (u.hash && u.hash.startsWith('#/')) {
      go(u.hash);
      return;
    }
  } catch (_e) {}
  if (typeof importFromLink === 'function') {
    importFromLink(url).catch((e) => toast('Import failed: ' + (e && e.message ? e.message : 'invalid link')));
  }
};
window.__breShortcut = (hash) => {
  const h = String(hash || '').trim();
  if (h.startsWith('#/')) go(h);
};
window.__breAudioOutputChange = (isExternal) => {
  const prof = isExternal ? 'headset' : 'speaker';
  Player._eqProfile = prof;
  if (typeof applyEqualizer === 'function') applyEqualizer();
};

/* ================= podcast helpers ================= */
function syncPodcastMode() {
  document.body.classList.toggle('podcast-mode', !!(Player.current && Player.current.podcast));
}
function podResume(s) {
  if (!s || !s.podcast) return 0;
  const p = Number((store.get('podpos', {}) || {})[s.videoId]) || 0;
  return p > 10 ? p : 0;
}
function savePodPos(vid, cur, dur) {
  const now = Date.now();
  if (now - (Player._podSaveAt || 0) < 4000) return;
  Player._podSaveAt = now;
  const m = store.get('podpos', {}) || {};
  if (dur && (dur - cur < 25 || cur / dur >= 0.95)) {
    delete m[vid];
    Library.markPodDone(vid, true);
  } else if (cur > 5) {
    delete m[vid];
    m[vid] = Math.floor(cur);
  }
  const keys = Object.keys(m);
  if (keys.length > 200) keys.slice(0, keys.length - 200).forEach((k) => delete m[k]);
  store.set('podpos', m);
}
function speedForSong(s) {
  const key = s && s.podcast ? 'podcast_speed' : 'music_speed';
  const v = Number(store.get(key, 1));
  return Number.isFinite(v) && v >= 0.5 && v <= 2 ? v : 1;
}
function seekBy(delta) {
  if (Player.cued || !Player.current) return;
  const dur = activeDuration();
  let to = activeCurrentTime() + delta;
  if (dur) to = Math.min(to, Math.max(0, dur - 1));
  activeSeekTo(Math.max(0, to));
}

function startCurrent() {
  Player.cued = false;
  Player.pending = null;
  Player.abLoop = { a: null, b: null };
  Player._cfAdvancing = false;
  if (Player._cfFaded) {
    Player._cfFaded = false;
    applyVolumeUI({ syncNative: false });
  }
  syncAbLoopPill();
  const s = Player.current;
  if (!s) return;
  Player.speed = speedForSong(s);
  const spEl = $('#np-speed span');
  if (spEl) spEl.textContent = Player.speed + '×';
  const loadId = ++Player.loadId;

  if (isOfflineSong(s)) {
    if (Player.yt && Player.ready) { try { Player.yt.pauseVideo(); } catch (_e) {} }
    stopLocalAudio();
    Player.wantPlay = true;
    (async () => {
      try {
        const rec = await OfflineDB.get(s._offlineId);
        if (loadId !== Player.loadId) return;
        if (!rec || !rec.blob) { toast('File offline tidak ditemukan'); return; }
        const a = localAudio();
        if (!a) return;
        _localObjUrl = URL.createObjectURL(rec.blob);
        a.src = _localObjUrl;
        a.playbackRate = Player.speed || 1;
        const vol = Player.muted ? 0 : Number(store.get('vol', 100));
        a.volume = hasNativeVolume() ? (vol > 0 ? 1 : 0) : Math.max(0, Math.min(1, vol / 100));
        ensureOfflineAnalyser();
        await a.play();
        document.body.classList.remove('paused');
        renderPlayButtons();
      } catch (_e) {
        toast('Gagal memutar file offline');
      }
    })();
  } else {
    stopLocalAudio();
    const tryPlay = () => {
      if (loadId !== Player.loadId) return;
      if (!Player.ready) return setTimeout(tryPlay, 300);
      Player.wantPlay = true;
      Player.pipResumeTries = 0;
      Player._lastCur = 0;
      Player._stuckSince = Date.now();
      Player._stallStep = 0;
      Player._pauseRetries = 0;
      Player._errRetries = 0;
      const resumeAt = podResume(s);
      Player.yt.loadVideoById({ videoId: s.videoId, startSeconds: resumeAt || undefined, suggestedQuality: suggestedQuality() });
      if (resumeAt) toast(`${t('resuming_from')} ${fmtTime(resumeAt)}`);
      Player.yt.setPlaybackRate(Player.speed);
      Player.yt.playVideo();
      if (Player.hq) applyPlaybackQuality();
    };
    tryPlay();
  }

  if (!isOfflineSong(s)) Library.pushHistory(s);
  Player.lyrics = { synced: null, plain: null, source: null, lines: [], translatedLines: null, translatedPlain: null, translatedLang: '', romanizedLines: null, romanizedPlain: null };
  Player._lyricsRetried = false;
  Player._lyricsDur = 0;
  lastLyricIdx = -1;
  syncPodcastMode();
  syncVideoOverlay();
  syncFloatLyric('');
  syncWidgetExtra('');
  if (typeof syncDrivingLyrics === 'function') syncDrivingLyrics(true);
  if (typeof RoomSync !== 'undefined' && RoomSync.onHostPlaybackChange) RoomSync.onHostPlaybackChange();
  autoOpenNowPlayingDesktop(); // desktop: reveal the side panel when playback starts
  renderNowPlaying();
  renderQueue();
  updateLikeButtons();
  $('#miniplayer').classList.remove('hidden');
  document.body.classList.add('has-player');
  document.title = `${s.title} • Bre Music`;
  applyTint(s.videoId || s.title);
  syncAndroidMedia();
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: s.title, artist: s.artist || '',
      artwork: s.thumbnail ? [{ src: s.thumbnail, sizes: '544x544' }] : [],
    });
    const setHandler = (action, fn) => {
      try { navigator.mediaSession.setActionHandler(action, fn); } catch (_e) {} // ignore unsupported actions
    };
    setHandler('previoustrack', prevTrack);
    setHandler('nexttrack', () => nextTrack(false));
    setHandler('seekbackward', s.podcast ? () => seekBy(-15) : null);
    setHandler('seekforward', s.podcast ? () => seekBy(30) : null);
    setHandler('seekto', (details) => {
      if (details && Number.isFinite(details.seekTime)) activeSeekTo(details.seekTime);
    });
    setHandler('play', userPlay);
    setHandler('pause', userPause);
  }
  // Reset browse IDs BEFORE fetching lyrics so the previous song's browseId never leaks to the new track!
  Player.relatedBrowseId = null;
  Player.lyricsBrowseId = null;
  Player.lyricsBrowseFor = null;
  if (s.podcast) renderLyrics(); else loadLyrics(s);
  if (!isOfflineSong(s)) loadSponsorBlock(s.videoId);
  else Player.sbSegments = [];
  $('#related-list').innerHTML = `<div class="loading-note">${esc(t(s.podcast ? 'podcast_no_related' : 'loading'))}</div>`;
  Player._relatedLoaded = false;
  if (!isOfflineSong(s) && $('#np-related').classList.contains('active') && !$('#nowplaying').classList.contains('hidden')) {
    setTimeout(() => loadRelated(true), 150);
  }
}

async function fetchQueue(song, opts = {}) {
  if (song && song.podcast) return;
  const buildRadio = opts.radio !== false;
  const vid = song && song.videoId;
  const loadId = Player.loadId;
  Player._queueFetching = true;
  try {
    const d = await api(`/api/next?videoId=${encodeURIComponent(song.videoId)}${song.playlistId ? `&playlistId=${encodeURIComponent(song.playlistId)}` : ''}`);
    if (Player.cued || loadId !== Player.loadId) return;
    if (!vid || !Player.current || Player.current.videoId !== vid) return;
    Player.lyricsBrowseId = d.lyricsBrowseId;
    Player.lyricsBrowseFor = vid;
    Player.relatedBrowseId = d.relatedBrowseId;
    // Autoplay off: skip building the radio queue (lyrics/related still load above).
    if (buildRadio && Player.autoplay && d.queue && d.queue.length > 1) {
      const current = Player.current;
      const userUpcoming = Player.queue.filter((q, i) => i > Player.index && q._user);
      const radio = d.queue
        .filter((q) => q.videoId && q.videoId !== (current && current.videoId))
        .filter((q) => !userUpcoming.some((u) => u.videoId === q.videoId))
        .filter((q) => !Library.isBlocked(q))
        .map((q) => Object.assign({}, normalizeSong(q), { artist: q.artist, _user: false }));
      Player.queue = [current, ...userUpcoming, ...radio].filter(Boolean);
      Player.index = 0;
      renderQueue();
    }
    if (!Player.lyrics.synced && !Player.lyrics.plain) loadLyrics(Player.current, { silent: true });
  } catch (e) { console.warn('queue fail', e); }
  finally {
    if (loadId === Player.loadId) Player._queueFetching = false;
  }
}

function nextTrack(auto) {
  if (Player.cued) {
    if (auto) return;
    togglePlay();
    return;
  }
  if (auto && Player.sleepEndOfTrack) {
    Player.sleepEndOfTrack = false;
    clearSleepTimerState();
    userPause();
    toast(t('sleep_paused'));
    return;
  }
  if (Player.repeat === 2 && auto) { activeSeekTo(0); userPlay(); return; }
  if (!Player.queue.length) return;
  let ni;
  if (Player.shuffle) {
    const userNext = Player.queue.findIndex((q, i) => i > Player.index && q._user);
    if (userNext >= 0) ni = userNext;
    else {
      const others = Player.queue.map((_, i) => i).filter((i) => i !== Player.index);
      if (!others.length) {
        if (Player.repeat === 1) ni = Player.index;
        else return;
      } else ni = others[Math.floor(Math.random() * others.length)];
    }
  } else ni = Player.index + 1;
  if (ni >= Player.queue.length) {
    if (Player.repeat === 1) ni = 0;
    else return;
  }
  Player.index = ni;
  startCurrent();
}
function prevTrack() {
  if (Player.cued) { togglePlay(); return; }
  if (activeCurrentTime() > 4) { activeSeekTo(0); return; }
  if (Player.index > 0) { Player.index--; startCurrent(); }
  else activeSeekTo(0);
}
/* Explicit intent. userPlay/userPause record what the user wants so the PiP
   background-resume loop never fights a deliberate pause. */
function userPlay() {
  Player.wantPlay = true;
  Player.pipResumeTries = 0;
  Player._stuckSince = Date.now();
  Player._stallStep = 0;
  Player._pauseRetries = 0;
  if (isOfflineSong()) {
    const a = localAudio();
    if (a) { a.play().catch(() => {}); }
    document.body.classList.remove('paused');
    renderPlayButtons();
    return;
  }
  if (!Player.yt || !Player.ready) return;
  try { Player.yt.playVideo(); } catch (_e) {}
  if (typeof RoomSync !== 'undefined' && RoomSync.onHostPlaybackChange) RoomSync.onHostPlaybackChange();
}
function userPause() {
  Player.wantPlay = false;
  Player._pauseRetries = 0;
  if (isOfflineSong()) {
    const a = localAudio();
    if (a) { try { a.pause(); } catch (_e) {} }
    document.body.classList.add('paused');
    renderPlayButtons();
    if (typeof RoomSync !== 'undefined' && RoomSync.onHostPlaybackChange) RoomSync.onHostPlaybackChange();
    return;
  }
  if (Player.yt && Player.ready) { try { Player.yt.pauseVideo(); } catch (_e) {} }
  document.body.classList.add('paused');
  renderPlayButtons();
  if (typeof RoomSync !== 'undefined' && RoomSync.onHostPlaybackChange) RoomSync.onHostPlaybackChange();
}
function togglePlay() {
  if (!Player.current) return;
  if (Player.cued) {
    const s = Player.current;
    const hasRadio = Player.queue.some((q, i) => i > Player.index && !q._user);
    startCurrent();
    if (!isOfflineSong(s)) fetchQueue(s, { radio: !hasRadio && !Player.context });
    return;
  }
  if (activeIsPlaying()) userPause();
  else userPlay();
}
function playPendingSong() {
  const s = Player.pending;
  if (!s || !s.videoId) return togglePlay();
  Player.pending = null;
  Player.context = ''; // picked a standalone song — no collection context
  const userUpcoming = Player.queue.filter((q, i) => i > Player.index && q._user);
  Player.queue = [Object.assign({}, normalizeSong(s), { _user: false })].concat(userUpcoming);
  Player.index = 0;
  startCurrent();
  fetchQueue(s);
}
function toggleNowPlayingPlay() {
  if (isPreviewing()) {
    playPendingSong();
    return;
  }
  togglePlay();
}

/* progress loop + playback stall watchdog */
let _lastTick = null;
setInterval(() => {
  if (!Player.current) return;
  const offline = isOfflineSong();
  if (!offline && (!Player.yt || !Player.ready || !Player.yt.getDuration)) return;
  const cur = activeCurrentTime();
  const state = offline ? (activeIsPlaying() ? 1 : 2) : (Player.yt.getPlayerState ? Player.yt.getPlayerState() : -1);
  const playing = offline ? activeIsPlaying() : (state === YT.PlayerState.PLAYING);
  const now = Date.now();
  if (playing && _lastTick && !offline) Library.addListenTime(Player.current.videoId, Math.min(2, (now - _lastTick) / 1000));
  _lastTick = now;
  const dur = activeDuration();
  if (playing && !offline && Player.current.podcast) savePodPos(Player.current.videoId, cur, dur);
  if (dur > 0) syncAndroidPlayback(false);
  // Watchdog (YouTube stream only): recover from sudden buffering stalls or unexpected mobile pauses.
  if (!offline && Player.wantPlay && !Player.cued) {
    if (Math.abs(cur - (Player._lastCur || 0)) > 0.15) {
      Player._lastCur = cur;
      Player._stuckSince = 0;
      Player._stallStep = 0;
      Player._pauseRetries = 0;
    } else if (state === YT.PlayerState.PAUSED) {
      // Unexpected pause (WebView / network / audio blip) — retry play smoothly up to 5 times.
      if (Player._pauseRetries < 5 && now - (Player._lastPauseRetry || 0) >= 600) {
        Player._pauseRetries++;
        Player._lastPauseRetry = now;
        try { Player.yt.playVideo(); } catch (_e) {}
      }
    } else if (state === YT.PlayerState.BUFFERING || state === YT.PlayerState.UNSTARTED || playing) {
      if (!Player._stuckSince) Player._stuckSince = now;
      const stuckMs = now - Player._stuckSince;
      if (stuckMs >= 7000 && Player._stallStep === 0) {
        Player._stallStep = 1;
        try {
          Player.yt.seekTo(Math.max(0, cur), true);
          Player.yt.playVideo();
        } catch (_e) {}
      } else if (stuckMs >= 14500 && Player._stallStep === 1) {
        Player._stallStep = 2;
        toast(t('reconnecting'));
        try {
          Player.yt.loadVideoById({
            videoId: Player.current.videoId,
            startSeconds: Math.max(0, cur),
            suggestedQuality: suggestedQuality(),
          });
          Player.yt.setPlaybackRate(Player.speed);
          Player.yt.playVideo();
        } catch (_e) {}
      } else if (stuckMs >= 25000 && Player._stallStep === 2) {
        Player._stallStep = 3;
        if (navigator.onLine) {
          toast(t('track_stalled_skip'));
          nextTrack(true);
        }
      }
    }
  } else {
    Player._stuckSince = 0;
    Player._stallStep = 0;
  }
  // A-B Loop check
  if (playing && Player.abLoop && Player.abLoop.a !== null && Player.abLoop.b !== null && cur >= Player.abLoop.b) {
    activeSeekTo(Player.abLoop.a);
    return;
  }
  // Sleep timer live countdown badge & 5-second smooth fade-out
  const sleepBadge = $('#np-sleep-badge');
  if (Player.sleepEndAt > 0) {
    const leftMs = Player.sleepEndAt - now;
    if (sleepBadge) {
      sleepBadge.classList.remove('hidden');
      sleepBadge.textContent = leftMs > 60000 ? `${Math.ceil(leftMs / 60000)}m` : `${Math.max(1, Math.ceil(leftMs / 1000))}s`;
    }
    if (leftMs <= 0) {
      clearSleepTimerState();
      userPause();
      applyVolumeUI({ syncNative: false });
      toast(t('sleep_paused'));
    } else if (Player.sleepFadeOut && leftMs <= 5000 && playing && !Player.muted) {
      Player._sleepFaded = true;
      const baseVol = hasNativeVolume() ? 100 : (Number(store.get('vol', 100)) || 0);
      const effVol = Math.max(4, Math.round(baseVol * (leftMs / 5000)));
      if (offline) {
        const la = localAudio();
        if (la) la.volume = effVol / 100;
      } else if (Player.yt && Player.ready) {
        try { Player.yt.setVolume(effVol); } catch (_e) {}
      }
    }
  } else if (Player.sleepEndOfTrack) {
    if (sleepBadge) { sleepBadge.classList.remove('hidden'); sleepBadge.textContent = '1×'; }
  } else {
    if (sleepBadge) sleepBadge.classList.add('hidden');
    if (Player._sleepFaded) { Player._sleepFaded = false; applyVolumeUI({ syncNative: false }); }
  }
  // Crossfade smooth volume ramp (respects mute, user saved volume, podcasts & A-B loop)
  const cfSec = Number(store.get('crossfade', 0)) || 0;
  const abActive = !!(Player.abLoop && Player.abLoop.a !== null && Player.abLoop.b !== null);
  const allowCrossfade = playing && cfSec > 0 && !Player.current.podcast && !abActive && dur > cfSec * 2 + 4 && !Player.muted;
  if (allowCrossfade) {
    const baseVol = hasNativeVolume() ? 100 : (Number(store.get('vol', 100)) || 0);
    const fadeInDur = Math.min(3, cfSec);
    const rem = dur - cur;
    let factor = 1;
    if (cur < fadeInDur) factor = Math.max(0.08, cur / fadeInDur);
    else if (rem < cfSec) factor = Math.max(0.05, rem / cfSec);
    if (factor < 1 || Player._cfFaded) {
      Player._cfFaded = factor < 1;
      const effVol = Math.round(baseVol * factor);
      if (offline) {
        const la = localAudio();
        if (la) la.volume = Math.max(0, Math.min(1, effVol / 100));
      } else if (Player.yt && Player.ready) {
        try { Player.yt.setVolume(effVol); } catch (_e) {}
      }
    }
    if (rem <= 0.45 && !Player._cfAdvancing && Player.repeat !== 2) {
      Player._cfAdvancing = true;
      nextTrack(true);
      return;
    }
  } else if (Player._cfFaded) {
    Player._cfFaded = false;
    applyVolumeUI({ syncNative: false });
  }
  // SponsorBlock auto-skip
  if (playing && !offline && Player.yt && Player.ready && Player.sbEnabled && Player.sbSegments.length) {
    const seg = Player.sbSegments.find((g) => cur >= g.start && cur < g.end - 0.3);
    if (seg) {
      // if the segment runs to (near) the end of the track, don't seek past it —
      // just advance to the next track instead of landing in dead air
      if (dur && seg.end >= dur - 1) {
        nextTrack(true);
      } else {
        Player.yt.seekTo(seg.end, true);
        syncAndroidPlayback(true);
        toast(`⏩ Skipped ${seg.category.replace(/_/g, ' ')} (SponsorBlock)`);
      }
    }
  }
  const pct = dur ? (cur / dur) * 100 : 0;
  $('#mini-progress-fill').style.width = pct + '%';
  const knob = $('.pb-knob');
  if (knob) knob.style.left = pct + '%';
  $('#mini-cur').textContent = fmtTime(cur);
  $('#mini-dur').textContent = fmtTime(dur);
  if (!isPreviewing() && !seekDragging) {
    $('#np-range').value = dur ? Math.round((cur / dur) * 1000) : 0;
    $('#np-cur').textContent = fmtTime(cur);
    $('#np-dur').textContent = fmtTime(dur);
  }
  if (!isPreviewing()) updateLyricHighlight(cur);
  syncFloatProgress(pct);
  if (Player.floatOn) drawPipFrame(); // reads current time itself; no arg needed
}, 400);

function renderPlayButtons() {
  const actuallyPlaying = activeIsPlaying();
  const preview = isPreviewing();
  $('#mini-play').innerHTML = icon(actuallyPlaying ? 'i-pause' : 'i-play');
  $('#np-play').innerHTML = icon(!preview && actuallyPlaying ? 'i-pause' : 'i-play');
  const pn = $('#np-playnext');
  const qa = $('#np-queueadd');
  if (pn) pn.classList.toggle('hidden', !preview);
  if (qa) qa.classList.toggle('hidden', !preview);
  syncFloatWidget();
  syncAndroidMedia();
  syncDrivingMode();
}

/* ================= SponsorBlock / votes / speed / video ================= */
let sbReqId = 0; // guards against a stale response overwriting a newer song's segments
async function loadSponsorBlock(videoId) {
  const myReq = ++sbReqId;
  Player.sbSegments = [];
  if (!videoId) return;
  try {
    const d = await api(`/api/sponsorblock?videoId=${encodeURIComponent(videoId)}`);
    // a newer song started while we were fetching — drop this response
    if (myReq !== sbReqId) return;
    if (!Player.current || Player.current.videoId !== videoId) return;
    Player.sbSegments = Array.isArray(d.segments) ? d.segments : [];
    if (Player.sbSegments.length && Player.sbEnabled) toast(`SponsorBlock: ${Player.sbSegments.length} segment(s) will be skipped`);
  } catch (_e) {}
}
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
function cycleSpeed() {
  const i = SPEEDS.indexOf(Player.speed);
  Player.speed = SPEEDS[(i + 1) % SPEEDS.length];
  const key = Player.current && Player.current.podcast ? 'podcast_speed' : 'music_speed';
  store.set(key, Player.speed);
  if (Player.yt && Player.ready) Player.yt.setPlaybackRate(Player.speed);
  const la = localAudio();
  if (la) la.playbackRate = Player.speed;
  $('#np-speed span').textContent = Player.speed + '×';
  syncAndroidPlayback(true);
  persistQueue();
  toast(`${t('speed')}: ${Player.speed}×`);
}
function clearSleepTimerState() {
  clearTimeout(Player.sleepTimer);
  Player.sleepTimer = null;
  Player.sleepEndAt = 0;
  Player.sleepEndOfTrack = false;
  Player._sleepFaded = false;
  $('#np-sleep') && $('#np-sleep').classList.remove('on');
  const b = $('#np-sleep-badge');
  if (b) b.classList.add('hidden');
}
function toggleSB() {
  Player.sbEnabled = !Player.sbEnabled;
  store.set('sb_on', Player.sbEnabled);
  $('#np-sb').classList.toggle('on', Player.sbEnabled);
  syncNpMore();
  toast(Player.sbEnabled ? t('sponsorblock_on') : `${t('sponsorblock')} · ${t('off')}`);
}
function toggleAutoplay() {
  Player.autoplay = !Player.autoplay;
  store.set('autoplay', Player.autoplay);
  if (Player.autoplay) {
    // turning on: build a radio queue for the current song if there's none yet
    const hasRadio = Player.queue.some((q, i) => i > Player.index && !q._user);
    if (Player.current && !hasRadio && !Player.cued && !Player.context) fetchQueue(Player.current);
  } else if (!Player.context) {
    // turning off: drop upcoming radio tracks, keep the user's manual queue
    // (never when playing a playlist/album — its tracks are not radio)
    const kept = Player.queue.filter((q, i) => i <= Player.index || q._user);
    Player.index = kept.indexOf(Player.current);
    if (Player.index < 0) Player.index = 0;
    Player.queue = kept;
    renderQueue();
  }
  syncNpMore();
  toast(Player.autoplay ? t('autoplay_on') : t('autoplay_off'));
}

/* ---- volume + mute (single source of truth, synced with Android AudioManager) ---- */
function hasNativeVolume() {
  return !!(window.BreAndroid && typeof window.BreAndroid.setMediaVolume === 'function');
}
function volumeIconId(vol, muted) {
  if (muted || vol <= 0) return 'i-volume-mute';
  if (vol < 50) return 'i-volume-low';
  return 'i-volume';
}
function applyVolumeUI(opts = {}) {
  const saved = Math.max(0, Math.min(100, Math.round(Number(store.get('vol', 100)) || 0)));
  const vol = Player.muted ? 0 : saved;
  const nativeVol = hasNativeVolume();
  const duckScale = Player._ducked ? 0.28 : 1;
  if (nativeVol) {
    if (opts.syncNative !== false) {
      try { window.BreAndroid.setMediaVolume(vol); } catch (_e) {}
    }
    const swVol = vol > 0 ? Math.round(100 * duckScale) : 0;
    if (Player.yt && Player.ready) { try { Player.yt.setVolume(swVol); } catch (_e) {} }
    const la = localAudio();
    if (la) la.volume = swVol / 100;
  } else {
    const eff = Math.round(vol * duckScale);
    if (Player.yt && Player.ready) { try { Player.yt.setVolume(eff); } catch (_e) {} }
    const la = localAudio();
    if (la) la.volume = Math.max(0, Math.min(1, eff / 100));
  }
  const mv = $('#mini-volume'); if (mv) mv.value = vol;
  const nv = $('#np-volume'); if (nv) nv.value = vol;
  const icId = volumeIconId(saved, Player.muted);
  $$('#mini-mute use, #np-mute use, #np-vol-btn use, #tb-vol-btn use, #home-vol-btn use').forEach((u) => u.setAttribute('href', '#' + icId));
  [$('#mini-mute'), $('#np-mute'), $('#np-vol-btn'), $('#tb-vol-btn'), $('#home-vol-btn')].forEach((b) => {
    if (!b) return;
    b.classList.toggle('on', Player.muted);
    if (b.id === 'mini-mute' || b.id === 'np-mute') b.title = Player.muted ? `${t('unmute')} (M)` : `${t('mute')} (M)`;
  });
  const npVolLbl = $('#np-vol-lbl');
  if (npVolLbl) npVolLbl.textContent = Player.muted ? '0%' : `${vol}%`;
  const vRange = $('#vol-modal-range');
  if (vRange) vRange.value = vol;
  const vPct = $('#vol-modal-pct');
  if (vPct) vPct.textContent = `${vol}%`;
  const vMute = $('#vol-modal-mute');
  if (vMute) {
    vMute.classList.toggle('on', Player.muted);
    vMute.innerHTML = icon(icId) + `<span>${esc(Player.muted ? t('unmute') : t('mute'))}</span>`;
  }
  $$('.vol-chip').forEach((c) => c.classList.toggle('active', Number(c.dataset.vol) === vol));
}
function toggleMute() {
  if (!Player.muted) {
    // mute: remember current volume, then zero it
    Player.preMuteVol = Number(store.get('vol', 100)) || 0;
    Player.muted = true;
  } else {
    // unmute: if stored volume is 0, restore to the pre-mute level (or 100)
    Player.muted = false;
    if (Number(store.get('vol', 100)) <= 0) store.set('vol', Player.preMuteVol > 0 ? Player.preMuteVol : 100);
  }
  store.set('muted', Player.muted);
  applyVolumeUI();
  toast(Player.muted ? t('muted') : t('unmuted'));
}
/* dragging either slider sets the real volume and clears mute */
function onVolumeInput(value) {
  const v = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  store.set('vol', v);
  Player.muted = v <= 0;
  store.set('muted', Player.muted);
  if (v > 0) Player.preMuteVol = v;
  applyVolumeUI();
}
/* Android physical volume button callback -> update UI without looping back to setMediaVolume */
window.__breVolumeChange = (pct) => {
  const v = Math.max(0, Math.min(100, Math.round(Number(pct))));
  if (!Number.isFinite(v)) return;
  store.set('vol', v);
  Player.muted = v <= 0;
  store.set('muted', Player.muted);
  if (v > 0) Player.preMuteVol = v;
  applyVolumeUI({ syncNative: false });
};
