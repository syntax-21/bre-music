/* Bre Music — Device Sync (6-digit code + QR SVG), Listening Room (Jam Session),
   Mobile Track Swipe Gestures & Android Local MediaStore Scanner */

/* ================= Minimal Standards-Compliant QR Code SVG (Byte mode, ECC-L, v1–v5) ================= */
const _QR_GF_EXP = new Uint8Array(512);
const _QR_GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    _QR_GF_EXP[i] = x;
    _QR_GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) _QR_GF_EXP[i] = _QR_GF_EXP[i - 255];
})();
function _qrMul(a, b) { return (a === 0 || b === 0) ? 0 : _QR_GF_EXP[_QR_GF_LOG[a] + _QR_GF_LOG[b]]; }
function _qrRsGen(deg) {
  let poly = [1];
  for (let i = 0; i < deg; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const f = _QR_GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= _qrMul(poly[j], f);
    }
    poly = next;
  }
  return poly;
}
function _qrRsRem(data, deg) {
  const gen = _qrRsGen(deg);
  const res = new Uint8Array(deg);
  for (const b of data) {
    const factor = b ^ res[0];
    for (let i = 0; i < deg - 1; i++) res[i] = res[i + 1];
    res[deg - 1] = 0;
    for (let i = 0; i < deg; i++) res[i] ^= _qrMul(gen[i + 1], factor);
  }
  return res;
}
// Version table (ECC Level L, single block for v1..v5): [version, size, totalDataCW, ecCW, alignPos]
const _QR_VERSIONS = [
  [1, 21, 19, 7, []],
  [2, 25, 34, 10, [6, 18]],
  [3, 29, 55, 15, [6, 22]],
  [4, 33, 80, 20, [6, 26]],
  [5, 37, 108, 26, [6, 30]],
];
function buildQrMatrix(text) {
  const bytes = new TextEncoder().encode(String(text || ''));
  const ver = _QR_VERSIONS.find((v) => bytes.length + 2 <= v[2]);
  if (!ver) return null;
  const [, size, dataCW, ecCW, align] = ver;
  // Build bit buffer (Byte mode = 0100, 8-bit length)
  const bits = [];
  const pushBits = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  const maxBits = dataCW * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const cw = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    cw.push(v);
  }
  let padToggle = 0;
  while (cw.length < dataCW) { cw.push(padToggle ? 0x11 : 0xec); padToggle ^= 1; }
  const ec = _qrRsRem(cw, ecCW);
  const all = cw.concat([...ec]);

  const mat = Array.from({ length: size }, () => new Int8Array(size)); // 0 empty, 1 dark, -1 light
  const fn = Array.from({ length: size }, () => new Uint8Array(size));
  const setFn = (r, c, dark) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    mat[r][c] = dark ? 1 : -1;
    fn[r][c] = 1;
  };
  const placeFinder = (tr, tc) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const dark = r >= 0 && r <= 6 && c >= 0 && c <= 6 &&
          (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        setFn(tr + r, tc + c, dark);
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);
  for (let i = 8; i < size - 8; i++) {
    setFn(6, i, i % 2 === 0);
    setFn(i, 6, i % 2 === 0);
  }
  if (align.length >= 2) {
    const ar = align[1], ac = align[1];
    for (let r = -2; r <= 2; r++) {
      for (let c = -2; c <= 2; c++) {
        const d = Math.max(Math.abs(r), Math.abs(c));
        setFn(ar + r, ac + c, d !== 1);
      }
    }
  }
  // Reserve format info + dark module
  for (let i = 0; i <= 8; i++) {
    if (!fn[8][i]) setFn(8, i, false);
    if (!fn[i][8]) setFn(i, 8, false);
  }
  for (let i = size - 8; i < size; i++) {
    setFn(8, i, false);
    setFn(i, 8, false);
  }
  setFn(size - 8, 8, true);

  // Place data bits (mask 0: (r + c) % 2 === 0)
  let bitIdx = 0;
  const totalBits = all.length * 8;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    const goUp = ((col > 6 ? (size - 1 - col) : (size - 2 - col)) >> 1) % 2 === 0;
    for (let step = 0; step < size; step++) {
      const r = goUp ? (size - 1 - step) : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = col - dx;
        if (fn[r][c]) continue;
        let bit = 0;
        if (bitIdx < totalBits) {
          bit = (all[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
          bitIdx++;
        }
        if (((r + c) & 1) === 0) bit ^= 1; // Mask 0
        mat[r][c] = bit ? 1 : -1;
      }
    }
  }
  // Format info for ECC-L (01) + Mask 0 (000) -> 01000 -> BCH+XOR = 0x77c4
  // Indexed by bit b = 0 (LSB) .. 14 (MSB) per ISO 18004
  const fmt = 0x77c4;
  const fbit = (b) => ((fmt >> b) & 1) === 1;
  const rCoords = [0, 1, 2, 3, 4, 5, 7, 8, 8, 8, 8, 8, 8, 8, 8];
  const cCoords = [8, 8, 8, 8, 8, 8, 8, 8, 7, 5, 4, 3, 2, 1, 0];
  for (let b = 0; b < 15; b++) {
    const dark = fbit(b);
    mat[rCoords[b]][cCoords[b]] = dark ? 1 : -1;
    if (b < 8) mat[8][size - 1 - b] = dark ? 1 : -1;
    else mat[size - 15 + b][8] = dark ? 1 : -1;
  }
  return mat;
}
function renderQrSvg(text) {
  const mat = buildQrMatrix(text);
  if (!mat) return '';
  const n = mat.length;
  const q = 2; // quiet zone
  const dim = n + q * 2;
  let paths = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (mat[r][c] === 1) paths += `M${c + q},${r + q}h1v1h-1z`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges"><rect width="${dim}" height="${dim}" fill="#ffffff"/><path d="${paths}" fill="#000000"/></svg>`;
}

/* ================= Device Sync Modal (6-Digit Code & QR) ================= */
function openDeviceSyncModal(initialTab = 'send') {
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  if (actions) actions.classList.remove('hidden');
  $('#modal-title').textContent = t('device_sync');

  let tab = initialTab;
  const render = () => {
    body.innerHTML = `
      <div class="pl-presets" style="margin-bottom:14px">
        <button type="button" class="chip${tab === 'send' ? ' active' : ''}" data-st="send">${esc(t('sync_send'))}</button>
        <button type="button" class="chip${tab === 'recv' ? ' active' : ''}" data-st="recv">${esc(t('sync_receive'))}</button>
      </div>
      <div id="sync-panel"></div>`;
    $$('[data-st]', body).forEach((b) => b.addEventListener('click', () => { tab = b.dataset.st; render(); }));
    const panel = $('#sync-panel', body);
    if (tab === 'send') {
      panel.innerHTML = `
        <div class="pl-form-hint">${esc(t('device_sync_sub'))}</div>
        <div id="sync-out"></div>
        <div class="pl-form-actions">
          <button type="button" class="pill-btn primary" id="sync-gen-btn">${icon('i-qr')}<span>${esc(t('sync_send'))}</span></button>
        </div>`;
      $('#sync-gen-btn', panel).addEventListener('click', async () => {
        const btn = $('#sync-gen-btn', panel);
        btn.disabled = true;
        try {
          const payload = buildBackupPayload();
          const r = await fetch('/api/sync/push', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          const j = await r.json();
          if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
          const qr = renderQrSvg(j.code);
          $('#sync-out', panel).innerHTML = `
            <div class="sync-code-box">
              <div class="sync-code-val">${esc(j.code)}</div>
              ${qr ? `<div class="qr-wrap">${qr}</div>` : ''}
              <div class="pl-form-hint" style="margin:0;text-align:center">${esc(t('sync_code_hint'))}</div>
              <button type="button" class="pill-btn" id="sync-copy-code">${icon('i-share')}<span>${esc(t('copy_code'))}</span></button>
            </div>`;
          $('#sync-copy-code', panel).addEventListener('click', async () => {
            try { await navigator.clipboard.writeText(j.code); toast(t('link_copied')); } catch (_e) { toast(j.code); }
          });
        } catch (e) {
          toast(`${t('sync_code_failed')}: ${e.message || 'error'}`);
        } finally {
          btn.disabled = false;
        }
      });
    } else {
      panel.innerHTML = `
        <form class="pl-form" id="sync-recv-form" autocomplete="off">
          <label class="pl-form-label" for="sync-code-inp">${esc(t('sync_code_label'))}</label>
          <input id="sync-code-inp" class="pl-form-input" type="text" maxlength="6" placeholder="AB3K9Z" style="text-transform:uppercase;letter-spacing:0.2em;text-align:center;font-size:22px" />
          <div class="pl-form-hint">${esc(t('restore_hint'))}</div>
          <div class="pl-form-actions">
            <button type="submit" class="pill-btn primary" id="sync-pull-btn">${icon('i-download')}<span>${esc(t('restore'))}</span></button>
          </div>
        </form>`;
      const inp = $('#sync-code-inp', panel);
      setTimeout(() => inp && inp.focus(), 50);
      $('#sync-recv-form', panel).addEventListener('submit', async (e) => {
        e.preventDefault();
        const code = (inp.value || '').trim().toUpperCase();
        if (!/^[A-Z2-9]{6}$/.test(code)) { inp.classList.add('shake'); setTimeout(() => inp.classList.remove('shake'), 400); return; }
        const btn = $('#sync-pull-btn', panel);
        btn.disabled = true;
        try {
          const r = await fetch(`/api/sync/pull/${encodeURIComponent(code)}`);
          const j = await r.json();
          if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
          applyBackupPayload(j);
        } catch (err) {
          toast(`${t('sync_pull_failed')}: ${err.message || ''}`);
          btn.disabled = false;
        }
      });
    }
  };
  render();
  modal.classList.remove('hidden');
}

/* ================= Listening Room (Jam Session) ================= */
const RoomSync = {
  code: '',
  hostToken: '',
  isHost: false,
  peerId: 'p_' + Math.random().toString(36).slice(2, 10),
  timer: null,
  lastState: null,
  _pushTimer: null,
  _applying: false,
  _knownRoomQ: new Set(),

  get active() { return !!this.code; },

  updateUI() {
    const banner = $('#room-banner');
    const txt = $('#room-banner-text');
    const tbBtn = $('#tb-room-btn');
    if (tbBtn) tbBtn.classList.toggle('hidden', !this.active);
    if (!banner) return;
    if (!this.active) {
      banner.classList.add('hidden');
      return;
    }
    banner.classList.remove('hidden');
    const count = (this.lastState && this.lastState.listeners) || 1;
    const role = this.isHost ? t('room_host') : t('room_guest');
    if (txt) txt.textContent = `Room ${this.code} · ${role} · ${count} ${t('room_listeners')}`;
  },

  async create(name) {
    const s = Player.current && !isOfflineSong(Player.current) ? Player.current : null;
    const r = await fetch('/api/room/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: name || 'Bre Jam Session',
        track: s ? slimSong(s) : null,
        playing: activeIsPlaying(),
        position: activeCurrentTime(),
        speed: Player.speed || 1,
      }),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
    this.leave(true);
    this.code = j.code;
    this.hostToken = j.hostToken;
    this.isHost = true;
    this.lastState = j.state;
    this._knownRoomQ = new Set((j.state.queue || []).map((q) => q.videoId));
    this.startPolling();
    this.updateUI();
    toast(`${t('room_created')}: ${this.code}`);
    return j;
  },

  async join(rawCode) {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!/^[A-Z2-9]{6}$/.test(code)) throw new Error(t('room_code_invalid'));
    const r = await fetch(`/api/room/${encodeURIComponent(code)}?peer=${encodeURIComponent(this.peerId)}`);
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
    this.leave(true);
    this.code = code;
    this.hostToken = '';
    this.isHost = false;
    this.lastState = j;
    this.startPolling();
    this.updateUI();
    this.applyGuestState(j);
    toast(`${t('room_joined')} ${code}`);
    return j;
  },

  joinFromRoute(code) {
    this.join(code).then(() => openRoomModal()).catch((e) => toast(e.message || t('room_not_found')));
  },

  leave(silent = false) {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (this._pushTimer) { clearTimeout(this._pushTimer); this._pushTimer = null; }
    this.code = '';
    this.hostToken = '';
    this.isHost = false;
    this.lastState = null;
    this._knownRoomQ.clear();
    this.updateUI();
    if (!silent) toast(t('room_left'));
  },

  startPolling() {
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => this.poll(), 3500);
  },

  async poll() {
    if (!this.code) return;
    try {
      const r = await fetch(`/api/room/${encodeURIComponent(this.code)}?peer=${encodeURIComponent(this.peerId)}`);
      if (r.status === 404) { this.leave(true); toast(t('room_ended')); return; }
      if (!r.ok) return;
      const st = await r.json();
      this.lastState = st;
      this.updateUI();
      if (this.isHost) {
        // Pull any guest-requested tracks into host queue
        for (const tr of (st.queue || [])) {
          if (tr && tr.videoId && !this._knownRoomQ.has(tr.videoId)) {
            this._knownRoomQ.add(tr.videoId);
            if (!Player.current || Player.current.videoId !== tr.videoId) {
              queueSong(tr, false);
            }
          }
        }
      } else {
        this.applyGuestState(st);
      }
    } catch (_e) {}
  },

  applyGuestState(st) {
    if (!st || !st.track || !st.track.videoId || this._applying) return;
    this._applying = true;
    try {
      const elapsed = st.playing ? Math.max(0, (st.serverNow - st.updatedAt) / 1000) * (st.speed || 1) : 0;
      const targetPos = Math.max(0, (Number(st.position) || 0) + elapsed);
      const sameTrack = Player.current && Player.current.videoId === st.track.videoId;
      if (!sameTrack) {
        playSong(st.track, [st.track], 0, `Room ${st.code}`);
        setTimeout(() => {
          if (targetPos > 2) activeSeekTo(targetPos);
          if (!st.playing) userPause();
        }, 900);
      } else {
        const cur = activeCurrentTime();
        if (Math.abs(cur - targetPos) > 3.5) activeSeekTo(targetPos);
        const playing = activeIsPlaying();
        if (st.playing && !playing) userPlay();
        else if (!st.playing && playing) userPause();
      }
    } finally {
      setTimeout(() => { this._applying = false; }, 350);
    }
  },

  onHostPlaybackChange() {
    if (!this.isHost || !this.code || !this.hostToken || this._applying) return;
    clearTimeout(this._pushTimer);
    this._pushTimer = setTimeout(() => this.pushHostState(), 400);
  },

  async pushHostState() {
    if (!this.isHost || !this.code || !this.hostToken) return;
    const s = Player.current && !isOfflineSong(Player.current) ? Player.current : null;
    try {
      const r = await fetch(`/api/room/${encodeURIComponent(this.code)}/state`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hostToken: this.hostToken,
          track: s ? slimSong(s) : null,
          playing: activeIsPlaying(),
          position: activeCurrentTime(),
          speed: Player.speed || 1,
        }),
      });
      if (r.ok) {
        this.lastState = await r.json();
        this.updateUI();
      }
    } catch (_e) {}
  },

  async addTrack(song) {
    if (!this.code || !song || !song.videoId || isOfflineSong(song)) return;
    const r = await fetch(`/api/room/${encodeURIComponent(this.code)}/queue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ track: slimSong(song) }),
    });
    if (r.ok) {
      this.lastState = await r.json();
      toast(`${t('room_added_track')} ${this.code}`);
    } else {
      toast(t('room_add_failed'));
    }
  },
};

function openRoomModal() {
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  if (actions) actions.classList.remove('hidden');
  $('#modal-title').textContent = t('listening_room');

  if (RoomSync.active) {
    const shareUrl = `${location.origin}${location.pathname}#/room/${RoomSync.code}`;
    const qr = renderQrSvg(shareUrl);
    const st = RoomSync.lastState || {};
    body.innerHTML = `
      <div class="sync-code-box">
        <div style="font-size:12px;font-weight:800;color:var(--muted);text-transform:uppercase">${esc(RoomSync.isHost ? t('room_host') : t('room_guest'))} · ${st.listeners || 1} ${esc(t('room_listeners'))}</div>
        <div class="sync-code-val">${esc(RoomSync.code)}</div>
        ${qr ? `<div class="qr-wrap">${qr}</div>` : ''}
        <div class="share-card-actions" style="width:100%">
          <button type="button" class="pill-btn primary" id="rm-share">${icon('i-share')}<span>${esc(t('room_share_link'))}</span></button>
          ${RoomSync.isHost ? `<button type="button" class="pill-btn" id="rm-sync-now">${icon('i-repeat')}<span>${esc(t('room_sync_now'))}</span></button>` : ''}
          <button type="button" class="pill-btn" id="rm-leave">${icon('i-x')}<span>${esc(t('room_leave'))}</span></button>
        </div>
      </div>`;
    $('#rm-share', body).addEventListener('click', async () => {
      if (navigator.share) {
        try { await navigator.share({ title: `Bre Music Room ${RoomSync.code}`, url: shareUrl }); return; } catch (_e) {}
      }
      try { await navigator.clipboard.writeText(shareUrl); toast(t('link_copied')); } catch (_e) { toast(shareUrl); }
    });
    const sn = $('#rm-sync-now', body);
    if (sn) sn.addEventListener('click', () => { RoomSync.pushHostState(); toast(t('room_synced')); });
    $('#rm-leave', body).addEventListener('click', () => { RoomSync.leave(); closeModal(); });
  } else {
    body.innerHTML = `
      <div class="pl-form-hint">${esc(t('listening_room_sub'))}</div>
      <div class="pl-form" style="gap:10px">
        <button type="button" class="pill-btn primary" id="rm-create-btn" style="justify-content:center">${icon('i-users')}<span>${esc(t('room_create'))}</span></button>
        <div style="text-align:center;font-size:12px;color:var(--muted);font-weight:700;margin:4px 0">${esc(t('room_or_join'))}</div>
        <form id="rm-join-form" class="pl-form" autocomplete="off">
          <input id="rm-code-inp" class="pl-form-input" type="text" maxlength="6" placeholder="${esc(t('room_code_ph'))}" style="text-transform:uppercase;letter-spacing:0.2em;text-align:center;font-size:20px" />
          <button type="submit" class="pill-btn" style="justify-content:center">${icon('i-fwd')}<span>${esc(t('room_join'))}</span></button>
        </form>
      </div>`;
    $('#rm-create-btn', body).addEventListener('click', async () => {
      try { await RoomSync.create(); openRoomModal(); } catch (e) { toast(e.message || t('room_not_found')); }
    });
    $('#rm-join-form', body).addEventListener('submit', async (e) => {
      e.preventDefault();
      const code = ($('#rm-code-inp', body).value || '').trim().toUpperCase();
      try { await RoomSync.join(code); openRoomModal(); } catch (err) { toast(err.message || t('room_not_found')); }
    });
  }
  modal.classList.remove('hidden');
}

/* ================= Mobile Track Row Swipe Gestures ================= */
function bindTrackSwipe(root) {
  if (!root || !('ontouchstart' in window)) return;
  $$('.track', root).forEach((row) => {
    if (row._swipeBound) return;
    row._swipeBound = true;
    let sx = 0, sy = 0, dx = 0, active = false;
    row.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1 || e.target.closest('button, input')) return;
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      dx = 0;
      active = true;
      row.style.transition = 'none';
    }, { passive: true });
    row.addEventListener('touchmove', (e) => {
      if (!active || e.touches.length !== 1) return;
      const cx = e.touches[0].clientX - sx;
      const cy = e.touches[0].clientY - sy;
      if (Math.abs(cy) > 22 && Math.abs(cy) > Math.abs(cx)) {
        active = false;
        row.style.transition = '';
        row.style.transform = '';
        row.classList.remove('swipe-next', 'swipe-fav');
        return;
      }
      if (Math.abs(cx) > 16 && Math.abs(cx) > Math.abs(cy) * 1.4) {
        dx = Math.max(-96, Math.min(96, cx));
        row.style.transform = `translateX(${dx * 0.55}px)`;
        row.classList.toggle('swipe-next', dx > 54);
        row.classList.toggle('swipe-fav', dx < -54);
      }
    }, { passive: true });
    row.addEventListener('touchend', () => {
      if (!active) return;
      active = false;
      row.style.transition = '';
      row.style.transform = '';
      row.classList.remove('swipe-next', 'swipe-fav');
      if (Math.abs(dx) < 62) return;
      let it;
      try { it = JSON.parse(row.dataset.item || 'null'); } catch (_e) { return; }
      if (!it || !it.videoId) return;
      const song = songFromItem(it);
      if (dx > 62) queueSong(song, true);
      else if (dx < -62) Library.toggleFav(song);
    }, { passive: true });
  });
}

/* ================= Android Native Local Music Scanner Bridge ================= */
let _androidScanImportQueue = [];
let _androidScanImported = 0;
window.__breLocalAudioList = (jsonStr) => {
  let items = [];
  try { items = JSON.parse(jsonStr || '[]'); } catch (_e) { items = []; }
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  if (actions) actions.classList.remove('hidden');
  $('#modal-title').textContent = t('scan_local_audio');
  if (!Array.isArray(items) || !items.length) {
    body.innerHTML = `<div class="pl-form-hint">${esc(t('scan_no_audio'))}</div>`;
    modal.classList.remove('hidden');
    return;
  }
  const selected = new Set(items.slice(0, 20).map((x) => x.id));
  body.innerHTML = `
    <div class="pl-form-hint"><b>${items.length}</b> ${esc(t('scan_found_hint'))}</div>
    <div class="card-picker-list" id="scan-pick-list" style="max-height:44vh">
      ${items.map((x) => `<button type="button" class="card-line-pick${selected.has(x.id) ? ' sel' : ''}" data-mid="${esc(x.id)}">${esc(x.title)} — <span style="opacity:.7">${esc(x.artist || 'Unknown')} (${fmtTime(x.duration)})</span></button>`).join('')}
    </div>
    <div class="share-card-actions" style="margin-top:12px">
      <button type="button" class="pill-btn" id="scan-all-btn">${esc(t('select_all'))}</button>
      <button type="button" class="pill-btn primary" id="scan-go-btn">${icon('i-download')}<span>${esc(t('import_btn'))} (<span id="scan-cnt">${selected.size}</span>)</span></button>
    </div>`;
  const updateCnt = () => { const el = $('#scan-cnt', body); if (el) el.textContent = String(selected.size); };
  $$('.card-line-pick', body).forEach((b) => b.addEventListener('click', () => {
    const id = Number(b.dataset.mid);
    if (selected.has(id)) selected.delete(id);
    else selected.add(id);
    b.classList.toggle('sel', selected.has(id));
    updateCnt();
  }));
  $('#scan-all-btn', body).addEventListener('click', () => {
    const allSel = selected.size === items.length;
    selected.clear();
    if (!allSel) items.forEach((x) => selected.add(x.id));
    $$('.card-line-pick', body).forEach((b) => b.classList.toggle('sel', selected.has(Number(b.dataset.mid))));
    updateCnt();
  });
  $('#scan-go-btn', body).addEventListener('click', () => {
    if (!selected.size) return;
    _androidScanImportQueue = items.filter((x) => selected.has(x.id));
    _androidScanImported = 0;
    closeModal();
    toast(`${t('importing')} (${_androidScanImportQueue.length})`);
    _importNextScannedAudio();
  });
  modal.classList.remove('hidden');
};
function _importNextScannedAudio() {
  if (!_androidScanImportQueue.length) {
    if (_androidScanImported > 0) {
      toast(`+${_androidScanImported} ${t('offline_songs_unit')}`);
      if ((location.hash || '').startsWith('#/library')) route();
    }
    return;
  }
  const next = _androidScanImportQueue.shift();
  try {
    window.BreAndroid.importLocalAudioById(Number(next.id));
  } catch (_e) {
    _importNextScannedAudio();
  }
}
window.__breLocalAudioImported = async (metaJson, b64) => {
  try {
    const meta = JSON.parse(metaJson || '{}');
    if (b64) {
      const bin = atob(b64);
      const u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      const blob = new Blob([u8], { type: meta.mimeType || 'audio/mpeg' });
      await OfflineDB.put({
        id: 'off_ms_' + meta.id,
        title: meta.title || 'Audio',
        artist: meta.artist || t('local_audio'),
        album: meta.album || '',
        cover: '',
        duration: Number(meta.duration) || 0,
        size: blob.size,
        type: blob.type,
        blob,
        addedAt: Date.now(),
      });
      _androidScanImported++;
    }
  } catch (_e) {}
  _importNextScannedAudio();
};
