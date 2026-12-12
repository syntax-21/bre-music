/* Bre Music — Local library, IndexedDB offline tracks & ID3v2 metadata parser */

const Library = {
  get favorites() { return store.get('fav', []); },
  isFav(id) { return this.favorites.some((s) => s.videoId === id); },
  toggleFav(song) {
    let f = this.favorites;
    if (this.isFav(song.videoId)) { f = f.filter((s) => s.videoId !== song.videoId); toast(t('removed_favorites')); }
    else { f.unshift(song); toast(t('added_favorites')); }
    store.set('fav', f);
    updateLikeButtons();
    renderSidebarLibrary();
  },
  get playlists() { return store.get('pls', []); },
  createPlaylist(name) {
    const pls = this.playlists;
    const pl = { id: 'local_' + Date.now(), name, tracks: [] };
    pls.unshift(pl); store.set('pls', pls); renderSidebarLibrary(); return pl;
  },
  addToPlaylist(pid, song) {
    const pls = this.playlists;
    const pl = pls.find((p) => p.id === pid);
    if (!pl) return;
    if (!pl.tracks.some((t) => t.videoId === song.videoId)) pl.tracks.push(song);
    store.set('pls', pls);
  },
  removeFromPlaylist(pid, vid) {
    const pls = this.playlists;
    const pl = pls.find((p) => p.id === pid);
    if (!pl) return;
    pl.tracks = pl.tracks.filter((t) => t.videoId !== vid);
    store.set('pls', pls);
  },
  deletePlaylist(pid) { store.set('pls', this.playlists.filter((p) => p.id !== pid)); renderSidebarLibrary(); },
  renamePlaylist(pid, name) {
    const n = String(name || '').trim();
    if (!n) return;
    const pls = this.playlists;
    const pl = pls.find((p) => p.id === pid);
    if (!pl) return;
    pl.name = n;
    store.set('pls', pls);
    renderSidebarLibrary();
  },
  moveInPlaylist(pid, from, dir) {
    const pls = this.playlists;
    const pl = pls.find((p) => p.id === pid);
    if (!pl) return false;
    const to = from + dir;
    if (to < 0 || to >= pl.tracks.length) return false;
    const [item] = pl.tracks.splice(from, 1);
    pl.tracks.splice(to, 0, item);
    store.set('pls', pls);
    return true;
  },
  get saved() { return store.get('sav', []); },
  isSaved(browseId) { return this.saved.some((s) => s.browseId === browseId); },
  toggleSaved(item) {
    let sv = this.saved;
    if (this.isSaved(item.browseId)) { sv = sv.filter((s) => s.browseId !== item.browseId); toast(t('removed_library')); }
    else { sv.unshift(item); toast(t('saved_library')); }
    store.set('sav', sv);
    renderSidebarLibrary();
  },
  get history() { return store.get('hist', []); },
  pushHistory(song) {
    let h = this.history.filter((s) => s.videoId !== song.videoId);
    h.unshift(Object.assign({}, song, { playedAt: Date.now() }));
    store.set('hist', h.slice(0, 100));
    // play stats (local scrobble + period log)
    const now = Date.now();
    const st = store.get('stats', {});
    const k = song.videoId;
    if (!st[k]) st[k] = { title: song.title, artist: song.artist || '', thumbnail: song.thumbnail, plays: 0, secs: 0, last: 0 };
    st[k].plays++; st[k].last = now;
    st[k].title = song.title; st[k].thumbnail = song.thumbnail;
    store.set('stats', st);
    const log = store.get('playlog', []);
    log.unshift({ v: k, t: song.title || '', a: song.artist || '', th: song.thumbnail || '', ts: now, s: 0 });
    store.set('playlog', log.slice(0, 2000));
  },
  get stats() { return store.get('stats', {}); },
  get playlog() { return store.get('playlog', []); },
  addListenTime(videoId, secs) {
    const st = store.get('stats', {});
    if (st[videoId]) { st[videoId].secs += secs; store.set('stats', st); }
    const log = store.get('playlog', []);
    if (log[0] && log[0].v === videoId) {
      log[0].s = Math.round(((Number(log[0].s) || 0) + secs) * 10) / 10;
      store.set('playlog', log);
    }
  },
  /* ---- Podcast finished markers ---- */
  get podDone() { return store.get('poddone', {}); },
  isPodDone(vid) { return !!(vid && this.podDone[vid]); },
  markPodDone(vid, done = true) {
    if (!vid) return;
    const m = Object.assign({}, this.podDone);
    if (done) m[vid] = Date.now();
    else delete m[vid];
    const keys = Object.keys(m);
    if (keys.length > 500) keys.slice(0, keys.length - 500).forEach((k) => delete m[k]);
    store.set('poddone', m);
  },
  /* ---- Radio Blacklist (songs & artists) ---- */
  get blacklist() {
    const b = store.get('blacklist', null);
    return (b && typeof b === 'object') ? { songs: Array.isArray(b.songs) ? b.songs : [], artists: Array.isArray(b.artists) ? b.artists : [] } : { songs: [], artists: [] };
  },
  blockSong(song) {
    if (!song || !song.videoId) return;
    const bl = this.blacklist;
    if (!bl.songs.some((x) => x.videoId === song.videoId)) {
      bl.songs.unshift({ videoId: song.videoId, title: song.title || '', artist: song.artist || '' });
      bl.songs = bl.songs.slice(0, 300);
      store.set('blacklist', bl);
    }
  },
  blockArtist(artistName) {
    const clean = String(artistName || '').split(',')[0].trim();
    if (!clean) return;
    const bl = this.blacklist;
    if (!bl.artists.some((a) => a.toLowerCase() === clean.toLowerCase())) {
      bl.artists.unshift(clean);
      bl.artists = bl.artists.slice(0, 150);
      store.set('blacklist', bl);
    }
  },
  unblockSong(videoId) {
    const bl = this.blacklist;
    bl.songs = bl.songs.filter((x) => x.videoId !== videoId);
    store.set('blacklist', bl);
  },
  unblockArtist(name) {
    const bl = this.blacklist;
    bl.artists = bl.artists.filter((a) => a.toLowerCase() !== String(name || '').toLowerCase());
    store.set('blacklist', bl);
  },
  isBlocked(song) {
    if (!song) return false;
    const bl = this.blacklist;
    if (song.videoId && bl.songs.some((x) => x.videoId === song.videoId)) return true;
    const art = String(song.artist || song.subtitle || '').toLowerCase();
    if (art && bl.artists.some((a) => art.includes(a.toLowerCase()))) return true;
    return false;
  },
  /* ---- Playlist helpers ---- */
  dedupePlaylist(pid) {
    const pls = this.playlists;
    const pl = pls.find((p) => p.id === pid);
    if (!pl) return 0;
    const seen = new Set();
    const before = pl.tracks.length;
    pl.tracks = pl.tracks.filter((tr) => {
      if (!tr || !tr.videoId || seen.has(tr.videoId)) return false;
      seen.add(tr.videoId);
      return true;
    });
    store.set('pls', pls);
    return before - pl.tracks.length;
  },
  saveQueueAsPlaylist(name, tracks) {
    const list = (tracks || []).filter((s) => s && s.videoId && !s._offlineId);
    if (!list.length) return null;
    const pl = this.createPlaylist(name || `Queue ${new Date().toLocaleDateString()}`);
    list.forEach((s) => this.addToPlaylist(pl.id, s));
    return pl;
  },
};

/* ================= Offline Local Audio + Lyrics Cache (IndexedDB v2) ================= */
const OfflineDB = {
  _dbp: null,
  open() {
    if (this._dbp) return this._dbp;
    this._dbp = new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('IndexedDB unavailable'));
      const req = indexedDB.open('bre_music_offline_v1', 2);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('tracks')) {
          db.createObjectStore('tracks', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('lyrics_cache')) {
          db.createObjectStore('lyrics_cache', { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return this._dbp;
  },
  async list() {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('tracks', 'readonly');
      const req = tx.objectStore('tracks').getAll();
      req.onsuccess = () => resolve((req.result || []).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0)));
      req.onerror = () => reject(req.error);
    });
  },
  async get(id) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('tracks', 'readonly');
      const req = tx.objectStore('tracks').get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  },
  async put(rec) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('tracks', 'readwrite');
      tx.objectStore('tracks').put(rec);
      tx.oncomplete = () => resolve(rec);
      tx.onerror = () => reject(tx.error);
    });
  },
  async remove(id) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('tracks', 'readwrite');
      tx.objectStore('tracks').delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },
  async getLyrics(id) {
    if (!id) return null;
    try {
      const db = await this.open();
      return await new Promise((resolve) => {
        const tx = db.transaction('lyrics_cache', 'readonly');
        const req = tx.objectStore('lyrics_cache').get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch (_e) { return null; }
  },
  async putLyrics(rec) {
    if (!rec || !rec.id) return;
    try {
      const db = await this.open();
      await new Promise((resolve) => {
        const tx = db.transaction('lyrics_cache', 'readwrite');
        tx.objectStore('lyrics_cache').put(Object.assign({}, rec, { savedAt: Date.now() }));
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch (_e) {}
  },
  async clearLyricsCache() {
    try {
      const db = await this.open();
      await new Promise((resolve) => {
        const tx = db.transaction('lyrics_cache', 'readwrite');
        tx.objectStore('lyrics_cache').clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch (_e) {}
  },
  async storageStats() {
    try {
      const tracks = await this.list();
      const totalBytes = tracks.reduce((sum, x) => sum + (Number(x.size) || 0), 0);
      const db = await this.open();
      const lyricsCount = await new Promise((resolve) => {
        const tx = db.transaction('lyrics_cache', 'readonly');
        const req = tx.objectStore('lyrics_cache').count();
        req.onsuccess = () => resolve(Number(req.result) || 0);
        req.onerror = () => resolve(0);
      });
      return { trackCount: tracks.length, totalBytes, lyricsCount };
    } catch (_e) { return { trackCount: 0, totalBytes: 0, lyricsCount: 0 }; }
  },
};

/* ---- Pure JS ID3v2 Tag + Embedded Cover Art Reader (Offline MP3) ---- */
function decodeId3Text(bytes, enc) {
  if (!bytes || !bytes.length) return '';
  try {
    if (enc === 1 || enc === 2) {
      const hasBom = bytes.length >= 2 && ((bytes[0] === 0xFF && bytes[1] === 0xFE) || (bytes[0] === 0xFE && bytes[1] === 0xFF));
      const le = hasBom ? bytes[0] === 0xFF : (enc === 1);
      const start = hasBom ? 2 : 0;
      return new TextDecoder(le ? 'utf-16le' : 'utf-16be').decode(bytes.subarray(start)).replace(/\0+$/, '').trim();
    }
    if (enc === 3) return new TextDecoder('utf-8').decode(bytes).replace(/\0+$/, '').trim();
    return new TextDecoder('iso-8859-1').decode(bytes).replace(/\0+$/, '').trim();
  } catch (_e) { return ''; }
}
async function compressCoverBlob(blob) {
  return new Promise((resolve) => {
    const u = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const size = 300;
        const cv = document.createElement('canvas');
        cv.width = size; cv.height = size;
        const ctx = cv.getContext('2d');
        const m = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, size, size);
        resolve(cv.toDataURL('image/jpeg', 0.82));
      } catch (_e) { resolve(''); }
      finally { URL.revokeObjectURL(u); }
    };
    img.onerror = () => { URL.revokeObjectURL(u); resolve(''); };
    img.src = u;
  });
}
async function parseID3Metadata(buf) {
  const out = { title: '', artist: '', album: '', cover: '' };
  const view = new DataView(buf);
  const u8 = new Uint8Array(buf);
  if (u8.length < 10 || u8[0] !== 0x49 || u8[1] !== 0x44 || u8[2] !== 0x33) return out; // 'ID3'
  const ver = u8[3];
  const tagSize = ((u8[6] & 0x7F) << 21) | ((u8[7] & 0x7F) << 14) | ((u8[8] & 0x7F) << 7) | (u8[9] & 0x7F);
  const limit = Math.min(u8.length, 10 + tagSize);
  let pos = 10;
  // Skip extended header if flag bit 6 set
  if ((u8[5] & 0x40) && pos + 4 <= limit) {
    const extSz = ver === 4
      ? ((u8[pos] & 0x7F) << 21) | ((u8[pos + 1] & 0x7F) << 14) | ((u8[pos + 2] & 0x7F) << 7) | (u8[pos + 3] & 0x7F)
      : view.getUint32(pos);
    pos += (ver === 4 ? extSz : extSz + 4);
  }
  while (pos + (ver === 2 ? 6 : 10) <= limit) {
    if (u8[pos] === 0) break;
    let id = '', fSize = 0, hdr = 10;
    if (ver === 2) {
      hdr = 6;
      id = String.fromCharCode(u8[pos], u8[pos + 1], u8[pos + 2]);
      fSize = (u8[pos + 3] << 16) | (u8[pos + 4] << 8) | u8[pos + 5];
    } else {
      id = String.fromCharCode(u8[pos], u8[pos + 1], u8[pos + 2], u8[pos + 3]);
      fSize = ver === 4
        ? ((u8[pos + 4] & 0x7F) << 21) | ((u8[pos + 5] & 0x7F) << 14) | ((u8[pos + 6] & 0x7F) << 7) | (u8[pos + 7] & 0x7F)
        : view.getUint32(pos + 4);
    }
    if (fSize <= 0 || pos + hdr + fSize > limit) break;
    const data = u8.subarray(pos + hdr, pos + hdr + fSize);
    if (id === 'TIT2' || id === 'TT2') out.title = decodeId3Text(data.subarray(1), data[0]);
    else if (id === 'TPE1' || id === 'TP1') out.artist = decodeId3Text(data.subarray(1), data[0]);
    else if (id === 'TALB' || id === 'TAL') out.album = decodeId3Text(data.subarray(1), data[0]);
    else if ((id === 'APIC' || id === 'PIC') && !out.cover && data.length > 16) {
      const enc = data[0];
      let p = 1;
      let mime = 'image/jpeg';
      if (id === 'PIC') {
        const fmt = String.fromCharCode(data[1], data[2], data[3]).toLowerCase();
        mime = fmt === 'png' ? 'image/png' : 'image/jpeg';
        p = 4;
      } else {
        let endM = p;
        while (endM < data.length && data[endM] !== 0) endM++;
        mime = new TextDecoder('iso-8859-1').decode(data.subarray(p, endM)) || 'image/jpeg';
        p = endM + 1;
      }
      p += 1; // picture type byte
      // Skip null-terminated description
      if (enc === 1 || enc === 2) {
        while (p + 1 < data.length && !(data[p] === 0 && data[p + 1] === 0)) p += 2;
        p += 2;
      } else {
        while (p < data.length && data[p] !== 0) p++;
        p += 1;
      }
      if (p < data.length) {
        out.cover = await compressCoverBlob(new Blob([data.subarray(p)], { type: mime }));
      }
    }
    pos += hdr + fSize;
  }
  return out;
}
