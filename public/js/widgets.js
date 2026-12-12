/* Bre Music — Floating widget / Picture-in-Picture, Driving Mode, Audio Visualizer, Mobile Gestures & PWA Install */

/* ================= floating widget / Picture-in-Picture ================= */
Player.pipWin = null;
Player.floatOn = false;

const FW_CSS = `
  :root { color-scheme: dark; }
  html, body { margin: 0; height: 100%; background: #121212; color: #fff;
    font-family: Figtree, Segoe UI, sans-serif; overflow: hidden; }
  html[data-theme="light"] { color-scheme: light; }
  html[data-theme="light"] body { background: #fff; color: #121212; }
  #float-widget {
    display: flex; align-items: center; gap: 10px; height: 100%;
    padding: 10px 12px; box-sizing: border-box;
    background: linear-gradient(135deg, #1a1a1a, #121212);
  }
  html[data-theme="light"] #float-widget { background: linear-gradient(135deg, #f4f4f4, #fff); }
  #fw-art { width: 72px; height: 72px; border-radius: 8px; object-fit: cover; background: #282828; flex-shrink: 0; }
  .fw-meta { min-width: 0; flex: 1; }
  #fw-title { font-size: 14px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #fw-artist { font-size: 12px; opacity: .65; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #fw-lyric { margin-top: 5px; font-size: 12px; font-weight: 700; color: #1ed760; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer; line-height: 1.3; }
  #fw-lyric:empty { display: none; }
  .fw-bar { margin-top: 8px; height: 4px; background: rgba(255,255,255,.22); border-radius: 99px; cursor: pointer; overflow: hidden; }
  html[data-theme="light"] .fw-bar { background: rgba(0,0,0,.18); }
  #fw-fill { height: 100%; width: 0; background: #1ed760; border-radius: 99px; }
  .fw-controls { display: flex; align-items: center; gap: 2px; }
  .fw-btn { width: 32px; height: 32px; border: none; background: none; color: inherit; border-radius: 50%;
    display: flex; align-items: center; justify-content: center; cursor: pointer; }
  .fw-btn:hover { background: rgba(255,255,255,.1); }
  .fw-play { width: 38px; height: 38px; background: #fff; color: #000; }
  html[data-theme="light"] .fw-play { background: #121212; color: #fff; }
  .fw-btn .ic { width: 16px; height: 16px; fill: currentColor; display: block; }
  .hidden { display: none !important; }
`;

function widgetDocs() {
  const docs = [document];
  if (Player.pipWin && !Player.pipWin.closed) docs.push(Player.pipWin.document);
  return docs;
}
function syncFloatWidget() {
  const s = Player.current;
  const playing = activeIsPlaying();
  const ic = icon(playing ? 'i-pause' : 'i-play');
  for (const doc of widgetDocs()) {
    const art = doc.getElementById('fw-art');
    const title = doc.getElementById('fw-title');
    const artist = doc.getElementById('fw-artist');
    const play = doc.querySelector('[data-fw="play"]');
    if (art && s) art.src = safeCover(s.thumbnail) || coverPlaceholder();
    if (title) title.textContent = s ? s.title : '—';
    if (artist) artist.textContent = s ? (s.artist || s.subtitle || '') : '—';
    if (play) play.innerHTML = ic;
  }
  const mf = $('#mini-float'); if (mf) mf.classList.toggle('on', Player.floatOn);
  const nf = $('#np-float'); if (nf) nf.classList.toggle('on', Player.floatOn);
  syncNpMore();
  if (s && s.thumbnail) loadPipArt(s.thumbnail);
}
function syncFloatLyric(text) {
  const t = text || '';
  for (const doc of widgetDocs()) {
    const el = doc.getElementById('fw-lyric');
    if (el) el.textContent = t;
  }
}
function syncFloatProgress(pct) {
  for (const doc of widgetDocs()) {
    const fill = doc.getElementById('fw-fill');
    if (fill) fill.style.width = (pct || 0) + '%';
  }
}
function bindFloatWidget(rootDoc) {
  const root = rootDoc.getElementById('float-widget');
  if (!root || root._fwBound) return;
  root._fwBound = true;
  root.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-fw]');
    if (!btn) return;
    e.stopPropagation();
    const act = btn.dataset.fw;
    if (act === 'play') togglePlay();
    else if (act === 'prev') prevTrack();
    else if (act === 'next') nextTrack(false);
    else if (act === 'close') closeFloatWidget();
  });
  const fwBar = root.querySelector('#fw-bar');
  if (fwBar) fwBar.addEventListener('click', (e) => {
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const dur = activeDuration();
    if (dur) activeSeekTo(frac * dur);
  });
  const fwArt = root.querySelector('#fw-art');
  if (fwArt) fwArt.addEventListener('dblclick', () => {
    closeNowPlaying();
    openNowPlaying();
  });
  const fwLyr = root.querySelector('#fw-lyric');
  if (fwLyr) fwLyr.addEventListener('click', (e) => {
    e.stopPropagation();
    openNowPlaying();
    switchNPTab('lyrics');
  });
}

function enableDrag(el) {
  if (el._fwDrag) return;
  el._fwDrag = true;
  const saved = store.get('fw_pos', null);
  if (saved && Number.isFinite(saved.l) && Number.isFinite(saved.t)) {
    el.style.left = saved.l + 'px';
    el.style.top = saved.t + 'px';
    el.style.right = 'auto';
    el.style.bottom = 'auto';
  } else {
    el.style.right = '16px';
    el.style.bottom = '24px';
    el.style.left = 'auto';
    el.style.top = 'auto';
  }
  let drag = null;
  const down = (e) => {
    if (e.target.closest('button, .fw-bar')) return;
    const r = el.getBoundingClientRect();
    const pt = e.touches ? e.touches[0] : e;
    drag = { dx: pt.clientX - r.left, dy: pt.clientY - r.top };
    el.classList.add('dragging');
  };
  const move = (e) => {
    if (!drag) return;
    const pt = e.touches ? e.touches[0] : e;
    const x = Math.max(8, Math.min(window.innerWidth - el.offsetWidth - 8, pt.clientX - drag.dx));
    const y = Math.max(8, Math.min(window.innerHeight - el.offsetHeight - 8, pt.clientY - drag.dy));
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.style.right = 'auto';
    el.style.bottom = 'auto';
    if (e.cancelable) e.preventDefault();
  };
  const up = () => {
    if (!drag) return;
    drag = null;
    el.classList.remove('dragging');
    const r = el.getBoundingClientRect();
    store.set('fw_pos', { l: r.left, t: r.top });
  };
  el.addEventListener('pointerdown', down);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  el.addEventListener('touchstart', down, { passive: true });
  window.addEventListener('touchmove', move, { passive: false });
  window.addEventListener('touchend', up);
}

async function openPipWidget() {
  if (!('documentPictureInPicture' in window)) return false;
  try {
    if (Player.pipWin && !Player.pipWin.closed) { Player.pipWin.close(); Player.pipWin = null; }
    const pip = await documentPictureInPicture.requestWindow({ width: 400, height: 120 });
    Player.pipWin = pip;
    pip.document.documentElement.setAttribute('data-theme', currentTheme());
    const st = pip.document.createElement('style');
    st.textContent = FW_CSS;
    pip.document.head.appendChild(st);
    const sprite = document.querySelector('body > svg');
    if (sprite) pip.document.body.appendChild(sprite.cloneNode(true));
    const widget = $('#float-widget').cloneNode(true);
    widget.id = 'float-widget';
    widget.classList.remove('hidden');
    widget.style.cssText = '';
    pip.document.body.appendChild(widget);
    bindFloatWidget(pip.document);
    syncFloatWidget();
    syncFloatLyric(currentLyricText());
    pip.addEventListener('pagehide', () => {
      if (Player.pipWin === pip) Player.pipWin = null;
      onPopupClosed(); // user closed the popup window: end popup mode, restore the player bar
    });
    return true;
  } catch (_e) {
    return false;
  }
}


let pipArtImg = null;

let pipArtSrc = '';
function loadPipArt(url) {
  const safe = safeCover(url);
  if (!safe || safe === pipArtSrc) return;
  pipArtSrc = safe;
  const img = new Image();
  img.onload = () => { pipArtImg = img; drawPipFrame(); };
  img.onerror = () => { pipArtImg = null; };
  img.src = safe.startsWith('data:image/') ? safe : ('/api/thumb?url=' + encodeURIComponent(safe));
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function currentLyricText() {
  const L = Player.lyrics;
  if (!L) return '';
  if (L.lines && L.lines.length) {
    const cur = activeCurrentTime() + getLyricsOffset();
    let idx = -1;
    for (let i = 0; i < L.lines.length; i++) {
      if (cur >= L.lines[i].t - 0.2) idx = i;
      else break;
    }
    return idx >= 0 ? (L.lines[idx].text || '') : '';
  }
  if (L.plain) return String(L.plain).split('\n').map((x) => x.trim()).find(Boolean) || '';
  return '';
}
function wrapCanvasText(ctx, text, maxWidth) {
  const raw = String(text || '').trim() || '♪';
  const words = raw.split(/\s+/);
  const out = [];
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (line && ctx.measureText(t).width > maxWidth) {
      out.push(line);
      line = w;
    } else line = t;
  }
  if (line) out.push(line);
  return out.slice(0, 4);
}
function currentLyricIndex() {
  const L = Player.lyrics;
  if (!L || !L.lines || !L.lines.length) return -1;
  const cur = activeCurrentTime() + getLyricsOffset();
  let idx = -1;
  for (let i = 0; i < L.lines.length; i++) {
    if (cur >= L.lines[i].t - 0.2) idx = i;
    else break;
  }
  return idx;
}
function pipLyricLines() {
  const L = Player.lyrics;
  if (L && L.lines && L.lines.length) return L.lines.map((l) => l.text || '♪');
  if (L && L.plain) return String(L.plain).split(/\n/).map((x) => x.trim()).filter(Boolean);
  return [];
}
function drawPipFrame() {
  const canvas = $('#pip-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  const s = Player.current;
  if (s && s.thumbnail) loadPipArt(s.thumbnail);
  ctx.fillStyle = '#070707';
  ctx.fillRect(0, 0, w, h);
  if (pipArtImg) {
    ctx.save();
    ctx.globalAlpha = 0.22;
    const scale = Math.max(w / pipArtImg.width, h / pipArtImg.height);
    const dw = pipArtImg.width * scale, dh = pipArtImg.height * scale;
    ctx.drawImage(pipArtImg, (w - dw) / 2, (h - dh) / 2, dw, dh);
    ctx.restore();
    ctx.fillStyle = 'rgba(0,0,0,0.62)';
    ctx.fillRect(0, 0, w, h);
  }
  const lines = pipLyricLines();
  const maxW = w - 48;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (!lines.length) {
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = '700 26px Figtree, Segoe UI, sans-serif';
    ctx.fillText(t(s && s.podcast ? 'podcast_no_lyrics' : 'no_lyrics_found'), w / 2, h / 2, maxW);
    return;
  }
  let idx = currentLyricIndex();
  if (idx < 0) {
    try {
      const dur = activeDuration();
      const cur = activeCurrentTime();
      idx = dur ? Math.min(lines.length - 1, Math.floor((cur / dur) * lines.length)) : 0;
    } catch (_e) { idx = 0; }
  }
  const from = Math.max(0, idx - 3);
  const to = Math.min(lines.length - 1, idx + 5);
  const blocks = [];
  for (let i = from; i <= to; i++) {
    const active = i === idx;
    ctx.font = active ? '800 30px Figtree, Segoe UI, sans-serif' : '600 20px Figtree, Segoe UI, sans-serif';
    const wrapped = wrapCanvasText(ctx, lines[i], maxW);
    const lh = active ? 38 : 28;
    blocks.push({ i, active, wrapped, lh, h: wrapped.length * lh });
  }
  const activeBlock = blocks.find((b) => b.active) || blocks[0];
  let yOff = 0;
  for (const b of blocks) {
    if (b.active) break;
    yOff += b.h + 12;
  }
  let y = h / 2 - yOff - (activeBlock.h / 2);
  for (const b of blocks) {
    ctx.font = b.active ? '800 30px Figtree, Segoe UI, sans-serif' : '600 20px Figtree, Segoe UI, sans-serif';
    ctx.fillStyle = b.active ? '#1ed760' : (b.i < idx ? 'rgba(255,255,255,0.40)' : 'rgba(255,255,255,0.26)');
    let ly = y + b.lh / 2;
    for (const t of b.wrapped) {
      ctx.fillText(t, w / 2, ly, maxW);
      ly += b.lh;
    }
    y += b.h + 12;
  }
}

async function startSystemPip() {
  const video = $('#pip-video');
  const canvas = $('#pip-canvas');
  if (!video || !canvas) return false;
  if (!document.pictureInPictureEnabled && !video.webkitSetPresentationMode) return false;
  try {
    drawPipFrame();
    if (!video.srcObject) video.srcObject = canvas.captureStream(15);
    video.muted = true;
    video.playsInline = true;
    await video.play();
    if (document.pictureInPictureElement) {
      await document.exitPictureInPicture();
    }
    if (video.requestPictureInPicture) {
      await video.requestPictureInPicture();
    } else if (video.webkitSetPresentationMode) {
      video.webkitSetPresentationMode('picture-in-picture');
    } else {
      return false;
    }
    // closing is handled by the leavepictureinpicture listener (onPopupClosed)
    return true;
  } catch (_e) {
    return false;
  }
}

async function openFloatWidget() {
  if (!Player.current) { toast(t('play_song_first')); return; }
  if (Player._floatBusy) return; // already opening; ignore repeated taps
  Player._floatBusy = true;
  try {
    Player.floatOn = true;
    closeNowPlaying();
    document.body.classList.add('float-mode');
    drawPipFrame();
    const sysOk = await startSystemPip();
    const docOk = sysOk ? false : await openPipWidget();
    const el = $('#float-widget');
    if (sysOk) {
      el.classList.add('hidden');
      syncPipVideo();
      toast('Widget di recent apps — buka aplikasi lain, musik tetap jalan');
    } else if (docOk) {
      el.classList.add('hidden');
      toast('Widget floating — stays on top');
    } else {
      el.classList.remove('hidden');
      enableDrag(el);
      bindFloatWidget(document);
      clampFloatWidget();
      toast('Floating widget — drag to move');
    }
    syncFloatWidget();
  } finally {
    Player._floatBusy = false;
  }
}
function closeFloatWidget() {
  Player.floatOn = false;
  document.body.classList.remove('float-mode');
  $('#float-widget').classList.add('hidden');
  if (Player.pipWin && !Player.pipWin.closed) {
    try { Player.pipWin.close(); } catch (_e) {}
  }
  Player.pipWin = null;
  if (document.pictureInPictureElement) {
    document.exitPictureInPicture().catch(() => {});
  }
  const video = $('#pip-video');
  if (video && video.webkitSetPresentationMode && video.webkitPresentationMode === 'picture-in-picture') {
    try { video.webkitSetPresentationMode('inline'); } catch (_e) {}
  }
  syncFloatWidget();
}
function toggleFloatWidget() {
  if (Player._floatBusy) return; // wait for the current open to finish
  if (Player.floatOn) closeFloatWidget();
  else openFloatWidget();
}

/* Closing the popup window (OS PiP close button, Document PiP close, or iOS
   leaving PiP) ends popup mode so the normal player bar comes back. Ignored
   while openFloatWidget is swapping windows. */
function onPopupClosed() {
  if (Player._floatBusy || !Player.floatOn) return;
  closeFloatWidget();
}
/* Keep the in-page widget inside the viewport (e.g. after rotating the phone,
   or a position saved on a bigger screen). */
function clampFloatWidget() {
  const el = $('#float-widget');
  if (!el || el.classList.contains('hidden')) return;
  if (!el.style.left || el.style.left === 'auto') return; // anchored bottom-right, always visible
  const x = Math.max(8, Math.min(window.innerWidth - el.offsetWidth - 8, parseFloat(el.style.left) || 0));
  const y = Math.max(8, Math.min(window.innerHeight - el.offsetHeight - 8, parseFloat(el.style.top) || 0));
  el.style.left = x + 'px';
  el.style.top = y + 'px';
}
window.addEventListener('resize', clampFloatWidget);

/* System PiP shows a muted canvas video. Its play/pause button must control
   the music, and its icon must match the music state. Both directions are
   idempotent, so syncing one side never loops back. */
function isSystemPipActive(video) {
  return !!video && (document.pictureInPictureElement === video || video.webkitPresentationMode === 'picture-in-picture');
}
function syncPipVideo() {
  const video = $('#pip-video');
  if (!isSystemPipActive(video) || !Player.current) return;
  const playing = activeIsPlaying();
  if (playing && video.paused) video.play().catch(() => {});
  else if (!playing && !video.paused) video.pause();
}
(() => {
  const video = $('#pip-video');
  if (!video) return;
  // Fallback for browsers that drive the PiP buttons via the <video> element
  // rather than Media Session. Play is handled immediately so it stays snappy;
  // pause is delayed + re-checked because closing the PiP window also pauses
  // the video, and that must NOT pause the music. userPlay/userPause are
  // idempotent, so firing alongside the Media Session handlers is harmless.
  video.addEventListener('play', () => {
    if (!isSystemPipActive(video) || video.paused || (!isOfflineSong() && (!Player.yt || !Player.ready))) return;
    userPlay();
  });
  video.addEventListener('pause', () => setTimeout(() => {
    if (!isSystemPipActive(video) || !video.paused || (!isOfflineSong() && (!Player.yt || !Player.ready))) return;
    userPause();
  }, 300));
  video.addEventListener('leavepictureinpicture', onPopupClosed);
  // iOS Safari reports PiP changes through this event instead
  video.addEventListener('webkitpresentationmodechanged', () => {
    if (video.webkitPresentationMode !== 'picture-in-picture') onPopupClosed();
  });
})();

/* While a popup (PiP / floating widget) is open and the page is hidden, the
   browser may refuse playVideo(). If the user wants playback (wantPlay) we keep
   retrying, capped so a browser that blocks background media isn't hammered. A
   deliberate pause clears wantPlay, so we never override the user. */
const PIP_RESUME_MAX = 60; // ~30s of retries at the 0.5s interval before giving up
function tryPipResume() {
  if (!Player.wantPlay || Player.cued || isOfflineSong()) return;
  if (!Player.yt || !Player.ready) return;
  const st = Player.yt.getPlayerState && Player.yt.getPlayerState();
  if (st === YT.PlayerState.PLAYING) { Player.pipResumeTries = 0; return; }
  if (Player.pipResumeTries >= PIP_RESUME_MAX) return;
  Player.pipResumeTries++;
  try { Player.yt.playVideo(); } catch (_e) {}
}
/* Screen off/on (or app hidden/shown) can make the player stop for a moment. Retry in a quick burst
   so the gap is imperceptible instead of waiting for the slow watchdog. */
function burstResume() {
  [0, 100, 250, 500, 900, 1500].forEach((ms) => setTimeout(() => {
    if (!Player.wantPlay || Player.cued || !Player.current) return;
    if (isOfflineSong()) {
      const a = localAudio();
      if (a && a.paused && !a.ended) a.play().catch(() => {});
      return;
    }
    if (!Player.yt || !Player.ready || !Player.yt.getPlayerState) return;
    const st = Player.yt.getPlayerState();
    if (st === YT.PlayerState.PLAYING || st === YT.PlayerState.BUFFERING || st === YT.PlayerState.ENDED) return;
    try { Player.yt.playVideo(); } catch (_e) {}
  }, ms));
}
window.__breScreenChange = () => { Player.pipResumeTries = 0; burstResume(); };
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) Player.pipResumeTries = 0; // fresh budget each time we come back
  tryPipResume();
  burstResume();
});
setInterval(() => {
  if (document.hidden && Player.wantPlay && !Player.cued && !isOfflineSong()) tryPipResume();
}, 500);
window.addEventListener('online', () => {
  if (!Player.wantPlay || Player.cued || isOfflineSong() || !Player.current || !Player.yt || !Player.ready) return;
  const st = Player.yt.getPlayerState && Player.yt.getPlayerState();
  if (st === YT.PlayerState.PLAYING) return;
  const cur = (Player.yt.getCurrentTime && Player.yt.getCurrentTime()) || 0;
  Player._stuckSince = 0;
  Player._stallStep = 0;
  toast(t('connection_restored'));
  try {
    Player.yt.loadVideoById({ videoId: Player.current.videoId, startSeconds: Math.max(0, cur), suggestedQuality: suggestedQuality() });
    Player.yt.setPlaybackRate(Player.speed);
    Player.yt.playVideo();
  } catch (_e) {}
});

/* ---- Mobile Gestures: Swipe album cover (Next/Prev), Swipe down Now Playing, Pull-to-Refresh ---- */
function initMobileGestures() {
  // 0. Prevent accidental 2-finger pinch zoom-in / zoom-out across the entire app
  document.addEventListener('touchstart', (e) => {
    if (e.touches.length > 1) e.preventDefault();
  }, { passive: false });
  document.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1) e.preventDefault();
  }, { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('gesturechange', (e) => e.preventDefault());

  // 1. Swipe Left / Right on Now Playing album cover -> Next / Previous track
  const artWrap = $('.np-art-wrap');
  if (artWrap) {
    let sx = 0, sy = 0, tracking = false;
    artWrap.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      tracking = true;
      artWrap.style.transition = 'none';
    }, { passive: true });
    artWrap.addEventListener('touchmove', (e) => {
      if (!tracking || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - sx;
      const dy = e.touches[0].clientY - sy;
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 10) {
        artWrap.style.transform = `translateX(${dx * 0.45}px)`;
        artWrap.style.opacity = String(Math.max(0.55, 1 - Math.abs(dx) / 360));
      }
    }, { passive: true });
    artWrap.addEventListener('touchend', (e) => {
      if (!tracking) return;
      tracking = false;
      const t0 = e.changedTouches[0];
      const dx = t0.clientX - sx;
      const dy = t0.clientY - sy;
      artWrap.style.transition = '';
      artWrap.style.transform = '';
      artWrap.style.opacity = '';
      if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        if (dx < 0) nextTrack(false);
        else prevTrack();
      }
    }, { passive: true });
  }

  // 2. Swipe Down on Now Playing topbar/handle -> close Now Playing
  const np = $('#nowplaying');
  if (np) {
    let sy = 0, sx = 0, dragging = false;
    np.addEventListener('touchstart', (e) => {
      if (window.innerWidth >= 900 || e.touches.length !== 1) return;
      const target = e.target;
      if (target && (target.closest('input') || target.closest('#lyrics-container') || target.closest('#queue-list') || target.closest('#related-list'))) return;
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      dragging = true;
    }, { passive: true });
    np.addEventListener('touchmove', (e) => {
      if (!dragging || e.touches.length !== 1) return;
      const dy = e.touches[0].clientY - sy;
      const dx = e.touches[0].clientX - sx;
      if (dy > 18 && dy > Math.abs(dx) * 1.3) {
        np.style.transition = 'none';
        np.style.transform = `translateY(${Math.min(dy * 0.75, 240)}px)`;
      }
    }, { passive: true });
    np.addEventListener('touchend', (e) => {
      if (!dragging) return;
      dragging = false;
      const dy = e.changedTouches[0].clientY - sy;
      const dx = e.changedTouches[0].clientX - sx;
      np.style.transition = '';
      np.style.transform = '';
      if (dy > 95 && dy > Math.abs(dx) * 1.3) closeNowPlaying();
    }, { passive: true });
  }

  // 3. Pull-to-Refresh on #main (when scrolled at top)
  const main = $('#main');
  const ptr = $('#ptr-indicator');
  if (main && ptr) {
    let sy = 0, pulling = false, pullDist = 0;
    main.addEventListener('touchstart', (e) => {
      if (window.innerWidth > 860 || e.touches.length !== 1 || main.scrollTop > 2) return;
      sy = e.touches[0].clientY;
      pulling = true;
      pullDist = 0;
    }, { passive: true });
    main.addEventListener('touchmove', (e) => {
      if (!pulling || e.touches.length !== 1) return;
      if (main.scrollTop > 2) { pulling = false; return; }
      const dy = e.touches[0].clientY - sy;
      if (dy > 16) {
        pullDist = Math.min(64, (dy - 16) * 0.5);
        ptr.style.height = `${pullDist}px`;
        ptr.classList.add('show');
      }
    }, { passive: true });
    main.addEventListener('touchend', () => {
      if (!pulling) return;
      pulling = false;
      if (pullDist >= 42) {
        ptr.classList.add('spin');
        ptr.style.height = '38px';
        Promise.resolve(route()).finally(() => {
          setTimeout(() => {
            ptr.classList.remove('spin', 'show');
            ptr.style.height = '0px';
          }, 350);
        });
      } else {
        ptr.classList.remove('show');
        ptr.style.height = '0px';
      }
    }, { passive: true });
  }
}

/* ---- PWA Install prompt (zero Play Protect popup option) ---- */
let _deferredInstallPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  _deferredInstallPrompt = e;
  const b1 = $('#pwa-install-btn');
  const b2 = $('#home-install-btn');
  if (b1) b1.classList.remove('hidden');
  if (b2) b2.classList.remove('hidden');
});
window.addEventListener('appinstalled', () => {
  _deferredInstallPrompt = null;
  const b1 = $('#pwa-install-btn');
  const b2 = $('#home-install-btn');
  if (b1) b1.classList.add('hidden');
  if (b2) b2.classList.add('hidden');
  toast('Bre Music berhasil dipasang!');
});
async function triggerPwaInstall() {
  if (!_deferredInstallPrompt) return;
  _deferredInstallPrompt.prompt();
  try { await _deferredInstallPrompt.userChoice; } catch (_e) {}
  _deferredInstallPrompt = null;
  const b1 = $('#pwa-install-btn');
  const b2 = $('#home-install-btn');
  if (b1) b1.classList.add('hidden');
  if (b2) b2.classList.add('hidden');
}

/* ---- Driving Mode ---- */
let _driveWakeLock = null;
function syncDrivingMode() {
  const dm = $('#driving-mode');
  if (!dm || dm.classList.contains('hidden')) return;
  const s = Player.current;
  $('#dm-title').textContent = s ? (displayTitle(s.title) || s.title) : '—';
  $('#dm-artist').textContent = s ? (s.artist || s.subtitle || '') : '—';
  $('#dm-play').innerHTML = icon(activeIsPlaying() ? 'i-pause' : 'i-play');
  const liked = !!(s && Library.isFav(s.videoId));
  $('#dm-like').innerHTML = icon(liked ? 'i-heart-f' : 'i-heart-o') + `<span>${esc(liked ? t('favorited') : t('favorite'))}</span>`;
  syncDrivingLyrics(true);
}
/* Lyrics inside Driving Mode: previous / current / next line for synced lyrics,
   scrollable text for plain lyrics. Cheap no-op unless the line actually changed. */
let _dmLyKey = '';
function syncDrivingLyrics(force = false) {
  const dm = $('#driving-mode');
  const box = $('#dm-lyrics');
  if (!dm || !box || dm.classList.contains('hidden')) return;
  const L = Player.lyrics || {};
  const hasTr = !!(Player.lyricsLang && L.translatedLang === Player.lyricsLang);
  let html = '';
  let key = '';
  let plain = false;
  if (L.lines && L.lines.length) {
    const idx = typeof lastLyricIdx === 'number' ? Math.max(-1, lastLyricIdx) : -1;
    key = `s|${Player.current && Player.current.videoId}|${idx}|${hasTr ? 1 : 0}|${L.lines.length}`;
    if (!force && key === _dmLyKey) return;
    const line = (i) => (i >= 0 && i < L.lines.length ? (L.lines[i].text || '♪') : '');
    const prev = line(idx - 1);
    const cur = idx >= 0 ? line(idx) : '♪';
    const next = line(idx + 1);
    const trRaw = hasTr && idx >= 0 && L.translatedLines && L.translatedLines[idx] ? String(L.translatedLines[idx]).trim() : '';
    const tr = trRaw && trRaw.toLowerCase() !== cur.toLowerCase() ? trRaw : '';
    html = (prev ? `<div class="dm-ly">${esc(prev)}</div>` : '') +
      `<div class="dm-ly cur">${esc(cur)}</div>` +
      (tr ? `<div class="dm-ly-tr">${esc(tr)}</div>` : '') +
      (next ? `<div class="dm-ly">${esc(next)}</div>` : '');
  } else if (L.plain) {
    plain = true;
    key = `p|${Player.current && Player.current.videoId}|${String(L.plain).length}`;
    if (!force && key === _dmLyKey) return;
    html = `<div class="dm-ly">${esc(L.plain)}</div>`;
  } else {
    key = `n|${Player.current && Player.current.videoId}`;
    if (!force && key === _dmLyKey) return;
    html = `<div class="dm-ly-empty">${esc(t(Player.current ? (Player.current.podcast ? 'podcast_no_lyrics' : 'no_lyrics_found') : 'no_lyrics_yet'))}</div>`;
  }
  _dmLyKey = key;
  box.classList.toggle('plain', plain);
  box.innerHTML = html;
  if (plain) box.scrollTop = 0;
}
async function openDrivingMode() {
  const dm = $('#driving-mode');
  if (!dm) return;
  dm.classList.remove('hidden');
  syncDrivingMode();
  try {
    if (navigator.wakeLock && navigator.wakeLock.request) {
      _driveWakeLock = await navigator.wakeLock.request('screen');
    }
  } catch (_e) {}
}
function closeDrivingMode() {
  const dm = $('#driving-mode');
  if (dm) dm.classList.add('hidden');
  if (_driveWakeLock) {
    try { _driveWakeLock.release(); } catch (_e) {}
    _driveWakeLock = null;
  }
}

/* ---- Audio Visualizer + Web Audio 5-Band EQ for Offline Tracks ---- */
let _audioCtx = null, _analyser = null, _analyserData = null, _vizRaf = 0;
let _webEqFilters = [], _webBassFilter = null;
const WEB_EQ_FREQS = [60, 230, 910, 3600, 14000];

function ensureOfflineAnalyser() {
  const a = localAudio();
  if (!a || _analyser) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    _audioCtx = new AC();
    const src = _audioCtx.createMediaElementSource(a);
    _webBassFilter = _audioCtx.createBiquadFilter();
    _webBassFilter.type = 'lowshelf';
    _webBassFilter.frequency.value = 95;
    _webBassFilter.gain.value = 0;
    _webEqFilters = WEB_EQ_FREQS.map((freq, idx) => {
      const f = _audioCtx.createBiquadFilter();
      f.type = idx === 0 ? 'lowshelf' : (idx === WEB_EQ_FREQS.length - 1 ? 'highshelf' : 'peaking');
      f.frequency.value = freq;
      f.Q.value = 1.0;
      f.gain.value = 0;
      return f;
    });
    _analyser = _audioCtx.createAnalyser();
    _analyser.fftSize = 64;
    _analyserData = new Uint8Array(_analyser.frequencyBinCount);
    let node = src;
    node.connect(_webBassFilter);
    node = _webBassFilter;
    for (const f of _webEqFilters) {
      node.connect(f);
      node = f;
    }
    node.connect(_analyser);
    _analyser.connect(_audioCtx.destination);
    if (typeof applyWebAudioEq === 'function') applyWebAudioEq();
  } catch (_e) {}
}
function applyWebAudioEq(bands, bassPct) {
  if (!_webEqFilters.length) return;
  try {
    const arr = Array.isArray(bands) && bands.length === 5 ? bands : [0, 0, 0, 0, 0];
    for (let i = 0; i < 5; i++) {
      _webEqFilters[i].gain.value = Math.max(-12, Math.min(12, Number(arr[i]) || 0));
    }
    if (_webBassFilter) {
      const b = Math.max(0, Math.min(100, Number(bassPct) || 0));
      _webBassFilter.gain.value = (b / 100) * 10;
    }
  } catch (_e) {}
}
function toggleVisualizer() {
  const next = !(store.get('viz', true) !== false);
  store.set('viz', next);
  syncVisualizerState();
  toast(next ? t('visualizer_on') : t('visualizer_off'));
}
function syncVisualizerState() {
  const cv = $('#np-viz');
  const on = store.get('viz', true) !== false && !Player.dataSaver;
  if (cv) cv.classList.toggle('hidden', !on);
  if (on) startVisualizerLoop();
  else if (_vizRaf) { cancelAnimationFrame(_vizRaf); _vizRaf = 0; }
}
function startVisualizerLoop() {
  if (_vizRaf) return;
  const cv = $('#np-viz');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const bars = 28;
  const heights = new Float32Array(bars);
  let phase = 0;
  const draw = () => {
    _vizRaf = 0;
    const on = store.get('viz', true) !== false;
    if (!on) return;
    const np = $('#nowplaying');
    const visible = !document.hidden && np && !np.classList.contains('hidden') && $('#np-player').classList.contains('active');
    if (visible) {
      const w = cv.width, h = cv.height;
      ctx.clearRect(0, 0, w, h);
      const playing = activeIsPlaying();
      const rgb = getComputedStyle(document.documentElement).getPropertyValue('--player-accent').trim() || '30, 215, 96';
      if (playing && isOfflineSong() && _analyser && _analyserData) {
        if (_audioCtx && _audioCtx.state === 'suspended') _audioCtx.resume().catch(() => {});
        _analyser.getByteFrequencyData(_analyserData);
        for (let i = 0; i < bars; i++) {
          const v = (_analyserData[i % _analyserData.length] || 0) / 255;
          heights[i] = heights[i] * 0.65 + v * 0.35;
        }
      } else {
        phase += playing ? 0.14 : 0.02;
        for (let i = 0; i < bars; i++) {
          const target = playing
            ? 0.22 + 0.55 * Math.abs(Math.sin(phase + i * 0.42) * Math.cos(phase * 0.63 - i * 0.19))
            : 0.06;
          heights[i] = heights[i] * 0.78 + target * 0.22;
        }
      }
      const gap = 3;
      const bw = (w - gap * (bars + 1)) / bars;
      const grad = ctx.createLinearGradient(0, h, 0, 0);
      grad.addColorStop(0, `rgba(${rgb}, 0.92)`);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0.92)');
      ctx.fillStyle = grad;
      for (let i = 0; i < bars; i++) {
        const bh = Math.max(3, heights[i] * (h - 6));
        const x = gap + i * (bw + gap);
        ctx.fillRect(x, h - bh - 2, bw, bh);
      }
    }
    _vizRaf = requestAnimationFrame(draw);
  };
  _vizRaf = requestAnimationFrame(draw);
}
