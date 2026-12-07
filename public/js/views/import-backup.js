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
    } catch {}
    openSongNowPlaying(song);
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

/* ---- backup / restore whole local library as a JSON file ---- */
function backupLibrary() {
  const data = {
    app: 'bre-music',
    version: 2,
    exportedAt: new Date().toISOString(),
    favorites: Library.favorites,
    playlists: Library.playlists,
    history: Library.history,
    saved: Library.saved,
    stats: Library.stats,
    settings: {
      theme: store.get('theme', 'dark'),
      vol: store.get('vol', 100),
      sb_on: store.get('sb_on', true),
      yt_hq: store.get('yt_hq', false),
      lang: currentLang(),
      lyrics_tl: Player.lyricsLang || '',
      eq_preset: store.get('eq_preset', 'flat'),
      eq_bass: Number(store.get('eq_bass', 0)) || 0,
      crossfade: Number(store.get('crossfade', 0)) || 0,
      viz: store.get('viz', true) !== false,
    },
  };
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
  toast('Backup downloaded');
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
        const d = JSON.parse(reader.result);
        if (!d || (d.app !== 'bre-music' && d.app !== 'rich-music' && d.app !== 'smw')) throw new Error('Not a Bre Music backup');
        const hasLib = Array.isArray(d.favorites) || Array.isArray(d.playlists) || Array.isArray(d.saved) || Array.isArray(d.history);
        if (!hasLib) throw new Error('Backup file is empty or invalid');
        if (Array.isArray(d.favorites)) store.set('fav', d.favorites);
        if (Array.isArray(d.playlists)) store.set('pls', d.playlists);
        if (Array.isArray(d.history)) store.set('hist', d.history);
        if (Array.isArray(d.saved)) store.set('sav', d.saved);
        if (d.stats && typeof d.stats === 'object' && !Array.isArray(d.stats)) store.set('stats', d.stats);
        if (d.settings && typeof d.settings === 'object') {
          if (d.settings.theme === 'light' || d.settings.theme === 'dark') {
            store.set('theme', d.settings.theme);
            document.documentElement.setAttribute('data-theme', d.settings.theme);
            updateThemeIcon();
          }
          if (typeof d.settings.vol === 'number') {
            store.set('vol', d.settings.vol);
            if (d.settings.vol > 0) { Player.muted = false; store.set('muted', false); }
            applyVolumeUI();
          }
          if (typeof d.settings.sb_on === 'boolean') {
            store.set('sb_on', d.settings.sb_on);
            Player.sbEnabled = d.settings.sb_on;
            $('#np-sb').classList.toggle('on', Player.sbEnabled);
          }
          if (typeof d.settings.yt_hq === 'boolean') {
            store.set('yt_hq', d.settings.yt_hq);
            Player.hq = d.settings.yt_hq;
            updateQualityButton();
          }
          if (typeof d.settings.lang === 'string' && d.settings.lang) {
            setAppLanguage(d.settings.lang, { silent: true });
          }
          if (typeof d.settings.lyrics_tl === 'string') {
            Player.lyricsLang = d.settings.lyrics_tl;
            store.set('lyrics_tl', Player.lyricsLang);
            updateLyricsTransButton();
          }
          if (typeof d.settings.eq_preset === 'string') { store.set('eq_preset', d.settings.eq_preset); }
          if (typeof d.settings.eq_bass === 'number') { store.set('eq_bass', d.settings.eq_bass); }
          applyEqualizer();
          if (typeof d.settings.crossfade === 'number') { store.set('crossfade', d.settings.crossfade); }
          if (typeof d.settings.viz === 'boolean') { store.set('viz', d.settings.viz); syncVisualizerState(); }
        }
        renderSidebarLibrary();
        toast('Library restored');
        closeModal();
        route();
      } catch (e) { toast('Restore failed: ' + e.message); }
    };
    reader.onerror = () => toast('Restore failed: could not read file');
    reader.readAsText(f);
  };
  inp.click();
}
