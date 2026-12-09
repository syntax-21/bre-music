/* Bre Music — Core helpers, theme controls, Now Playing toggles & localStorage */

/* ============================================================
   Bre Music — SPA frontend
   Streams via the official YouTube IFrame player, metadata via
   the local proxy to YouTube Music, synced lyrics via LRCLIB.
   ============================================================ */

const ENABLE_MP3_DOWNLOAD = false;

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const icon = (id, cls = 'ic') => `<svg class="${cls}"><use href="#${id}"/></svg>`;

const api = async (path) => {
  let url = path;
  if (/^\/api\/(home|charts|moods|search|suggest|browse|related|next|podcasts)(\?|$)/.test(url) && !/[?&]hl=/.test(url)) {
    const hl = typeof currentLang === 'function' ? currentLang() : 'id';
    url += (url.includes('?') ? '&' : '?') + 'hl=' + encodeURIComponent(hl);
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${path} -> ${r.status}`);
  return r.json();
};

const fmtTime = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  const m = Math.floor(s / 60), sec = s % 60;
  return `${m}:${String(sec).padStart(2, '0')}`;
};

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  // optional type for the accent bar colour: 'error' (red) else green
  t.classList.toggle('toast-error', /fail|error|unavailable|can’t|cannot|timed out|bad /i.test(String(msg)));
  t.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.add('hidden'), 2200);
}

function hueFrom(str) {
  let h = 0;
  const s = String(str || 'home');
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return Math.abs(h) % 360;
}
function applyTint(key) {
  document.documentElement.style.setProperty('--tint', hueFrom(key));
  const main = $('#main');
  if (main) main.style.setProperty('--tint', hueFrom(key));
}
function currentTheme() {
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}
function coverPlaceholder() {
  return currentTheme() === 'light' ? COVER_PH_LIGHT : COVER_PH_DARK;
}
function updateThemeIcon() {
  const th = currentTheme();
  const href = th === 'light' ? '#i-moon' : '#i-sun';
  const use = $('#theme-ic use');
  if (use) use.setAttribute('href', href);
  const hUse = $('#home-theme-ic use');
  if (hUse) hUse.setAttribute('href', href);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', th === 'light' ? '#ebebeb' : '#000000');
  if (typeof Player !== 'undefined' && Player.pipWin && !Player.pipWin.closed) {
    try { Player.pipWin.document.documentElement.setAttribute('data-theme', th); } catch {}
  }
  if (window.BreAndroid && typeof window.BreAndroid.setTheme === 'function') {
    try { window.BreAndroid.setTheme(th); } catch {}
  }
  const ph = coverPlaceholder();
  for (const id of ['mini-art', 'np-art', 'fw-art']) {
    const img = document.getElementById(id);
    if (img && (img.src === COVER_PH_DARK || img.src === COVER_PH_LIGHT)) img.src = ph;
  }
}
function toggleTheme() {
  const next = currentTheme() === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
  store.set('theme', next);
  updateThemeIcon();
}
function openNowPlaying() {
  $('#nowplaying').classList.remove('hidden');
  document.body.classList.add('np-open');
}
function closeNowPlaying() {
  Player.pending = null;
  $('#nowplaying').classList.add('hidden');
  document.body.classList.remove('np-open');
  // remember the user dismissed the desktop side panel, so it won't auto-reopen
  Player._npDismissed = true;
  renderNowPlaying();
  renderPlayButtons();
  updateLikeButtons();
}
/* On desktop (where Now Playing is a side panel, not a fullscreen overlay),
   show it automatically when a song plays — like Spotify. Skip on mobile and
   if the user has manually closed it. */
function isDesktopWide() {
  // matches the CSS breakpoint where Now Playing becomes a side panel
  return window.matchMedia('(min-width: 900px)').matches;
}
function autoOpenNowPlayingDesktop() {
  if (!isDesktopWide() || Player._npDismissed) return;
  $('#nowplaying').classList.remove('hidden');
  document.body.classList.add('np-open');
}
function focusedSong() { return Player.pending || Player.current; }
function isPreviewing() {
  return !!(Player.pending && (!Player.current || Player.pending.videoId !== Player.current.videoId));
}

/* ================= local library (localStorage) ================= */
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('smw_' + k)) ?? d; } catch { return d; } },
  set(k, v) { localStorage.setItem('smw_' + k, JSON.stringify(v)); },
};
