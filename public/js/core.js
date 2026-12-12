/* Bre Music — Core helpers, theme controls, Now Playing toggles & localStorage */

/* ============================================================
   Bre Music — SPA frontend
   Streams via the official YouTube IFrame player, metadata via
   the local proxy to YouTube Music, synced lyrics via LRCLIB.
   ============================================================ */

const ENABLE_MP3_DOWNLOAD = false;

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const icon = (id, cls = 'ic') => `<svg class="${cls}"><use href="#${id}"/></svg>`;

const REGIONS = [
  { code: 'ID', name: 'Indonesia' },
  { code: 'ZZ', name: 'Global' },
  { code: 'US', name: 'United States' },
  { code: 'JP', name: 'Japan (日本)' },
  { code: 'KR', name: 'South Korea (한국)' },
  { code: 'MY', name: 'Malaysia' },
  { code: 'SG', name: 'Singapore' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'AU', name: 'Australia' },
  { code: 'DE', name: 'Germany' },
  { code: 'FR', name: 'France' },
  { code: 'BR', name: 'Brazil' },
  { code: 'IN', name: 'India' },
  { code: 'TH', name: 'Thailand' },
  { code: 'VN', name: 'Vietnam' },
  { code: 'PH', name: 'Philippines' },
  { code: 'TW', name: 'Taiwan' },
  { code: 'SA', name: 'Saudi Arabia' },
];
function currentRegion() {
  const r = String(store.get('region', 'ID') || 'ID').toUpperCase();
  return REGIONS.some((x) => x.code === r) ? r : 'ID';
}
function setRegion(code) {
  const c = String(code || 'ID').toUpperCase();
  const valid = REGIONS.some((x) => x.code === c) ? c : 'ID';
  store.set('region', valid);
  return valid;
}

const api = async (path) => {
  let url = path;
  if (/^\/api\/(home|charts|moods|search|suggest|browse|related|next|podcasts)(\?|$)/.test(url)) {
    if (!/[?&]hl=/.test(url)) {
      const hl = typeof currentLang === 'function' ? currentLang() : 'id';
      url += (url.includes('?') ? '&' : '?') + 'hl=' + encodeURIComponent(hl);
    }
    if (!/[?&]gl=/.test(url)) {
      url += '&gl=' + encodeURIComponent(currentRegion());
    }
  }
  const r = await fetch(url);
  if (!r.ok) {
    let errMsg = `${path} -> ${r.status}`;
    try { const j = await r.json(); if (j && j.error) errMsg = j.error; } catch (_e) {}
    const err = new Error(errMsg);
    err.status = r.status;
    throw err;
  }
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
const ACCENT_PRESETS = ['green', 'blue', 'purple', 'rose', 'amber', 'dynamic'];
function currentAccent() {
  const a = String(store.get('accent', 'green') || 'green');
  return ACCENT_PRESETS.includes(a) ? a : 'green';
}
function applyAccent(name = currentAccent()) {
  const a = ACCENT_PRESETS.includes(name) ? name : 'green';
  document.documentElement.setAttribute('data-accent', a);
  store.set('accent', a);
  if (a === 'dynamic') {
    if (typeof _lastPlayerAccentRgb !== 'undefined' && _lastPlayerAccentRgb) {
      applyDynamicAccentFromRgb(_lastPlayerAccentRgb);
    } else if (typeof Player !== 'undefined' && Player.current && Player.current.thumbnail && typeof coverAccent === 'function') {
      coverAccent(Player.current.thumbnail);
    }
  }
}
function applyDynamicAccentFromRgb(rgb) {
  if (!Array.isArray(rgb) || rgb.length < 3) return;
  const root = document.documentElement;
  const br = rgb.map((v) => Math.min(255, Math.max(60, Math.round(v * 1.25 + 24))));
  const dk = rgb.map((v) => Math.max(10, Math.min(185, Math.round(v * 0.78))));
  root.style.setProperty('--dynamic-accent', `${rgb[0]}, ${rgb[1]}, ${rgb[2]}`);
  root.style.setProperty('--dynamic-accent-bright', `${br[0]}, ${br[1]}, ${br[2]}`);
  root.style.setProperty('--dynamic-accent-dark', `${dk[0]}, ${dk[1]}, ${dk[2]}`);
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
    try { Player.pipWin.document.documentElement.setAttribute('data-theme', th); } catch (_e) {}
  }
  if (window.BreAndroid && typeof window.BreAndroid.setTheme === 'function') {
    try { window.BreAndroid.setTheme(th); } catch (_e) {}
  }
  const ph = coverPlaceholder();
  for (const id of ['mini-art', 'np-art', 'fw-art']) {
    const img = document.getElementById(id);
    if (img && (img.src === COVER_PH_DARK || img.src === COVER_PH_LIGHT)) img.src = ph;
  }
}
function setTheme(next) {
  const valid = next === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', valid);
  store.set('theme', valid);
  updateThemeIcon();
}
function toggleTheme() {
  const next = currentTheme() === 'light' ? 'dark' : 'light';
  setTheme(next);
}
function updateOfflineBanner() {
  const b = $('#offline-banner');
  if (!b) return;
  b.classList.toggle('hidden', navigator.onLine !== false);
}
window.addEventListener('offline', updateOfflineBanner);
window.addEventListener('online', updateOfflineBanner);
function openNowPlaying() {
  $('#nowplaying').classList.remove('hidden');
  document.body.classList.add('np-open');
  if (typeof syncVideoOverlay === 'function') setTimeout(syncVideoOverlay, 60);
}
function closeNowPlaying() {
  Player.pending = null;
  $('#nowplaying').classList.add('hidden');
  document.body.classList.remove('np-open');
  // remember the user dismissed the desktop side panel, so it won't auto-reopen
  Player._npDismissed = true;
  if (typeof syncVideoOverlay === 'function') syncVideoOverlay();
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
  get(k, d) { try { const v = JSON.parse(localStorage.getItem('smw_' + k)); return v === null || v === undefined ? d : v; } catch (_) { return d; } },
  set(k, v) { localStorage.setItem('smw_' + k, JSON.stringify(v)); },
};
