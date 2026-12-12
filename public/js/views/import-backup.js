/* Bre Music — YouTube Music / Spotify import & Library JSON backup / restore */

/* ---- import a public YT Music playlist/album into local library ---- */
function openImportForm() {
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  $('#modal-title').textContent = t('import_modal_title');
  if (actions) actions.classList.add('hidden');
  body.innerHTML = `<form class="pl-form" id="im-form" autocomplete="off">
      <div class="pl-form-cover im" aria-hidden="true">${icon('i-download')}</div>
      <label class="pl-form-label" for="im-form-url">${esc(t('link_label'))}</label>
      <input id="im-form-url" class="pl-form-input" type="text" inputmode="url" placeholder="https://open.spotify.com/playlist/… | music.youtube.com/…" />
      <div class="pl-form-hint">${esc(t('import_hint'))}</div>
      <div class="pl-form-actions">
        <button type="button" class="pill-btn" id="im-form-cancel">${esc(t('cancel'))}</button>
        <button type="submit" class="pill-btn primary" id="im-form-go">${icon('i-download')}<span>${esc(t('import_btn'))}</span></button>
      </div>
    </form>`;
  const input = $('#im-form-url');
  const goBtn = $('#im-form-go');
  const submit = async () => {
    const url = (input && input.value || '').trim();
    if (!url) {
      if (input) { input.focus(); input.classList.add('shake'); setTimeout(() => input.classList.remove('shake'), 400); }
      return;
    }
    if (goBtn) { goBtn.disabled = true; goBtn.innerHTML = icon('i-download') + `<span>${esc(t('importing'))}</span>`; }
    try {
      await importFromLink(url);
      closeModal();
    } catch (e) {
      toast('Import failed: ' + (e.message || 'try again'));
      if (goBtn) { goBtn.disabled = false; goBtn.innerHTML = icon('i-download') + `<span>${esc(t('import_btn'))}</span>`; }
    }
  };
  $('#im-form').addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  $('#im-form-cancel').addEventListener('click', closeModal);
  modal.classList.remove('hidden');
  setTimeout(() => input && input.focus(), 50);
}
async function importFromLink(url) {
  if (!url) return;
  toast('Resolving link…');
  const r = await api(`/api/resolve?url=${encodeURIComponent(url)}`);
  if (r.kind === 'spotify') {
    toast('Mencocokkan lagu Spotify ke katalog…');
    const sp = await api(`/api/spotify-import?type=${encodeURIComponent(r.type)}&id=${encodeURIComponent(r.id)}`);
    if (!sp.tracks || !sp.tracks.length) { toast('Tidak ada lagu yang cocok dari link Spotify tersebut'); return; }
    if (r.type === 'track') {
      openSongNowPlaying(songFromItem(sp.tracks[0]));
      return;
    }
    const name = sp.name || 'Spotify Import';
    const pl = Library.createPlaylist(name);
    if (sp.cover) {
      const pls = Library.playlists;
      const found = pls.find((p) => p.id === pl.id);
      if (found) { found.cover = sp.cover; store.set('pls', pls); }
    }
    sp.tracks.forEach((tr) => Library.addToPlaylist(pl.id, songFromItem(tr)));
    toast(`Berhasil import "${name}" (${sp.tracks.length}/${sp.total} lagu)`);
    go(`#/localpl/${pl.id}`);
    return;
  }
  if (r.kind === 'song') {
    let song = { videoId: r.videoId, title: 'Loading…', playlistId: r.playlistId };
    try {
      const n = await api(`/api/next?videoId=${encodeURIComponent(r.videoId)}`);
      const hit = (n.queue || []).find((q) => q.videoId === r.videoId) || (n.queue || [])[0];
      if (hit) song = songFromItem(hit);
    } catch (_e) {}
    openSongNowPlaying(song);
    return;
  }
  if (r.kind === 'room' && r.code) {
    go(`#/room/${r.code}`);
    return;
  }
  if (r.kind === 'sharepl' && r.encoded) {
    go(`#/sharepl/${r.encoded}`);
    return;
  }
  if (r.kind === 'artist') { go(`#/artist/${r.id}`); return; }
  const d = await api(`/api/browse?id=${encodeURIComponent(r.id)}`);
  if (!d.tracks.length) { toast('No tracks found (playlist may be private)'); return; }
  const name = (d.header && d.header.title) || 'Imported playlist';
  const pl = Library.createPlaylist(name);
  d.tracks.forEach((t) => Library.addToPlaylist(pl.id, songFromItem(t)));
  toast(`Imported "${name}" (${d.tracks.length} songs)`);
  if ((location.hash || '').startsWith('#/library')) route();
  else go('#/library');
}

/* ---- backup / restore whole local library (shared by JSON file & 6-digit Device Sync) ---- */
function buildBackupPayload() {
  return {
    app: 'bre-music',
    version: 3,
    exportedAt: new Date().toISOString(),
    favorites: Library.favorites,
    playlists: Library.playlists,
    history: Library.history,
    saved: Library.saved,
    stats: Library.stats,
    playlog: Library.playlog.slice(0, 1000),
    podpos: store.get('podpos', {}),
    poddone: Library.podDone,
    blacklist: Library.blacklist,
    lrc_off: store.get('lrc_off', {}),
    settings: {
      theme: currentTheme(),
      accent: currentAccent(),
      region: currentRegion(),
      vol: store.get('vol', 100),
      sb_on: store.get('sb_on', true),
      yt_hq: store.get('yt_hq', false),
      data_saver: !!store.get('data_saver', false),
      hq_wifi_only: !!store.get('hq_wifi_only', false),
      lang: currentLang(),
      lyrics_tl: Player.lyricsLang || '',
      lyrics_rm: !!Player.lyricsRoman,
      music_speed: Number(store.get('music_speed', 1)) || 1,
      podcast_speed: Number(store.get('podcast_speed', 1)) || 1,
      eq_preset: store.get('eq_preset', 'flat'),
      eq_bass: Number(store.get('eq_bass', 0)) || 0,
      eq_bands: store.get('eq_bands', [0, 0, 0, 0, 0]),
      eq_virt: Number(store.get('eq_virt', 0)) || 0,
      eq_loud: Number(store.get('eq_loud', 0)) || 0,
      crossfade: Number(store.get('crossfade', 0)) || 0,
      viz: store.get('viz', true) !== false,
    },
  };
}
function applyBackupPayload(d) {
  if (!d || (d.app !== 'bre-music' && d.app !== 'rich-music' && d.app !== 'smw')) throw new Error('Not a Bre Music backup');
  const hasLib = Array.isArray(d.favorites) || Array.isArray(d.playlists) || Array.isArray(d.saved) || Array.isArray(d.history);
  if (!hasLib) throw new Error('Backup file is empty or invalid');
  const sanitizeTrack = (x) => {
    if (!x || typeof x !== 'object' || typeof x.videoId !== 'string' || !x.videoId.trim()) return null;
    return Object.assign({}, x, {
      videoId: x.videoId.trim().slice(0, 64),
      title: String(x.title || '').slice(0, 200),
      artist: String(x.artist || '').slice(0, 200),
      thumbnail: safeCover(x.thumbnail),
    });
  };
  if (Array.isArray(d.favorites)) store.set('fav', d.favorites.slice(0, 2000).map(sanitizeTrack).filter(Boolean));
  if (Array.isArray(d.playlists)) {
    const cleanPls = d.playlists.slice(0, 200)
      .filter((p) => p && typeof p === 'object' && typeof p.id === 'string' && p.id.trim())
      .map((p) => Object.assign({}, p, {
        id: p.id.trim().slice(0, 64),
        name: String(p.name || 'Playlist').slice(0, 120),
        cover: safeCover(p.cover),
        tracks: Array.isArray(p.tracks) ? p.tracks.slice(0, 1000).map(sanitizeTrack).filter(Boolean) : [],
      }));
    store.set('pls', cleanPls);
  }
  if (Array.isArray(d.history)) store.set('hist', d.history.slice(0, 500).map(sanitizeTrack).filter(Boolean));
  if (Array.isArray(d.saved)) {
    const cleanSav = d.saved.slice(0, 500)
      .filter((x) => x && typeof x === 'object' && (typeof x.browseId === 'string' || typeof x.id === 'string'))
      .map((x) => Object.assign({}, x, { thumbnail: safeCover(x.thumbnail) }));
    store.set('sav', cleanSav);
  }
  if (d.stats && typeof d.stats === 'object' && !Array.isArray(d.stats)) store.set('stats', d.stats);
  if (Array.isArray(d.playlog)) store.set('playlog', d.playlog.slice(0, 2000));
  if (d.podpos && typeof d.podpos === 'object' && !Array.isArray(d.podpos)) store.set('podpos', d.podpos);
  if (d.poddone && typeof d.poddone === 'object' && !Array.isArray(d.poddone)) store.set('poddone', d.poddone);
  if (d.blacklist && typeof d.blacklist === 'object') {
    store.set('blacklist', {
      songs: Array.isArray(d.blacklist.songs) ? d.blacklist.songs.slice(0, 300) : [],
      artists: Array.isArray(d.blacklist.artists) ? d.blacklist.artists.slice(0, 150) : [],
    });
  }
  if (d.lrc_off && typeof d.lrc_off === 'object' && !Array.isArray(d.lrc_off)) store.set('lrc_off', d.lrc_off);
  if (d.settings && typeof d.settings === 'object') {
    if (d.settings.theme === 'light' || d.settings.theme === 'dark' || d.settings.theme === 'amoled') {
      setTheme(d.settings.theme === 'light' ? 'light' : 'dark');
    }
    if (typeof d.settings.accent === 'string') applyAccent(d.settings.accent);
    if (typeof d.settings.region === 'string') setRegion(d.settings.region);
    if (typeof d.settings.vol === 'number' && Number.isFinite(d.settings.vol)) {
      const clampedVol = Math.max(0, Math.min(100, Math.round(d.settings.vol)));
      store.set('vol', clampedVol);
      if (clampedVol > 0) { Player.muted = false; store.set('muted', false); }
      applyVolumeUI();
    }
    if (typeof d.settings.sb_on === 'boolean') {
      store.set('sb_on', d.settings.sb_on);
      Player.sbEnabled = d.settings.sb_on;
      $('#np-sb') && $('#np-sb').classList.toggle('on', Player.sbEnabled);
    }
    if (typeof d.settings.yt_hq === 'boolean') {
      store.set('yt_hq', d.settings.yt_hq);
      Player.hq = d.settings.yt_hq;
      updateQualityButton();
    }
    if (typeof d.settings.data_saver === 'boolean') {
      store.set('data_saver', d.settings.data_saver);
      Player.dataSaver = d.settings.data_saver;
    }
    if (typeof d.settings.hq_wifi_only === 'boolean') {
      store.set('hq_wifi_only', d.settings.hq_wifi_only);
      Player.hqWifiOnly = d.settings.hq_wifi_only;
    }
    if (typeof d.settings.lang === 'string' && d.settings.lang) {
      setAppLanguage(d.settings.lang, { silent: true });
    }
    if (typeof d.settings.lyrics_tl === 'string') {
      Player.lyricsLang = d.settings.lyrics_tl.slice(0, 16);
      store.set('lyrics_tl', Player.lyricsLang);
      updateLyricsTransButton();
    }
    if (typeof d.settings.lyrics_rm === 'boolean') {
      Player.lyricsRoman = d.settings.lyrics_rm;
      store.set('lyrics_rm', Player.lyricsRoman);
      if (typeof updateLyricsRomanButton === 'function') updateLyricsRomanButton();
    }
    if (typeof d.settings.music_speed === 'number' && Number.isFinite(d.settings.music_speed)) {
      store.set('music_speed', Math.max(0.5, Math.min(2, d.settings.music_speed)));
    }
    if (typeof d.settings.podcast_speed === 'number' && Number.isFinite(d.settings.podcast_speed)) {
      store.set('podcast_speed', Math.max(0.5, Math.min(2, d.settings.podcast_speed)));
    }
    if (typeof d.settings.eq_preset === 'string' && d.settings.eq_preset.length <= 32) store.set('eq_preset', d.settings.eq_preset);
    if (typeof d.settings.eq_bass === 'number' && Number.isFinite(d.settings.eq_bass)) store.set('eq_bass', Math.max(0, Math.min(100, Math.round(d.settings.eq_bass))));
    if (Array.isArray(d.settings.eq_bands) && d.settings.eq_bands.length === 5) {
      store.set('eq_bands', d.settings.eq_bands.map((v) => Math.max(-12, Math.min(12, Number(v) || 0))));
    }
    if (typeof d.settings.eq_virt === 'number' && Number.isFinite(d.settings.eq_virt)) store.set('eq_virt', Math.max(0, Math.min(100, Math.round(d.settings.eq_virt))));
    if (typeof d.settings.eq_loud === 'number' && Number.isFinite(d.settings.eq_loud)) store.set('eq_loud', Math.max(0, Math.min(100, Math.round(d.settings.eq_loud))));
    applyEqualizer();
    if (typeof d.settings.crossfade === 'number' && Number.isFinite(d.settings.crossfade)) {
      const allowedCf = [0, 3, 5, 8, 10];
      const cf = allowedCf.includes(d.settings.crossfade) ? d.settings.crossfade : Math.max(0, Math.min(10, Math.round(d.settings.crossfade)));
      store.set('crossfade', cf);
    }
    if (typeof d.settings.viz === 'boolean') { store.set('viz', d.settings.viz); syncVisualizerState(); }
  }
  renderSidebarLibrary();
  toast(t('library_restored'));
  closeModal();
  route();
}
function backupLibrary() {
  const data = buildBackupPayload();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `bre-music-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  toast(t('backup_downloaded'));
}
function restoreLibrary() {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'application/json,.json';
  inp.onchange = () => {
    const f = inp.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        applyBackupPayload(JSON.parse(reader.result));
      } catch (e) { toast('Restore failed: ' + e.message); }
    };
    reader.onerror = () => toast('Restore failed: could not read file');
    reader.readAsText(f);
  };
  inp.click();
}

/* ================= download (via converter service, direct save) ================= */
const activeDownloads = new Set();
// carries a user-facing reason so the catch can show it verbatim
class DownloadError extends Error {}
function downloadFilename(song) {
  const t = displayTitle(song && song.title) || 'track';
  const a = String((song && song.artist) || '').split(',')[0].trim();
  const raw = (a ? `${a} - ${t}` : t).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  return `${raw.slice(0, 80) || 'track'}.mp3`;
}
function clickDownload(href, name) {
  const aEl = document.createElement('a');
  aEl.href = href;
  aEl.download = name || '';
  aEl.target = '_blank';
  aEl.rel = 'noopener noreferrer';
  document.body.appendChild(aEl);
  aEl.click();
  aEl.remove();
}
async function downloadSong(song) {
  if (!song || !song.videoId) return;
  if (isOfflineSong(song)) { toast('Lagu ini sudah tersimpan offline di perangkat'); return; }
  if (activeDownloads.has(song.videoId)) { toast('Already downloading this song…'); return; }
  activeDownloads.add(song.videoId);
  toast(`Preparing "${song.title}" (320kbps MP3)…`);
  try {
    let st;
    try {
      const r = await fetch(`/api/download-start?videoId=${encodeURIComponent(song.videoId)}`);
      const body = await r.json().catch(() => ({}));
      if (!r.ok) {
        throw new DownloadError(body.error ? `Download unavailable: ${body.error}` : 'The converter is unavailable right now. Try again later.');
      }
      st = body;
    } catch (e) {
      if (e instanceof DownloadError) throw e;
      throw new DownloadError('The converter is unavailable right now. Try again later.');
    }
    if (!st || !st.progressUrl) throw new DownloadError('This song can’t be converted right now.');

    let url = null;
    let lastProg = -1;
    let failReason = '';
    for (let i = 0; i < 96; i++) {
      if (i) await new Promise((r) => setTimeout(r, 2500));
      let p;
      try {
        p = await api(`/api/download-progress?progressUrl=${encodeURIComponent(st.progressUrl)}`);
      } catch (_e) {
        continue;
      }
      if (p.done && p.url) { url = p.url; break; }
      if (p.failed) { failReason = String(p.text || '').trim(); break; }
      const raw = Number(p.progress) || 0;
      const pct = Math.min(99, Math.max(0, Math.round(raw / 10)));
      if (pct !== lastProg) {
        lastProg = pct;
        toast(pct <= 5 && p.text ? String(p.text) : `Converting "${song.title}"… ${pct}%`);
      }
    }
    if (!url) {
      throw new DownloadError(failReason
        ? `Download failed: ${failReason}`
        : 'Download timed out — the converter took too long. Try again.');
    }

    toast(`Downloading "${song.title}"…`);
    const name = downloadFilename(song);
    try {
      const r = await fetch(url, { mode: 'cors' });
      if (!r.ok) throw new Error('fetch');
      const blob = await r.blob();
      const obj = URL.createObjectURL(blob);
      clickDownload(obj, name);
      setTimeout(() => URL.revokeObjectURL(obj), 8000);
    } catch (_e) {
      clickDownload(url, name);
    }
    toast(t('download_started'));
  } catch (e) {
    toast(e instanceof DownloadError ? e.message : t('download_failed'));
  } finally {
    activeDownloads.delete(song.videoId);
  }
}
