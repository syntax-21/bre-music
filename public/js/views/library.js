/* Bre Music — Library, Stats, Offline MP3 picker, Local & Shared Playlist views */

/* ---- Stats (local scrobble + period filter 7d / 30d / all) ---- */
let _statsPeriod = 'all';
function computePeriodStats(period) {
  if (period === 'all') {
    const st = Library.stats;
    const rows = Object.entries(st).map(([videoId, v]) => ({ videoId, ...v }));
    const log = Library.playlog;
    const hours = new Array(24).fill(0);
    log.forEach((e) => { const h = new Date(Number(e.ts) || 0).getHours(); if (h >= 0 && h < 24) hours[h]++; });
    const peakIdx = hours.reduce((bi, n, i) => (n > hours[bi] ? i : bi), 0);
    const peakHour = hours[peakIdx] > 0 ? `${String(peakIdx).padStart(2, '0')}:00` : '—';
    return { rows, peakHour, periodLabel: t('period_all') };
  }
  const days = period === '7d' ? 7 : 30;
  const cutoff = Date.now() - days * 86400 * 1000;
  const filtered = Library.playlog.filter((e) => Number(e.ts) >= cutoff);
  const byVid = {};
  const hours = new Array(24).fill(0);
  filtered.forEach((e) => {
    const h = new Date(Number(e.ts) || 0).getHours();
    if (h >= 0 && h < 24) hours[h]++;
    if (!byVid[e.v]) byVid[e.v] = { videoId: e.v, title: e.t || '', artist: e.a || '', thumbnail: e.th || '', plays: 0, secs: 0 };
    byVid[e.v].plays++;
    byVid[e.v].secs += Number(e.s) || 0;
  });
  const peakIdx = hours.reduce((bi, n, i) => (n > hours[bi] ? i : bi), 0);
  const peakHour = hours[peakIdx] > 0 ? `${String(peakIdx).padStart(2, '0')}:00` : '—';
  return { rows: Object.values(byVid), peakHour, periodLabel: period === '7d' ? t('period_7d') : t('period_30d') };
}
function viewStats(view) {
  const { rows, peakHour, periodLabel } = computePeriodStats(_statsPeriod);
  const totalPlays = rows.reduce((a, r) => a + r.plays, 0);
  const totalMin = Math.round(rows.reduce((a, r) => a + r.secs, 0) / 60);
  // top artists
  const byArtist = {};
  rows.forEach((r) => {
    const a = (r.artist || 'Unknown').split(',')[0].trim() || 'Unknown';
    byArtist[a] = (byArtist[a] || 0) + r.plays;
  });
  const topArtists = Object.entries(byArtist).sort((x, y) => y[1] - x[1]).slice(0, 10);
  const topSongs = [...rows].sort((x, y) => y.plays - x.plays).slice(0, 20);
  const maxA = topArtists[0] ? topArtists[0][1] : 1;
  view.innerHTML = `<div class="hello-row"><div>
      <div class="greeting">${esc(t('this_device_only'))}</div>
      <h1 class="page-title">${esc(t('listening_stats'))}</h1>
    </div>${rows.length ? `<button type="button" id="btn-wrapped" class="pill-btn primary">${icon('i-image')}<span>${esc(_statsPeriod === 'all' ? 'Bre Wrapped' : `${t('recap_card')} (${periodLabel})`)}</span></button>` : ''}</div>
    <div class="stats-periods">
      ${[['7d', t('period_7d')], ['30d', t('period_30d')], ['all', t('period_all')]].map(([id, lbl]) =>
        `<button type="button" class="chip${_statsPeriod === id ? ' active' : ''}" data-sp="${id}">${esc(lbl)}</button>`).join('')}
    </div>
    <div class="stats-cards">
      <div class="stat-card"><div class="stat-num">${totalPlays}</div><div class="stat-lbl">${esc(t('total_plays'))}</div></div>
      <div class="stat-card"><div class="stat-num">${totalMin}</div><div class="stat-lbl">${esc(t('minutes_listened'))}</div></div>
      <div class="stat-card"><div class="stat-num">${rows.length}</div><div class="stat-lbl">${esc(t('unique_songs'))}</div></div>
      <div class="stat-card"><div class="stat-num">${esc(peakHour)}</div><div class="stat-lbl">${esc(t('peak_hour'))}</div></div>
    </div>
    ${topArtists.length ? `<div class="shelf"><div class="shelf-title">${esc(t('top_artists'))}</div>
      ${topArtists.map(([a, n], i) => `<div class="stat-bar-row"><span class="sb-rank">${i + 1}</span><span class="sb-name">${esc(a)}</span><div class="sb-bar"><div style="width:${(n / maxA) * 100}%"></div></div><span class="sb-n">${n}</span></div>`).join('')}</div>` : ''}
    ${topSongs.length ? `<div class="shelf"><div class="shelf-title">${esc(t('most_played'))}</div>${trackHeadHTML()}<div class="track-list">
      ${topSongs.map((r, i) => trackRowHTML({ videoId: r.videoId, title: r.title, subtitle: `${r.artist} · ${r.plays} ${t('plays_unit')} · ${Math.round(r.secs / 60)} ${t('min_unit')}`, thumbnail: r.thumbnail, tn: i + 1 })).join('')}</div></div>` : ''}
    ${!rows.length ? emptyHTML(esc(t('no_stats_title')), esc(t('no_stats_sub')), { label: esc(t('browse_home')), go: '#/home', ic: 'i-chart' }) : ''}`;
  $$('[data-sp]', view).forEach((b) => b.addEventListener('click', () => { _statsPeriod = b.dataset.sp; viewStats(view); }));
  bindItems(view);
  const wBtn = $('#btn-wrapped', view);
  if (wBtn) wBtn.addEventListener('click', () => openWrappedModal({ totalPlays, totalMin, uniqueCount: rows.length, topArtists, topSongs, peakHour, periodLabel }));
}

/* ---- Library ---- */
async function viewLibrary(view, tab, isStale = () => false) {
  const tabs = [
    ['playlists', t('tab_playlists')],
    ['favorites', t('tab_favorites')],
    ['saved', t('tab_saved')],
    ['history', t('tab_history')],
    ['offline', t('tab_offline')],
    ['stats', t('tab_stats')],
  ];
  if (tab === 'stats') { go('#/stats'); return; }
  let body = '';
  let offlineTracks = [];
  if (tab === 'offline') {
    try { offlineTracks = await OfflineDB.list(); } catch (_e) { offlineTracks = []; }
    if (isStale()) return;
    const rows = offlineTracks.map((tr, i) => `
      <div class="track" data-offidx="${i}">
        <div class="t-num">${i + 1}</div>
        ${tr.cover ? `<img src="${esc(tr.cover)}" alt="" />` : `<div class="art-ph art-ph-track">${icon('i-note')}</div>`}
        <div class="tmeta">
          <div class="tt">${esc(tr.title)}<span class="offline-badge">OFFLINE</span></div>
          <div class="ts">${esc(tr.artist || t('local_audio'))}${tr.album ? ` · ${esc(tr.album)}` : ''}</div>
        </div>
        <div class="tdur">${tr.duration ? fmtTime(tr.duration) : ''}</div>
        <button type="button" class="tbtn btn-off-del" data-offid="${esc(tr.id)}" title="${esc(t('delete'))}" style="display:inline-flex;opacity:1">${icon('i-trash')}</button>
      </div>`).join('');
    const hasAndroidScan = !!(window.BreAndroid && typeof window.BreAndroid.scanLocalAudio === 'function');
    body = `<div class="lib-actions">
        <button class="pill-btn primary" id="btn-add-offline">${icon('i-plus')}<span>${esc(t('import_offline_btn'))}</span></button>
        ${hasAndroidScan ? `<button class="pill-btn" id="btn-scan-offline">${icon('i-search')}<span>${esc(t('scan_local_audio'))}</span></button>` : ''}
        ${offlineTracks.length ? `<button class="pill-btn" id="off-play">${icon('i-play')}<span>${esc(t('play_all'))}</span></button><button class="pill-btn" id="off-shuffle">${icon('i-shuffle')}<span>${esc(t('shuffle'))}</span></button>` : ''}
      </div>${offlineTracks.length ? `<div class="pl-toolbar"><input id="off-filter-inp" class="pl-search-inp" type="search" placeholder="${esc(t('search_in_list'))}" /></div>` : ''}` + (rows
        ? `<div class="track-list" id="off-track-list">${rows}</div>`
        : emptyHTML(esc(t('no_offline_title')), esc(t('no_offline_sub')), { ic: 'i-note' }));
  } else if (tab === 'favorites') {
    const f = Library.favorites;
    if (f.length) {
      const head = detailHeadHTML({
        kicker: t('playlist'),
        title: t('liked_songs'),
        subtitle: tSongs(f.length),
        gradient: 'liked',
        actions:
          `<button class="pill-btn primary play-main" id="fav-play" title="${esc(t('play_all'))}">${icon('i-play')}<span>${esc(t('play_all'))}</span></button>` +
          `<button class="pill-btn" id="fav-shuffle">${icon('i-shuffle')}<span>${esc(t('shuffle'))}</span></button>`,
      });
      const toolbar = `<div class="pl-toolbar">
        <input id="fav-filter-inp" class="pl-search-inp" type="search" placeholder="${esc(t('search_in_list'))}" />
        <select id="fav-sort-sel" class="pl-sort-sel">
          <option value="default">${esc(t('sort_default'))}</option>
          <option value="title">${esc(t('sort_title'))}</option>
          <option value="artist">${esc(t('sort_artist'))}</option>
        </select>
      </div>`;
      body = head + toolbar + trackHeadHTML() + `<div class="track-list" id="fav-track-list">${f.map((s, i) => trackRowHTML(Object.assign({}, s, { subtitle: s.artist, tn: i + 1 }))).join('')}</div>`;
    } else {
      body = emptyHTML(esc(t('no_liked_title')), esc(t('no_liked_sub')), { label: esc(t('find_songs')), go: '#/search', ic: 'i-heart-o' });
    }
  } else if (tab === 'history') {
    const h = Library.history;
    body = h.length
      ? `${trackHeadHTML()}<div class="track-list">${h.map((s, i) => trackRowHTML(Object.assign({}, s, { subtitle: s.artist, tn: i + 1 }))).join('')}</div>`
      : emptyHTML(esc(t('no_history_title')), esc(t('no_history_sub')), { label: esc(t('browse_home')), go: '#/home', ic: 'i-clock' });
  } else if (tab === 'saved') {
    const sv = Library.saved;
    body = sv.length
      ? `<div class="lib-grid">${sv.map(cardHTML).join('')}</div>`
      : emptyHTML(esc(t('no_saved_title')), esc(t('no_saved_sub')), { label: esc(t('browse_moods')), go: '#/moods', ic: 'i-save' });
  } else {
    const pls = Library.playlists;
    const hasApkUpdate = !!(window.BreAndroid && typeof window.BreAndroid.checkForUpdate === 'function');
    body = `<div class="lib-actions">
        <button class="pill-btn primary" id="btn-newpl">${icon('i-plus')}<span>${esc(t('new_playlist'))}</span></button>
        <button class="pill-btn" id="btn-import">${icon('i-download')}<span>${esc(t('import_link_btn'))}</span></button>
        <button class="pill-btn" id="btn-sync">${icon('i-qr')}<span>Sync</span></button>
        <button class="pill-btn" id="btn-room">${icon('i-users')}<span>Room</span></button>
        <button class="pill-btn" id="btn-backup">${icon('i-download')}<span>${esc(t('backup'))}</span></button>
        <button class="pill-btn" id="btn-restore">${icon('i-upload')}<span>${esc(t('restore'))}</span></button>
        <button class="pill-btn" id="btn-settings">${icon('i-settings')}<span>${esc(t('settings'))}</span></button>
        ${hasApkUpdate ? `<button class="pill-btn" id="btn-check-update">${icon('i-repeat')}<span>${esc(t('update_app'))}</span></button>` : ''}
      </div>`;
    const cards = (Library.favorites.length ? likedCardHTML() : '') + pls.map((p) => `<div class="card" data-pl="${p.id}"><div class="art">${coverHTML(p.cover || (p.tracks[0] && p.tracks[0].thumbnail))}<div class="play-ov">${icon('i-play')}</div></div><div class="t">${esc(p.name)}</div><div class="s">${esc(tSongs(p.tracks.length))}</div></div>`).join('');
    body += cards
      ? `<div class="lib-grid">${cards}</div>`
      : emptyHTML(esc(t('no_playlists_title')), esc(t('no_playlists_sub')), { ic: 'i-note' });
  }
  view.innerHTML = `<div class="page-title">${esc(t('your_library'))}</div>
    <div class="chip-row">${tabs.map(([id, l]) => `<button class="chip ${tab === id ? 'active' : ''}" onclick="location.hash='#/library/${id}'">${esc(l)}</button>`).join('')}</div>${body}`;
  bindItems(view, tab === 'favorites' && Library.favorites.length ? { queue: [...Library.favorites], name: 'Liked Songs' } : undefined);
  const addOff = $('#btn-add-offline', view);
  if (addOff) addOff.addEventListener('click', pickOfflineAudioFiles);
  const scanOff = $('#btn-scan-offline', view);
  if (scanOff) scanOff.addEventListener('click', () => {
    try { window.BreAndroid.scanLocalAudio(); } catch (_e) { toast('Scan audio hanya tersedia di Android APK'); }
  });
  const offFilter = $('#off-filter-inp', view);
  if (offFilter) offFilter.addEventListener('input', () => {
    const q = offFilter.value.trim().toLowerCase();
    $$('#off-track-list .track', view).forEach((row) => {
      const txt = row.textContent.toLowerCase();
      row.style.display = !q || txt.includes(q) ? '' : 'none';
    });
  });
  const favFilter = $('#fav-filter-inp', view);
  const favSort = $('#fav-sort-sel', view);
  if (favFilter || favSort) {
    const applyFavFilterSort = () => {
      const q = (favFilter ? favFilter.value : '').trim().toLowerCase();
      const sMode = favSort ? favSort.value : 'default';
      let list = [...Library.favorites];
      if (q) list = list.filter((s) => `${s.title} ${s.artist || ''}`.toLowerCase().includes(q));
      if (sMode === 'title') list.sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
      else if (sMode === 'artist') list.sort((a, b) => String(a.artist || '').localeCompare(String(b.artist || '')));
      const box = $('#fav-track-list', view);
      if (!box) return;
      box.innerHTML = list.map((s, i) => trackRowHTML(Object.assign({}, s, { subtitle: s.artist, tn: i + 1 }))).join('');
      bindItems(box, { queue: list, name: 'Liked Songs' });
    };
    if (favFilter) favFilter.addEventListener('input', applyFavFilterSort);
    if (favSort) favSort.addEventListener('change', applyFavFilterSort);
  }
  if (offlineTracks.length) {
    const toQueue = (list) => list.map((tr) => ({
      videoId: tr.id,
      _offlineId: tr.id,
      title: tr.title,
      artist: tr.artist || t('local_audio'),
      thumbnail: tr.cover || '',
      duration: tr.duration ? fmtTime(tr.duration) : '',
    }));
    $$('[data-offidx]', view).forEach((el) => el.addEventListener('click', () => {
      const idx = Number(el.dataset.offidx);
      const q = toQueue(offlineTracks);
      playSong(q[idx], q, idx, 'Offline');
    }));
    const op = $('#off-play', view);
    if (op) op.addEventListener('click', () => { const q = toQueue(offlineTracks); playSong(q[0], q, 0, 'Offline'); });
    const osh = $('#off-shuffle', view);
    if (osh) osh.addEventListener('click', () => { const q = toQueue(offlineTracks).sort(() => Math.random() - 0.5); playSong(q[0], q, 0, 'Offline'); });
    $$('.btn-off-del', view).forEach((b) => b.addEventListener('click', async (e) => {
      e.stopPropagation();
      await OfflineDB.remove(b.dataset.offid);
      toast('Lagu offline dihapus');
      viewLibrary(view, 'offline');
    }));
  }
  const np = $('#btn-newpl');
  if (np) np.addEventListener('click', openCreatePlaylist);
  const im = $('#btn-import');
  if (im) im.addEventListener('click', openImportForm);
  const sy = $('#btn-sync');
  if (sy) sy.addEventListener('click', () => openDeviceSyncModal('send'));
  const rm = $('#btn-room');
  if (rm) rm.addEventListener('click', openRoomModal);
  const stBtn = $('#btn-settings');
  if (stBtn) stBtn.addEventListener('click', () => go('#/settings'));
  const bk = $('#btn-backup');
  if (bk) bk.addEventListener('click', openBackupForm);
  const rs = $('#btn-restore');
  if (rs) rs.addEventListener('click', openRestoreForm);
  const cu = $('#btn-check-update');
  if (cu) cu.addEventListener('click', () => {
    try { window.BreAndroid && window.BreAndroid.checkForUpdate(); } catch (_e) {}
  });
  const fp = $('#fav-play');
  if (fp) fp.addEventListener('click', () => { const q = [...Library.favorites]; playSong(q[0], q, 0, 'Liked Songs'); });
  const fsh = $('#fav-shuffle');
  if (fsh) fsh.addEventListener('click', () => { const q = [...Library.favorites].sort(() => Math.random() - 0.5); playSong(q[0], q, 0, 'Liked Songs'); });
  $$('[data-pl]', view).forEach((el) => el.addEventListener('click', () => go(`#/localpl/${el.dataset.pl}`)));
  $$('[data-nav]', view).forEach((el) => el.addEventListener('click', () => go(el.dataset.nav)));
}

function pickOfflineAudioFiles() {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'audio/*,.mp3,.m4a,.wav,.ogg,.flac';
  inp.multiple = true;
  inp.onchange = async () => {
    const files = [...(inp.files || [])];
    if (!files.length) return;
    let added = 0;
    for (const f of files) {
      try {
        const base = f.name.replace(/\.[^.]+$/, '').trim() || 'Audio';
        const parts = base.split(/\s*[-–—]\s*/);
        let artist = parts.length > 1 ? parts[0].trim() : 'Audio lokal';
        let title = parts.length > 1 ? parts.slice(1).join(' - ').trim() : base;
        let album = '';
        let cover = '';
        try {
          const headBuf = await f.slice(0, Math.min(f.size, 512 * 1024)).arrayBuffer();
          const tag = await parseID3Metadata(headBuf);
          if (tag.title) title = tag.title;
          if (tag.artist) artist = tag.artist;
          if (tag.album) album = tag.album;
          if (tag.cover) cover = tag.cover;
        } catch (_e) {}
        const duration = await new Promise((res) => {
          const tmp = document.createElement('audio');
          const u = URL.createObjectURL(f);
          tmp.preload = 'metadata';
          tmp.onloadedmetadata = () => { const d = tmp.duration; URL.revokeObjectURL(u); res(Number.isFinite(d) ? d : 0); };
          tmp.onerror = () => { URL.revokeObjectURL(u); res(0); };
          tmp.src = u;
        });
        await OfflineDB.put({
          id: 'off_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
          title,
          artist,
          album,
          cover,
          duration,
          size: f.size,
          type: f.type || 'audio/mpeg',
          blob: f,
          addedAt: Date.now(),
        });
        added++;
      } catch (_e) {}
    }
    if (added) {
      toast(`${added} lagu offline ditambahkan`);
      viewLibrary($('#view'), 'offline');
    } else {
      toast('Gagal mengimpor file audio');
    }
  };
  inp.click();
}

function viewLocalPlaylist(view, pid) {
  const pl = Library.playlists.find((p) => p.id === pid);
  if (!pl) {
    view.innerHTML = emptyHTML(esc(t('playlist_not_found')), esc(t('playlist_not_found_sub')), { label: esc(t('your_library')), go: '#/library', ic: 'i-library' });
    bindEmptyCtas(view);
    return;
  }
  const rows = pl.tracks.map((s, i) => {
    const up = i === 0 ? ' disabled' : '';
    const dn = i === pl.tracks.length - 1 ? ' disabled' : '';
    return trackRowHTML(Object.assign({}, s, { subtitle: s.artist, plId: pid, plIndex: i, tn: i + 1 }), false,
      `<button class="tbtn btn-qup" data-i="${i}" title="${esc(t('move_up'))}"${up}>${icon('i-chev-up')}</button>` +
      `<button class="tbtn btn-qdn" data-i="${i}" title="${esc(t('move_down'))}"${dn}>${icon('i-chev-down')}</button>` +
      `<button class="tbtn btn-rm" data-vid="${esc(s.videoId)}" title="${esc(t('remove'))}">${icon('i-x')}</button>`);
  }).join('');
  const hasDupes = (() => {
    const seen = new Set();
    for (const tr of pl.tracks) { if (seen.has(tr.videoId)) return true; seen.add(tr.videoId); }
    return false;
  })();
  const head = detailHeadHTML({
    kicker: t('playlist'),
    title: pl.name,
    subtitle: `${tSongs(pl.tracks.length)} · ${t('local_playlist')}`,
    cover: pl.cover || (pl.tracks[0] && pl.tracks[0].thumbnail),
    gradient: 'playlist',
    actions:
      `<button class="pill-btn primary play-main" id="pl-play" title="${esc(t('play'))}">${icon('i-play')}<span>${esc(t('play'))}</span></button>` +
      `<button class="pill-btn" id="pl-shuffle">${icon('i-shuffle')}<span>${esc(t('shuffle'))}</span></button>` +
      `<button class="pill-btn" id="pl-cover">${icon('i-image')}<span>${esc(t('cover'))}</span></button>` +
      `<button class="pill-btn" id="pl-share">${icon('i-share')}<span>${esc(t('share'))}</span></button>` +
      `<button class="pill-btn" id="pl-rename">${icon('i-note')}<span>${esc(t('rename'))}</span></button>` +
      (hasDupes ? `<button class="pill-btn" id="pl-dedupe">${icon('i-check')}<span>${esc(t('remove_duplicates'))}</span></button>` : '') +
      `<button class="pill-btn" id="pl-del">${icon('i-trash')}<span>${esc(t('delete'))}</span></button>`,
  });
  const toolbar = pl.tracks.length ? `<div class="pl-toolbar">
    <input id="pl-search-inp" class="pl-search-inp" type="search" placeholder="${esc(t('search_in_list'))}" />
    <select id="pl-sort-sel" class="pl-sort-sel">
      <option value="default">${esc(t('sort_default'))}</option>
      <option value="title">${esc(t('sort_title'))}</option>
      <option value="artist">${esc(t('sort_artist'))}</option>
    </select>
  </div>` : '';
  view.innerHTML = head + toolbar +
    (rows ? trackHeadHTML() + `<div class="track-list" id="pl-track-list">${rows}</div>` : emptyHTML(esc(t('playlist_empty_title')), esc(t('playlist_empty_sub')), { label: esc(t('find_songs')), go: '#/search', ic: 'i-note' }));
  bindItems(view, { queue: [...pl.tracks], name: pl.name });
  $$('.btn-rm', view).forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    Library.removeFromPlaylist(pid, b.dataset.vid);
    route();
  }));
  $$('.btn-qup', view).forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    if (Library.moveInPlaylist(pid, Number(b.dataset.i), -1)) route();
  }));
  $$('.btn-qdn', view).forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    if (Library.moveInPlaylist(pid, Number(b.dataset.i), 1)) route();
  }));
  if (window.matchMedia('(min-width: 861px)').matches) {
    $$('.track', view).forEach((row) => {
      row.draggable = true;
      row.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', row.dataset.pi);
        e.dataTransfer.effectAllowed = 'move';
        row.classList.add('dragging');
      });
      row.addEventListener('dragend', () => row.classList.remove('dragging'));
      row.addEventListener('dragover', (e) => { e.preventDefault(); row.classList.add('drag-over'); });
      row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
      row.addEventListener('drop', (e) => {
        e.preventDefault();
        row.classList.remove('drag-over');
        const from = Number(e.dataTransfer.getData('text/plain'));
        const to = Number(row.dataset.pi);
        if (!Number.isFinite(from) || !Number.isFinite(to) || from === to) return;
        const pls = Library.playlists;
        const cur = pls.find((p) => p.id === pid);
        if (!cur) return;
        const [item] = cur.tracks.splice(from, 1);
        cur.tracks.splice(to, 0, item);
        store.set('pls', pls);
        route();
      });
    });
  }
  $('#pl-play').addEventListener('click', () => pl.tracks.length && playSong(pl.tracks[0], [...pl.tracks], 0, pl.name));
  $('#pl-shuffle').addEventListener('click', () => {
    if (!pl.tracks.length) return;
    const q = [...pl.tracks].sort(() => Math.random() - 0.5);
    playSong(q[0], q, 0, pl.name);
  });
  const plCov = $('#pl-cover');
  if (plCov) plCov.addEventListener('click', () => pickPlaylistCover(pid));
  const plShr = $('#pl-share');
  if (plShr) plShr.addEventListener('click', () => shareLocalPlaylist(pl));
  const plDed = $('#pl-dedupe');
  if (plDed) plDed.addEventListener('click', () => {
    const n = Library.dedupePlaylist(pid);
    toast(`${t('duplicates_removed')} (${n})`);
    route();
  });
  const plSearch = $('#pl-search-inp', view);
  const plSort = $('#pl-sort-sel', view);
  if (plSearch || plSort) {
    const applyPlView = () => {
      const q = (plSearch ? plSearch.value : '').trim().toLowerCase();
      const sm = plSort ? plSort.value : 'default';
      const box = $('#pl-track-list', view);
      if (!box) return;
      if (!q && sm === 'default') {
        box.innerHTML = pl.tracks.map((s, i) => {
          const up = i === 0 ? ' disabled' : '';
          const dn = i === pl.tracks.length - 1 ? ' disabled' : '';
          return trackRowHTML(Object.assign({}, s, { subtitle: s.artist, plId: pid, plIndex: i, tn: i + 1 }), false,
            `<button class="tbtn btn-qup" data-i="${i}" title="${esc(t('move_up'))}"${up}>${icon('i-chev-up')}</button>` +
            `<button class="tbtn btn-qdn" data-i="${i}" title="${esc(t('move_down'))}"${dn}>${icon('i-chev-down')}</button>` +
            `<button class="tbtn btn-rm" data-vid="${esc(s.videoId)}" title="${esc(t('remove'))}">${icon('i-x')}</button>`);
        }).join('');
        bindItems(box, { queue: [...pl.tracks], name: pl.name });
        $$('.btn-rm', box).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); Library.removeFromPlaylist(pid, b.dataset.vid); route(); }));
        $$('.btn-qup', box).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); if (Library.moveInPlaylist(pid, Number(b.dataset.i), -1)) route(); }));
        $$('.btn-qdn', box).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); if (Library.moveInPlaylist(pid, Number(b.dataset.i), 1)) route(); }));
        return;
      }
      let list = [...pl.tracks];
      if (q) list = list.filter((s) => `${s.title} ${s.artist || ''}`.toLowerCase().includes(q));
      if (sm === 'title') list.sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
      else if (sm === 'artist') list.sort((a, b) => String(a.artist || '').localeCompare(String(b.artist || '')));
      box.innerHTML = list.map((s, i) => trackRowHTML(Object.assign({}, s, { subtitle: s.artist, tn: i + 1 }))).join('');
      bindItems(box, { queue: list, name: pl.name });
    };
    if (plSearch) plSearch.addEventListener('input', applyPlView);
    if (plSort) plSort.addEventListener('change', applyPlView);
  }
  $('#pl-rename').addEventListener('click', () => openRenamePlaylist(pid));
  $('#pl-del').addEventListener('click', () => openDeletePlaylist(pid));
}

/* ================= Custom Cover, Share Playlist, Equalizer, Gestures & PWA Install ================= */
function pickPlaylistCover(pid) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'image/*';
  inp.onchange = () => {
    const file = inp.files && inp.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 240;
        const cv = document.createElement('canvas');
        cv.width = size; cv.height = size;
        const ctx = cv.getContext('2d');
        const min = Math.min(img.width, img.height);
        const sx = (img.width - min) / 2;
        const sy = (img.height - min) / 2;
        ctx.drawImage(img, sx, sy, min, min, 0, 0, size, size);
        const dataUrl = cv.toDataURL('image/jpeg', 0.82);
        const pls = Library.playlists;
        const pl = pls.find((p) => p.id === pid);
        if (!pl) return;
        pl.cover = dataUrl;
        store.set('pls', pls);
        renderSidebarLibrary();
        toast('Cover playlist diperbarui');
        route();
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };
  inp.click();
}

function b64UrlEncode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64UrlDecode(b64) {
  const pad = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const bin = atob(pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

async function shareLocalPlaylist(pl) {
  if (!pl || !pl.tracks.length) { toast('Playlist masih kosong'); return; }
  const payload = {
    n: pl.name,
    t: pl.tracks.slice(0, 60).map((s) => [s.videoId, s.title || '', s.artist || '']),
  };
  const encoded = b64UrlEncode(JSON.stringify(payload));
  const url = `${location.origin}${location.pathname}#/sharepl/${encoded}`;
  if (navigator.share) {
    try { await navigator.share({ title: pl.name, text: `Playlist Bre Music: ${pl.name} (${pl.tracks.length} lagu)`, url }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(url);
    else {
      const ta = document.createElement('textarea');
      ta.value = url; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    toast('Tautan playlist disalin');
  } catch (_e) { toast(url); }
}

function viewSharedPlaylist(view, encoded) {
  let data = null;
  try { data = JSON.parse(b64UrlDecode(encoded)); } catch (_e) {}
  const rawList = (data && Array.isArray(data.t)) ? data.t.slice(0, 100) : [];
  const tracks = rawList
    .filter((row) => Array.isArray(row) && typeof row[0] === 'string' && /^[\w-]{6,20}$/.test(row[0].trim()))
    .map(([videoId, title, artist]) => {
      const vid = videoId.trim();
      return {
        videoId: vid,
        title: String(title || t('tab_song')).slice(0, 160),
        artist: String(artist || '').slice(0, 160),
        thumbnail: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
      };
    });
  if (!tracks.length) {
    view.innerHTML = emptyHTML(esc(t('invalid_playlist_link')), esc(t('invalid_playlist_sub')), { label: esc(t('nav_home')), go: '#/home', ic: 'i-home' });
    bindEmptyCtas(view);
    return;
  }
  const name = String(data.n || t('shared_playlist')).slice(0, 120);
  const head = detailHeadHTML({
    kicker: t('shared_playlist'),
    title: name,
    subtitle: `${tSongs(tracks.length)} · ${t('shared_via')}`,
    cover: tracks[0].thumbnail,
    gradient: 'playlist',
    actions:
      `<button class="pill-btn primary play-main" id="shpl-play" title="${esc(t('play'))}">${icon('i-play')}<span>${esc(t('play'))}</span></button>` +
      `<button class="pill-btn" id="shpl-save">${icon('i-plus')}<span>${esc(t('save_to_playlist'))}</span></button>`,
  });
  view.innerHTML = head + trackHeadHTML() + `<div class="track-list">${tracks.map((s, i) => trackRowHTML(Object.assign({}, s, { subtitle: s.artist, tn: i + 1 }))).join('')}</div>`;
  bindItems(view, { queue: [...tracks], name });
  $('#shpl-play').addEventListener('click', () => playSong(tracks[0], [...tracks], 0, name));
  $('#shpl-save').addEventListener('click', () => {
    const pl = Library.createPlaylist(name);
    tracks.forEach((tr) => Library.addToPlaylist(pl.id, tr));
    toast(`Playlist "${name}" disimpan`);
    go(`#/localpl/${pl.id}`);
  });
}
