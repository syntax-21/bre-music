/* Bre Music — Context menus, playlist/sleep/EQ/A-B loop modals & shareable Lyrics Card / Bre Wrapped PNG */

/* ================= song overflow menu ================= */
function openSongMenu(song, opts = {}) {
  if (!song || !song.videoId) return;
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  if (actions) actions.classList.remove('hidden');
  $('#modal-title').textContent = displayTitle(song.title) || t('tab_song');
  const liked = Library.isFav(song.videoId);
  const qi = opts.qi;
  const inUserQ = Number.isFinite(qi) && qi > Player.index && Player.queue[qi] && Player.queue[qi]._user;
  const isFirst = inUserQ && (qi === Player.index + 1 || !(Player.queue[qi - 1] && Player.queue[qi - 1]._user));
  const isLast = inUserQ && !(Player.queue[qi + 1] && Player.queue[qi + 1]._user);
  const inPl = !!(opts.plId && Number.isFinite(opts.plIndex));
  const pl = inPl ? Library.playlists.find((p) => p.id === opts.plId) : null;
  const isPlFirst = inPl && opts.plIndex === 0;
  const isPlLast = inPl && pl && opts.plIndex === pl.tracks.length - 1;
  const row = (act, ic, label, disabled) =>
    `<button type="button" class="modal-row${disabled ? ' disabled' : ''}" data-act="${act}"${disabled ? ' disabled' : ''}>${icon(ic)}<span>${esc(label)}</span></button>`;
  body.innerHTML = `<div class="sm-head">
      ${coverHTML(song.thumbnail, 'sm')}
      <div class="sm-meta"><div class="sm-t">${esc(displayTitle(song.title))}</div><div class="sm-s">${esc(song.artist || song.subtitle || '')}</div></div>
    </div>
    ${row('next', 'i-next', t('play_next'))}
    ${row('queue', 'i-queue', t('add_queue'))}
    ${row('fav', liked ? 'i-heart-f' : 'i-heart-o', liked ? t('favorited') : t('favorite'))}
    ${row('pl', 'i-plus', t('add_to_playlist'))}
    ${ENABLE_MP3_DOWNLOAD ? row('dl', 'i-download', t('download')) : ''}
    ${row('share', 'i-share', t('share'))}
    ${row('artist', 'i-search', t('go_to_artist'))}
    ${typeof RoomSync !== 'undefined' && RoomSync.active && !isOfflineSong(song) ? row('roomq', 'i-users', t('add_to_room')) : ''}
    ${!isOfflineSong(song) && !song.podcast ? `${row('block_song', 'i-block', t('dont_recommend'))}${song.artist ? row('block_artist', 'i-block', `${t('block_artist')}: ${String(song.artist).split(',')[0].trim()}`) : ''}` : ''}
    ${inUserQ ? `${row('up', 'i-chev-up', t('move_up'), isFirst)}${row('dn', 'i-chev-down', t('move_down'), isLast)}${row('rm', 'i-x', t('remove_from_queue'))}` : ''}
    ${inPl ? `${row('plup', 'i-chev-up', t('move_up'), isPlFirst)}${row('pldn', 'i-chev-down', t('move_down'), isPlLast)}${row('plrm', 'i-x', t('remove_from_playlist'))}` : ''}`;
  $$('[data-act]', body).forEach((b) => b.addEventListener('click', () => {
    if (b.disabled) return;
    const a = b.dataset.act;
    if (a === 'next') queueSong(song, true);
    else if (a === 'queue') queueSong(song, false);
    else if (a === 'fav') Library.toggleFav(song);
    else if (a === 'pl') { openAddToPlaylist(song); return; }
    else if (a === 'dl') downloadSong(song);
    else if (a === 'share') { shareSong(song); }
    else if (a === 'artist') { goToArtist(song); }
    else if (a === 'roomq') { if (typeof RoomSync !== 'undefined') RoomSync.addTrack(song); }
    else if (a === 'block_song') {
      Library.blockSong(song);
      toast(t('dont_recommend'));
      if (Player.current && Player.current.videoId === song.videoId) nextTrack(false);
    } else if (a === 'block_artist') {
      Library.blockArtist(song.artist);
      toast(`${t('block_artist')}: ${String(song.artist || '').split(',')[0].trim()}`);
    }
    else if (a === 'up') moveQueued(qi, -1);
    else if (a === 'dn') moveQueued(qi, 1);
    else if (a === 'rm') removeQueued(qi);
    else if (a === 'plup') { if (Library.moveInPlaylist(opts.plId, opts.plIndex, -1)) route(); }
    else if (a === 'pldn') { if (Library.moveInPlaylist(opts.plId, opts.plIndex, 1)) route(); }
    else if (a === 'plrm') { Library.removeFromPlaylist(opts.plId, song.videoId); route(); }
    closeModal();
  }));
  modal.classList.remove('hidden');
}

function openNowPlayingMore() {
  const song = focusedSong();
  if (!song) return;
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  if (actions) actions.classList.remove('hidden');
  $('#modal-title').textContent = displayTitle(song.title) || t('more');
  const row = (act, ic, label, on) =>
    `<button type="button" class="modal-row${on ? ' on' : ''}" data-npact="${act}">${icon(ic)}<span>${esc(label)}</span></button>`;
  const cf = Number(store.get('crossfade', 0)) || 0;
  const vizOn = store.get('viz', true) !== false;
  const abActive = !!(Player.abLoop && (Player.abLoop.a !== null || Player.abLoop.b !== null));
  const abLabel = Player.abLoop && Player.abLoop.a !== null
    ? (Player.abLoop.b !== null ? `${t('ab_loop')} · ${fmtTime(Player.abLoop.a)}–${fmtTime(Player.abLoop.b)}` : `${t('ab_loop')} · A=${fmtTime(Player.abLoop.a)}`)
    : t('ab_loop');
  const volSaved = Math.max(0, Math.min(100, Math.round(Number(store.get('vol', 100)) || 0)));
  const volCur = Player.muted ? 0 : volSaved;
  body.innerHTML = `
    ${row('vol', volumeIconId(volSaved, Player.muted), `${t('volume')} · ${Player.muted ? t('muted') : `${volCur}%`}`, Player.muted)}
    ${!isOfflineSong(song) ? row('video', 'i-video', Player.videoMode ? `${t('video_mode')} · ${t('on')}` : t('video_mode'), Player.videoMode) : ''}
    ${ENABLE_MP3_DOWNLOAD ? row('dl', 'i-download', t('download')) : ''}
    ${row('share', 'i-share', t('share'))}
    ${row('eq', 'i-eq', `${t('equalizer')} · ${(store.get('eq_preset', 'flat') || 'flat').toUpperCase()}`, (store.get('eq_preset', 'flat') !== 'flat') || (Number(store.get('eq_bass', 0)) > 0))}
    ${row('cf', 'i-repeat', cf ? `${t('crossfade')} · ${cf}s` : `${t('crossfade')} · ${t('off')}`, cf > 0)}
    ${row('ab', 'i-repeat-1', abLabel, abActive)}
    ${row('drive', 'i-car', t('driving_mode'))}
    ${row('room', 'i-users', typeof RoomSync !== 'undefined' && RoomSync.active ? `${t('listening_room')} · ${RoomSync.code}` : t('listening_room'), typeof RoomSync !== 'undefined' && RoomSync.active)}
    ${row('viz', 'i-chart', vizOn ? t('visualizer_on') : t('visualizer_off'), vizOn)}
    ${row('artist', 'i-search', t('go_to_artist'))}
    ${row('autoplay', 'i-radio', Player.autoplay ? t('autoplay_on') : t('autoplay_off'), Player.autoplay)}
    ${row('speed', 'i-clock', `${t('speed')} · ${Player.speed}×`)}
    ${row('float', 'i-pip', Player.floatOn ? t('widget_on') : t('widget'))}
    ${row('quality', 'i-expand', Player.dataSaver ? `${t('quality')} · ${t('data_saver')}` : (Player.hq ? `${t('quality')} · ${t('quality_max')}` : `${t('quality')} · ${t('quality_ytm')}`))}
    ${row('sb', 'i-next', Player.sbEnabled ? t('sponsorblock_on') : t('sponsorblock'))}
    ${row('settings', 'i-settings', t('settings'))}
    ${(window.BreAndroid && typeof window.BreAndroid.checkForUpdate === 'function') ? row('update', 'i-repeat', t('update_app')) : ''}`;
  $$('[data-npact]', body).forEach((b) => b.addEventListener('click', () => {
    const a = b.dataset.npact;
    if (a === 'vol') { openVolumeModal(); return; }
    if (a === 'eq') { openEqualizerModal(); return; }
    if (a === 'ab') { openAbLoopModal(); return; }
    if (a === 'room') { openRoomModal(); return; }
    if (a === 'settings') { closeModal(); closeNowPlaying(); go('#/settings'); return; }
    if (a === 'update') { closeModal(); try { window.BreAndroid.checkForUpdate(); } catch (_e) {} return; }
    if (a === 'video') toggleVideoMode();
    else if (a === 'dl') downloadSong(song);
    else if (a === 'share') shareSong(song);
    else if (a === 'cf') cycleCrossfade();
    else if (a === 'drive') openDrivingMode();
    else if (a === 'viz') toggleVisualizer();
    else if (a === 'artist') goToArtist(song);
    else if (a === 'autoplay') toggleAutoplay();
    else if (a === 'speed') cycleSpeed();
    else if (a === 'float') toggleFloatWidget();
    else if (a === 'quality') toggleQuality();
    else if (a === 'sb') toggleSB();
    closeModal();
  }));
  modal.classList.remove('hidden');
}
function syncNpMore() {
  const btn = $('#np-more');
  const eqOn = (store.get('eq_preset', 'flat') !== 'flat') || (Number(store.get('eq_bass', 0)) > 0);
  const cfOn = (Number(store.get('crossfade', 0)) || 0) > 0;
  const abOn = !!(Player.abLoop && Player.abLoop.a !== null && Player.abLoop.b !== null);
  if (btn) btn.classList.toggle('has-on', !!(Player.floatOn || Player.sbEnabled || Player.hq || !Player.autoplay || eqOn || cfOn || abOn));
}
function closeModal() {
  const modal = $('#modal');
  if (modal) modal.classList.add('hidden');
  const actions = $('.modal-actions');
  if (actions) actions.classList.remove('hidden');
}
function songArtistBrowseId(s) {
  if (!s) return '';
  if (s.artistBrowseId) return s.artistBrowseId;
  const a = s.artists && s.artists[0];
  return (a && a.browseId) || '';
}
function goToArtist(song) {
  const s = song || focusedSong();
  if (!s) return;
  const id = songArtistBrowseId(s);
  closeNowPlaying();
  if (id) go(`#/artist/${id}`);
  else if (s.artist) go(`#/search/${encodeURIComponent(String(s.artist).split(',')[0].trim())}`);
}
async function openSharedSong(videoId) {
  if (!videoId) return;
  let song = { videoId, title: 'Song' };
  try {
    const d = await api(`/api/next?videoId=${encodeURIComponent(videoId)}`);
    const hit = (d.queue || []).find((q) => q.videoId === videoId) || (d.queue || [])[0];
    if (hit) song = songFromItem(hit);
  } catch (_e) {}
  openSongNowPlaying(song);
}
async function shareSong(song) {
  const s = song || focusedSong();
  if (!s || !s.videoId) return;
  if (isOfflineSong(s)) { toast('Lagu offline tidak memiliki tautan online'); return; }
  const url = `${location.origin}${location.pathname}#/song/${s.videoId}`;
  const title = displayTitle(s.title) || s.title || 'Song';
  const text = s.artist ? `${title} — ${s.artist}` : title;
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(url);
    else {
      const ta = document.createElement('textarea');
      ta.value = url; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    toast(t('link_copied'));
  } catch (_e) {
    toast(url);
  }
}
function openSleepTimer() {
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  $('#modal-title').textContent = t('sleep_timer');
  if (actions) actions.classList.add('hidden');
  const active = !!(Player.sleepTimer || Player.sleepEndAt > 0 || Player.sleepEndOfTrack);
  const leftLabel = Player.sleepEndOfTrack
    ? t('sleep_end_track')
    : (Player.sleepEndAt > Date.now() ? `${Math.ceil((Player.sleepEndAt - Date.now()) / 60000)} ${t('min_unit')}` : '');
  body.innerHTML = `<form class="pl-form" id="sl-form">
      <div class="pl-form-cover" aria-hidden="true">${icon('i-clock')}</div>
      <div class="pl-form-hint">${esc(active ? `${t('sleep_timer_active')} (${leftLabel})` : t('sleep_timer_hint'))}</div>
      <div class="pl-presets" id="sl-presets">
        <button type="button" class="chip${Player.sleepEndOfTrack ? ' active' : ''}" data-eot="1">${esc(t('sleep_end_track'))}</button>
        ${[15, 30, 45, 60].map((m) => `<button type="button" class="chip" data-m="${m}">${m} ${esc(t('min_unit'))}</button>`).join('')}
      </div>
      <label class="modal-row" style="padding:8px 4px;margin-bottom:8px">
        <input id="sl-fade" type="checkbox"${Player.sleepFadeOut ? ' checked' : ''} style="width:auto;margin:0" />
        <span>${esc(t('sleep_fade_out'))}</span>
      </label>
      <label class="pl-form-label" for="sl-mins">${esc(t('custom_minutes'))}</label>
      <input id="sl-mins" class="pl-form-input" type="number" min="0" max="240" placeholder="20" />
      <div class="pl-form-actions">
        <button type="button" class="pill-btn" id="sl-cancel-timer">${esc(active ? t('cancel_timer') : t('close'))}</button>
        <button type="submit" class="pill-btn primary">${esc(t('start'))}</button>
      </div>
    </form>`;
  const input = $('#sl-mins');
  const fadeChk = $('#sl-fade', body);
  if (fadeChk) fadeChk.addEventListener('change', () => {
    Player.sleepFadeOut = !!fadeChk.checked;
    store.set('sleep_fade', Player.sleepFadeOut);
  });
  const start = (m) => {
    clearSleepTimerState();
    if (m > 0) {
      Player.sleepEndAt = Date.now() + m * 60000;
      Player.sleepTimer = setTimeout(() => {
        clearSleepTimerState();
        userPause();
        applyVolumeUI({ syncNative: false });
        toast(t('sleep_paused'));
      }, m * 60000 + 300);
      $('#np-sleep') && $('#np-sleep').classList.add('on');
      toast(`${t('sleep_timer')}: ${m} ${t('min_unit')}`);
    } else toast(t('sleep_cancelled'));
    closeModal();
  };
  const eotBtn = $('[data-eot]', body);
  if (eotBtn) eotBtn.addEventListener('click', () => {
    clearSleepTimerState();
    Player.sleepEndOfTrack = true;
    $('#np-sleep') && $('#np-sleep').classList.add('on');
    toast(`${t('sleep_timer')}: ${t('sleep_end_track')}`);
    closeModal();
  });
  $$('#sl-presets .chip[data-m]').forEach((c) => c.addEventListener('click', () => start(Number(c.dataset.m))));
  $('#sl-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const m = Number(input.value);
    if (!Number.isFinite(m) || m < 0) { input.classList.add('shake'); setTimeout(() => input.classList.remove('shake'), 400); return; }
    start(m);
  });
  $('#sl-cancel-timer').addEventListener('click', () => {
    if (active) start(0);
    else closeModal();
  });
  modal.classList.remove('hidden');
  setTimeout(() => input && input.focus(), 50);
}
function openBackupForm() {
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  $('#modal-title').textContent = t('backup_library');
  if (actions) actions.classList.add('hidden');
  body.innerHTML = `<div class="pl-form">
      <div class="pl-form-cover" aria-hidden="true">${icon('i-download')}</div>
      <div class="pl-form-hint">${esc(t('backup_hint'))}</div>
      <div class="pl-form-actions">
        <button type="button" class="pill-btn" id="bk-close">${esc(t('cancel'))}</button>
        <button type="button" class="pill-btn primary" id="bk-go">${icon('i-download')}<span>${esc(t('download_backup'))}</span></button>
      </div>
    </div>`;
  $('#bk-close').addEventListener('click', closeModal);
  $('#bk-go').addEventListener('click', () => { backupLibrary(); closeModal(); });
  modal.classList.remove('hidden');
}
function openRestoreForm() {
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  $('#modal-title').textContent = t('restore_library');
  if (actions) actions.classList.add('hidden');
  body.innerHTML = `<div class="pl-form">
      <div class="pl-form-cover im" aria-hidden="true">${icon('i-upload')}</div>
      <div class="pl-form-hint">${esc(t('restore_hint'))}</div>
      <div class="pl-form-actions">
        <button type="button" class="pill-btn" id="rs-close">${esc(t('cancel'))}</button>
        <button type="button" class="pill-btn primary" id="rs-go">${icon('i-upload')}<span>${esc(t('choose_file'))}</span></button>
      </div>
    </div>`;
  $('#rs-close').addEventListener('click', closeModal);
  $('#rs-go').addEventListener('click', () => restoreLibrary());
  modal.classList.remove('hidden');
}
function openCreatePlaylist() {
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  $('#modal-title').textContent = t('create_playlist');
  if (actions) actions.classList.add('hidden');
  body.innerHTML = `<form class="pl-form" id="pl-form" autocomplete="off">
      <div class="pl-form-cover" aria-hidden="true">${icon('i-note')}</div>
      <label class="pl-form-label" for="pl-form-name">${esc(t('playlist_name'))}</label>
      <input id="pl-form-name" class="pl-form-input" type="text" maxlength="80" placeholder="${esc(t('my_playlist_ph'))}" />
      <div class="pl-form-hint">${esc(t('create_playlist_hint'))}</div>
      <div class="pl-form-actions">
        <button type="button" class="pill-btn" id="pl-form-cancel">${esc(t('cancel'))}</button>
        <button type="submit" class="pill-btn primary" id="pl-form-create">${icon('i-plus')}<span>${esc(t('create'))}</span></button>
      </div>
    </form>`;
  const input = $('#pl-form-name');
  const submit = () => {
    const name = (input && input.value || '').trim();
    if (!name) {
      if (input) { input.focus(); input.classList.add('shake'); setTimeout(() => input.classList.remove('shake'), 400); }
      return;
    }
    Library.createPlaylist(name);
    closeModal();
    toast(`Created “${name}”`);
    if ((location.hash || '').startsWith('#/library')) route();
    else go('#/library');
  };
  $('#pl-form').addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  $('#pl-form-cancel').addEventListener('click', closeModal);
  modal.classList.remove('hidden');
  setTimeout(() => input && input.focus(), 50);
}
function openRenamePlaylist(pid) {
  const pl = Library.playlists.find((p) => p.id === pid);
  if (!pl) return;
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  $('#modal-title').textContent = t('rename_playlist');
  if (actions) actions.classList.add('hidden');
  body.innerHTML = `<form class="pl-form" id="rn-form" autocomplete="off">
      <div class="pl-form-cover" aria-hidden="true">${icon('i-note')}</div>
      <label class="pl-form-label" for="rn-name">${esc(t('playlist_name'))}</label>
      <input id="rn-name" class="pl-form-input" type="text" maxlength="80" value="${esc(pl.name)}" />
      <div class="pl-form-actions">
        <button type="button" class="pill-btn" id="rn-cancel">${esc(t('cancel'))}</button>
        <button type="submit" class="pill-btn primary">${esc(t('save'))}</button>
      </div>
    </form>`;
  const input = $('#rn-name');
  $('#rn-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = (input.value || '').trim();
    if (!name) { input.classList.add('shake'); setTimeout(() => input.classList.remove('shake'), 400); return; }
    Library.renamePlaylist(pid, name);
    closeModal();
    toast(t('playlist_renamed'));
    route();
  });
  $('#rn-cancel').addEventListener('click', closeModal);
  modal.classList.remove('hidden');
  setTimeout(() => { if (input) { input.focus(); input.select(); } }, 50);
}
function openDeletePlaylist(pid) {
  const pl = Library.playlists.find((p) => p.id === pid);
  if (!pl) return;
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  $('#modal-title').textContent = t('delete_playlist');
  if (actions) actions.classList.add('hidden');
  body.innerHTML = `<div class="pl-form">
      <div class="pl-form-cover im" aria-hidden="true">${icon('i-trash')}</div>
      <div class="pl-form-hint">“${esc(pl.name)}” — ${esc(t('delete_playlist_hint'))}</div>
      <div class="pl-form-actions">
        <button type="button" class="pill-btn" id="dlpl-cancel">${esc(t('cancel'))}</button>
        <button type="button" class="pill-btn primary" id="dlpl-go">${icon('i-trash')}<span>${esc(t('delete'))}</span></button>
      </div>
    </div>`;
  $('#dlpl-cancel').addEventListener('click', closeModal);
  $('#dlpl-go').addEventListener('click', () => {
    Library.deletePlaylist(pid);
    closeModal();
    toast(t('playlist_deleted'));
    go('#/library');
  });
  modal.classList.remove('hidden');
}

/* ================= add-to-playlist modal ================= */
function openAddToPlaylist(song) {
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  if (actions) actions.classList.remove('hidden');
  $('#modal-title').textContent = t('add_to_playlist');
  const inPlaylist = (p) => p.tracks.some((tr) => tr.videoId === song.videoId);
  const render = () => {
    const pls = Library.playlists;
    const liked = Library.isFav(song.videoId);
    const showFilter = pls.length > 6;
    body.innerHTML = `<div class="q-modal-row">
        <button class="pill-btn" id="q-playnext">${icon('i-next')}<span>${esc(t('play_next'))}</span></button>
        <button class="pill-btn" id="q-add">${icon('i-queue')}<span>${esc(t('add_queue'))}</span></button>
      </div>
      <input id="newpl-name" placeholder="${esc(t('new_playlist_ph'))}">
      <button class="pill-btn primary" id="newpl-create" style="margin-bottom:12px">${esc(t('create_and_add'))}</button>
      <div class="pl-list-label">${esc(t('your_playlists'))}</div>
      ${showFilter ? `<input id="pl-filter" class="pl-filter" placeholder="${esc(t('find_playlist_ph'))}" autocomplete="off">` : ''}
      <button type="button" class="modal-row pl-pick" data-liked="1">
        <span class="pl-pick-ph liked">${icon('i-heart-f')}</span>
        <span class="pl-pick-meta"><span class="pl-pick-name">${esc(t('liked_songs'))}</span><span class="pl-pick-count">${esc(tSongs(Library.favorites.length))}</span></span>
        <span class="pl-check">${liked ? icon('i-heart-f') : ''}</span>
      </button>
      <div id="pl-pick-list">${pls.map((p) => {
        const cover = p.cover || (p.tracks[0] && p.tracks[0].thumbnail);
        const n = p.tracks.length;
        const has = inPlaylist(p);
        return `<button type="button" class="modal-row pl-pick${has ? ' in' : ''}" data-id="${p.id}" data-name="${esc(p.name.toLowerCase())}">
          ${cover ? `<img class="pl-pick-art" src="${esc(cover)}" alt="">` : `<span class="pl-pick-ph">${icon('i-note')}</span>`}
          <span class="pl-pick-meta"><span class="pl-pick-name">${esc(p.name)}</span><span class="pl-pick-count">${has ? esc(t('added_tag')) + ' · ' : ''}${esc(tSongs(n))}</span></span>
          <span class="pl-check">${has ? icon('i-plus') : ''}</span>
        </button>`;
      }).join('') || `<div class="empty-note">${esc(t('no_playlists_title'))}</div>`}</div>`;
    $('#q-playnext').addEventListener('click', () => { queueSong(song, true); closeModal(); });
    $('#q-add').addEventListener('click', () => { queueSong(song, false); closeModal(); });
    $('#newpl-create').addEventListener('click', () => {
      const name = $('#newpl-name').value.trim();
      if (!name) return;
      const pl = Library.createPlaylist(name);
      Library.addToPlaylist(pl.id, song);
      toast(`Added to "${name}"`);
      modal.classList.add('hidden');
    });
    // Liked Songs row toggles favorite
    const likedRow = $('.pl-pick[data-liked]', body);
    if (likedRow) likedRow.addEventListener('click', () => { Library.toggleFav(song); closeModal(); });
    // playlist rows: toggle membership (add if absent, remove if already in)
    $$('.pl-pick[data-id]', body).forEach((r) => r.addEventListener('click', () => {
      const pl = Library.playlists.find((p) => p.id === r.dataset.id);
      if (!pl) return;
      if (inPlaylist(pl)) { Library.removeFromPlaylist(pl.id, song.videoId); toast(`Removed from "${pl.name}"`); }
      else { Library.addToPlaylist(pl.id, song); toast(`Added to "${pl.name}"`); }
      render(); // refresh indicators in place
    }));
    const filter = $('#pl-filter', body);
    if (filter) filter.addEventListener('input', () => {
      const q = filter.value.trim().toLowerCase();
      $$('#pl-pick-list .pl-pick', body).forEach((r) => {
        r.style.display = !q || (r.dataset.name || '').includes(q) ? '' : 'none';
      });
    });
  };
  render();
  modal.classList.remove('hidden');
}

const EQ_PRESETS = [
  ['flat', 'Flat', [0, 0, 0, 0, 0]],
  ['bass', 'Bass Boost', [7, 4, 1, -1, 1]],
  ['pop', 'Pop', [-1, 3, 5, 3, -1]],
  ['rock', 'Rock', [5, 2, -2, 3, 6]],
  ['jazz', 'Jazz', [3, 2, -1, 2, 3]],
  ['vocal', 'Vocal', [-3, 1, 6, 5, 1]],
  ['electronic', 'Electronic', [7, 3, -1, 3, 6]],
  ['custom', 'Custom', null],
];
const EQ_BAND_LABELS = ['60Hz', '230Hz', '910Hz', '3.6k', '14k'];

function activeEqProfileKey(suffix) {
  const prof = Player._eqProfile === 'headset' ? 'hs_' : '';
  return `eq_${prof}${suffix}`;
}
function getEqState() {
  const preset = store.get(activeEqProfileKey('preset'), store.get('eq_preset', 'flat')) || 'flat';
  const bass = Number(store.get(activeEqProfileKey('bass'), store.get('eq_bass', 0))) || 0;
  const rawBands = store.get(activeEqProfileKey('bands'), store.get('eq_bands', [0, 0, 0, 0, 0]));
  const bands = Array.isArray(rawBands) && rawBands.length === 5 ? rawBands.map((v) => Math.max(-12, Math.min(12, Number(v) || 0))) : [0, 0, 0, 0, 0];
  const virt = Number(store.get(activeEqProfileKey('virt'), store.get('eq_virt', 0))) || 0;
  const loud = Number(store.get(activeEqProfileKey('loud'), store.get('eq_loud', 0))) || 0;
  return { preset, bass, bands, virt, loud };
}
function applyEqualizer() {
  const { preset, bass, bands, virt, loud } = getEqState();
  if (typeof applyWebAudioEq === 'function') applyWebAudioEq(bands, bass);
  if (window.BreAndroid) {
    try {
      if (preset === 'custom' && typeof window.BreAndroid.setEqBands === 'function') {
        window.BreAndroid.setEqBands(bands.join(','));
      } else if (typeof window.BreAndroid.setEqPreset === 'function') {
        window.BreAndroid.setEqPreset(preset);
      }
      if (typeof window.BreAndroid.setBassBoost === 'function') window.BreAndroid.setBassBoost(Math.round(bass * 10));
      if (typeof window.BreAndroid.setVirtualizer === 'function') window.BreAndroid.setVirtualizer(Math.round(virt * 10));
      if (typeof window.BreAndroid.setLoudness === 'function') window.BreAndroid.setLoudness(Math.round(loud));
    } catch (_e) {}
  }
}

function openEqualizerModal() {
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  if (actions) actions.classList.remove('hidden');
  $('#modal-title').textContent = t('eq_title');
  const isNative = !!(window.BreAndroid && typeof window.BreAndroid.setEqPreset === 'function');
  const render = () => {
    const { preset, bass, bands, virt, loud } = getEqState();
    const prof = Player._eqProfile === 'headset' ? 'headset' : 'speaker';
    body.innerHTML = `
      <div class="pl-presets" style="margin-bottom:10px">
        <button type="button" class="chip${prof === 'speaker' ? ' active' : ''}" data-eqprof="speaker">${esc(t('eq_profile_speaker'))}</button>
        <button type="button" class="chip${prof === 'headset' ? ' active' : ''}" data-eqprof="headset">${esc(t('eq_profile_headset'))}</button>
      </div>
      <div class="eq-presets">
        ${EQ_PRESETS.map(([id, label]) => `<button type="button" class="chip${preset === id ? ' active' : ''}" data-eq="${id}">${label}</button>`).join('')}
      </div>
      <div class="eq-bands">
        ${bands.map((val, idx) => `<div class="eq-band">
          <span class="eq-band-db" id="eq-bval-${idx}">${val > 0 ? '+' : ''}${val}</span>
          <input type="range" min="-12" max="12" step="1" value="${val}" data-band="${idx}" aria-label="${EQ_BAND_LABELS[idx]}" />
          <span class="eq-band-hz">${EQ_BAND_LABELS[idx]}</span>
        </div>`).join('')}
      </div>
      <div class="eq-extra-row">
        <label class="pl-form-label" for="eq-bass-range">${esc(t('bass_boost'))} (<span id="eq-bass-val">${bass}%</span>)</label>
        <input id="eq-bass-range" type="range" min="0" max="100" value="${bass}" />
      </div>
      <div class="eq-extra-row">
        <label class="pl-form-label" for="eq-virt-range">${esc(t('eq_virtualizer'))} (<span id="eq-virt-val">${virt}%</span>)</label>
        <input id="eq-virt-range" type="range" min="0" max="100" value="${virt}" />
      </div>
      <div class="eq-extra-row">
        <label class="pl-form-label" for="eq-loud-range">${esc(t('eq_loudness'))} (<span id="eq-loud-val">${loud}%</span>)</label>
        <input id="eq-loud-range" type="range" min="0" max="100" value="${loud}" />
      </div>
      <div class="eq-note">${esc(isNative ? t('eq_note_native') : t('eq_note_web'))}</div>
    `;
    $$('[data-eqprof]', body).forEach((b) => b.addEventListener('click', () => {
      Player._eqProfile = b.dataset.eqprof;
      applyEqualizer();
      render();
    }));
    $$('[data-eq]', body).forEach((btn) => btn.addEventListener('click', () => {
      const p = btn.dataset.eq;
      const def = EQ_PRESETS.find((x) => x[0] === p);
      store.set(activeEqProfileKey('preset'), p);
      if (def && Array.isArray(def[2])) store.set(activeEqProfileKey('bands'), [...def[2]]);
      applyEqualizer();
      syncNpMore();
      render();
      toast(`Equalizer: ${btn.textContent}`);
    }));
    $$('[data-band]', body).forEach((rng) => rng.addEventListener('input', () => {
      const idx = Number(rng.dataset.band);
      const val = Math.max(-12, Math.min(12, Number(rng.value) || 0));
      const cur = getEqState().bands;
      cur[idx] = val;
      store.set(activeEqProfileKey('bands'), cur);
      store.set(activeEqProfileKey('preset'), 'custom');
      const lbl = $(`#eq-bval-${idx}`, body);
      if (lbl) lbl.textContent = `${val > 0 ? '+' : ''}${val}`;
      $$('[data-eq]', body).forEach((b) => b.classList.toggle('active', b.dataset.eq === 'custom'));
      applyEqualizer();
      syncNpMore();
    }));
    const bindSlider = (id, valId, key) => {
      const sl = $(id, body);
      const vl = $(valId, body);
      if (!sl) return;
      sl.addEventListener('input', () => {
        const v = Number(sl.value) || 0;
        if (vl) vl.textContent = `${v}%`;
        store.set(activeEqProfileKey(key), v);
        applyEqualizer();
        syncNpMore();
      });
    };
    bindSlider('#eq-bass-range', '#eq-bass-val', 'bass');
    bindSlider('#eq-virt-range', '#eq-virt-val', 'virt');
    bindSlider('#eq-loud-range', '#eq-loud-val', 'loud');
  };
  render();
  modal.classList.remove('hidden');
}

/* ---- Volume Setting Modal (native Android STREAM_MUSIC + web fallback) ---- */
function openVolumeModal() {
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  if (actions) actions.classList.remove('hidden');
  $('#modal-title').textContent = t('volume');
  if (window.BreAndroid && typeof window.BreAndroid.getMediaVolume === 'function') {
    try {
      const sysVol = Number(window.BreAndroid.getMediaVolume());
      if (Number.isFinite(sysVol) && sysVol >= 0 && sysVol <= 100) {
        store.set('vol', sysVol);
        Player.muted = sysVol <= 0;
        store.set('muted', Player.muted);
        if (sysVol > 0) Player.preMuteVol = sysVol;
      }
    } catch (_e) {}
  }
  const saved = Math.max(0, Math.min(100, Math.round(Number(store.get('vol', 100)) || 0)));
  const cur = Player.muted ? 0 : saved;
  const isNative = hasNativeVolume();
  const icId = volumeIconId(saved, Player.muted);
  body.innerHTML = `
    <div class="vol-modal-head">
      <button type="button" id="vol-modal-mute" class="pill-btn${Player.muted ? ' on' : ''}">${icon(icId)}<span>${esc(Player.muted ? t('unmute') : t('mute'))}</span></button>
      <span id="vol-modal-pct" class="vol-modal-pct">${cur}%</span>
    </div>
    <div class="eq-slider-row vol-slider-row">
      <input id="vol-modal-range" type="range" min="0" max="100" value="${cur}" aria-label="${esc(t('volume'))}" />
    </div>
    <div class="eq-presets vol-presets">
      ${[0, 25, 50, 75, 100].map((v) => `<button type="button" class="chip vol-chip${cur === v ? ' active' : ''}" data-vol="${v}">${v}%</button>`).join('')}
    </div>
    <div class="eq-note">${esc(isNative ? t('vol_note_native') : t('vol_note_web'))}</div>
  `;
  const slider = $('#vol-modal-range', body);
  slider.addEventListener('input', () => onVolumeInput(slider.value));
  $('#vol-modal-mute', body).addEventListener('click', () => toggleMute());
  $$('.vol-chip', body).forEach((btn) => btn.addEventListener('click', () => onVolumeInput(Number(btn.dataset.vol))));
  applyVolumeUI({ syncNative: false });
  modal.classList.remove('hidden');
}

/* ---- Crossfade & A-B Loop ---- */
const CROSSFADE_STEPS = [0, 3, 5, 8, 10];
function cycleCrossfade() {
  const cur = Number(store.get('crossfade', 0)) || 0;
  const i = CROSSFADE_STEPS.indexOf(cur);
  const next = CROSSFADE_STEPS[(i + 1) % CROSSFADE_STEPS.length];
  store.set('crossfade', next);
  if (next === 0) applyVolumeUI();
  syncNpMore();
  toast(next ? `Crossfade: ${next} detik` : 'Crossfade: Off');
}
function syncAbLoopPill() {
  const pill = $('#np-ab-pill');
  if (!pill) return;
  const ab = Player.abLoop || { a: null, b: null };
  if (ab.a === null && ab.b === null) { pill.classList.add('hidden'); return; }
  pill.classList.remove('hidden');
  pill.textContent = ab.b !== null
    ? `${t('ab_loop')}: ${fmtTime(ab.a)} → ${fmtTime(ab.b)}  ×`
    : `${t('ab_loop')} A: ${fmtTime(ab.a)}`;
}
function openAbLoopModal() {
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  if (actions) actions.classList.remove('hidden');
  $('#modal-title').textContent = t('ab_loop');
  if (!Player.abLoop) Player.abLoop = { a: null, b: null };
  const ab = Player.abLoop;
  const cur = activeCurrentTime();
  body.innerHTML = `
    <div class="pl-form-hint" style="margin-bottom:12px">${esc(t('ab_loop_hint'))} (<b>${fmtTime(cur)}</b>)</div>
    <div class="share-card-actions">
      <button type="button" class="pill-btn primary" id="ab-set-a">${esc(t('set_point_a'))} (${ab.a !== null ? fmtTime(ab.a) : fmtTime(cur)})</button>
      <button type="button" class="pill-btn primary" id="ab-set-b">${esc(t('set_point_b'))} (${ab.b !== null ? fmtTime(ab.b) : fmtTime(cur)})</button>
      <button type="button" class="pill-btn" id="ab-clear">${esc(t('reset_loop'))}</button>
    </div>`;
  $('#ab-set-a', body).addEventListener('click', () => {
    const tNow = activeCurrentTime();
    Player.abLoop = { a: tNow, b: Player.abLoop.b !== null && Player.abLoop.b > tNow + 1 ? Player.abLoop.b : null };
    syncAbLoopPill(); syncNpMore();
    toast(`Titik A diatur ke ${fmtTime(tNow)}`);
    closeModal();
  });
  $('#ab-set-b', body).addEventListener('click', () => {
    const tNow = activeCurrentTime();
    const aVal = Player.abLoop.a !== null ? Player.abLoop.a : 0;
    if (tNow <= aVal + 1) { toast('Titik B harus lebih besar dari Titik A'); return; }
    Player.abLoop = { a: aVal, b: tNow };
    syncAbLoopPill(); syncNpMore();
    toast(`Loop aktif: ${fmtTime(aVal)} → ${fmtTime(tNow)}`);
    closeModal();
  });
  $('#ab-clear', body).addEventListener('click', () => {
    Player.abLoop = { a: null, b: null };
    syncAbLoopPill(); syncNpMore();
    toast('A–B Loop dimatikan');
    closeModal();
  });
  modal.classList.remove('hidden');
}

/* ---- Shareable Canvas Helper (Download PNG or Native Share) ---- */
function loadImageSafe(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src.startsWith('http') ? `/api/thumb?url=${encodeURIComponent(src)}` : src;
  });
}
function canvasRoundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}
function wrapCardText(ctx, textStr, maxWidth) {
  const words = String(textStr || '').split(/\s+/);
  const out = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      out.push(line);
      line = w;
    } else line = test;
  }
  if (line) out.push(line);
  return out;
}
function downloadCanvasPng(canvas, filename) {
  const dataUrl = canvas.toDataURL('image/png');
  if (window.BreAndroid && typeof window.BreAndroid.saveBase64File === 'function') {
    const b64 = dataUrl.split(',')[1] || '';
    if (b64) { window.BreAndroid.saveBase64File(b64, filename, 'image/png'); return; }
  }
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  toast(`Gambar disimpan: ${filename}`);
}
async function shareCanvasPng(canvas, filename, titleText) {
  try {
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
    const file = new File([blob], filename, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ title: titleText, files: [file] });
      return;
    }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  downloadCanvasPng(canvas, filename);
}

/* ---- Share Lyrics Card (Spotify-style Quote PNG) ---- */
function openLyricsCardModal() {
  const L = Player.lyrics;
  const s = Player.current;
  if (!s || (!L.lines.length && !L.plain)) { toast('Belum ada lirik untuk dibagikan'); return; }
  const allLines = L.lines.length
    ? L.lines.map((l, i) => ({
        orig: l.text || '',
        tr: (Player.lyricsLang && L.translatedLang === Player.lyricsLang && L.translatedLines && L.translatedLines[i]) || '',
      })).filter((x) => x.orig.trim())
    : String(L.plain || '').split('\n').map((orig, i) => ({
        orig: orig.trim(),
        tr: (Player.lyricsLang && L.translatedLang === Player.lyricsLang && Array.isArray(L.translatedPlain) && L.translatedPlain[i]) || '',
      })).filter((x) => x.orig);

  if (!allLines.length) { toast('Belum ada baris lirik'); return; }
  const startIdx = Math.max(0, Math.min(allLines.length - 1, lastLyricIdx >= 0 ? lastLyricIdx : 0));
  const selected = new Set([startIdx, Math.min(allLines.length - 1, startIdx + 1), Math.min(allLines.length - 1, startIdx + 2)]);

  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  if (actions) actions.classList.remove('hidden');
  $('#modal-title').textContent = t('share_lyrics_card');

  body.innerHTML = `
    <canvas id="lrc-card-cv" class="share-card-preview" width="1080" height="1350"></canvas>
    <div class="pl-form-hint" style="margin-bottom:8px">${esc(t('pick_lyrics_lines'))}</div>
    <div class="card-picker-list" id="lrc-pick-list">
      ${allLines.map((x, i) => `<button type="button" class="card-line-pick${selected.has(i) ? ' sel' : ''}" data-li="${i}">${esc(x.orig)}</button>`).join('')}
    </div>
    <div class="share-card-actions">
      <button type="button" class="pill-btn primary" id="lrc-card-dl">${icon('i-download')}<span>${esc(t('download_png'))}</span></button>
      <button type="button" class="pill-btn" id="lrc-card-share">${icon('i-share')}<span>${esc(t('share'))}</span></button>
    </div>`;

  const cv = $('#lrc-card-cv', body);
  let coverImg = null, logoImg = null;

  const drawCard = () => {
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    const rgb = getComputedStyle(document.documentElement).getPropertyValue('--player-accent').trim() || '29, 185, 84';
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, `rgb(${rgb})`);
    g.addColorStop(0.55, '#111914');
    g.addColorStop(1, '#070709');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Subtle dark overlay for legibility
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.fillRect(0, 0, W, H);

    // Header: cover + title + artist
    if (coverImg) {
      ctx.save();
      canvasRoundRect(ctx, 76, 86, 136, 136, 22);
      ctx.clip();
      ctx.drawImage(coverImg, 76, 86, 136, 136);
      ctx.restore();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 40px Figtree, sans-serif';
    const titleLines = wrapCardText(ctx, displayTitle(s.title) || s.title, W - 310).slice(0, 2);
    titleLines.forEach((ln, i) => ctx.fillText(ln, 238, 144 + i * 48));
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '600 30px Figtree, sans-serif';
    ctx.fillText(String(s.artist || s.subtitle || '').slice(0, 38), 238, 144 + titleLines.length * 48 + 6);

    // Selected lyrics
    const picked = [...selected].sort((a, b) => a - b).map((i) => allLines[i]).filter(Boolean);
    let y = 340;
    for (const item of picked) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 54px Figtree, sans-serif';
      for (const ln of wrapCardText(ctx, item.orig, W - 152)) {
        if (y > H - 220) break;
        ctx.fillText(ln, 76, y);
        y += 68;
      }
      if (item.tr && item.tr.toLowerCase() !== item.orig.toLowerCase() && y < H - 200) {
        ctx.fillStyle = '#22f072';
        ctx.font = '600 34px Figtree, sans-serif';
        for (const ln of wrapCardText(ctx, item.tr, W - 152)) {
          if (y > H - 190) break;
          ctx.fillText(ln, 76, y);
          y += 46;
        }
      }
      y += 28;
    }

    // Footer brand
    if (logoImg) {
      ctx.save();
      canvasRoundRect(ctx, 76, H - 144, 68, 68, 16);
      ctx.clip();
      ctx.drawImage(logoImg, 76, H - 144, 68, 68);
      ctx.restore();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 34px Figtree, sans-serif';
    ctx.fillText('Bre Music', 162, H - 106);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '600 24px Figtree, sans-serif';
    ctx.fillText('bre-music.vercel.app', 162, H - 72);
  };

  Promise.all([loadImageSafe(s.thumbnail), loadImageSafe('/logo-mark.png')]).then(([cImg, lImg]) => {
    coverImg = cImg; logoImg = lImg;
    drawCard();
  });
  drawCard();

  $$('.card-line-pick', body).forEach((btn) => btn.addEventListener('click', () => {
    const idx = Number(btn.dataset.li);
    if (selected.has(idx)) {
      if (selected.size <= 1) return;
      selected.delete(idx);
    } else {
      if (selected.size >= 5) { toast('Maksimal 5 baris lirik'); return; }
      selected.add(idx);
    }
    btn.classList.toggle('sel', selected.has(idx));
    drawCard();
  }));
  const fname = `bre-music-lyrics-${Date.now()}.png`;
  $('#lrc-card-dl', body).addEventListener('click', () => downloadCanvasPng(cv, fname));
  $('#lrc-card-share', body).addEventListener('click', () => shareCanvasPng(cv, fname, `${s.title} — Bre Music`));
  modal.classList.remove('hidden');
}

/* ---- Bre Wrapped (Shareable Listening Stats Card) ---- */
function openWrappedModal(statsData) {
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  if (actions) actions.classList.remove('hidden');
  $('#modal-title').textContent = 'Bre Wrapped';
  body.innerHTML = `
    <canvas id="wrap-cv" class="share-card-preview" width="1080" height="1350"></canvas>
    <div class="share-card-actions">
      <button type="button" class="pill-btn primary" id="wrap-dl">${icon('i-download')}<span>${esc(t('download_png'))}</span></button>
      <button type="button" class="pill-btn" id="wrap-share">${icon('i-share')}<span>${esc(t('share'))}</span></button>
    </div>`;
  const cv = $('#wrap-cv', body);
  const draw = (logoImg) => {
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#1db954');
    g.addColorStop(0.32, '#0b2214');
    g.addColorStop(1, '#060608');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 68px Figtree, sans-serif';
    const wrapTitle = statsData.periodLabel && statsData.periodLabel !== t('period_all') ? `Bre Recap · ${statsData.periodLabel}` : 'Bre Wrapped';
    ctx.fillText(wrapTitle, 76, 146);
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = '700 30px Figtree, sans-serif';
    const peakTxt = statsData.peakHour && statsData.peakHour !== '—' ? `  ·  ${statsData.peakHour}` : '';
    ctx.fillText(`${statsData.totalPlays} ${t('plays_unit')}  ·  ${statsData.totalMin} ${t('min_unit')}  ·  ${tSongs(statsData.uniqueCount)}${peakTxt}`, 76, 206);

    // Top 5 Artists
    ctx.fillStyle = '#22f072';
    ctx.font = '800 30px Figtree, sans-serif';
    ctx.fillText(t('top_artists').toUpperCase(), 76, 300);
    statsData.topArtists.slice(0, 5).forEach(([name, count], i) => {
      const y = 360 + i * 66;
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.font = '800 34px Figtree, sans-serif';
      ctx.fillText(`#${i + 1}`, 76, y);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 38px Figtree, sans-serif';
      ctx.fillText(String(name).slice(0, 26), 146, y);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.font = '600 28px Figtree, sans-serif';
      ctx.fillText(`${count}×`, W - 150, y);
    });

    // Top 5 Songs
    ctx.fillStyle = '#22f072';
    ctx.font = '800 30px Figtree, sans-serif';
    ctx.fillText(t('most_played').toUpperCase(), 76, 745);
    statsData.topSongs.slice(0, 5).forEach((r, i) => {
      const y = 805 + i * 82;
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.font = '800 34px Figtree, sans-serif';
      ctx.fillText(`#${i + 1}`, 76, y);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 34px Figtree, sans-serif';
      ctx.fillText(String(displayTitle(r.title) || r.title).slice(0, 30), 146, y);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.font = '600 24px Figtree, sans-serif';
      ctx.fillText(`${String(r.artist || '').slice(0, 28)} · ${r.plays}×`, 146, y + 32);
    });

    if (logoImg) {
      ctx.save();
      canvasRoundRect(ctx, 76, H - 144, 68, 68, 16);
      ctx.clip();
      ctx.drawImage(logoImg, 76, H - 144, 68, 68);
      ctx.restore();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 34px Figtree, sans-serif';
    ctx.fillText('Bre Music', 162, H - 106);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '600 24px Figtree, sans-serif';
    ctx.fillText('bre-music.vercel.app', 162, H - 72);
  };
  loadImageSafe('/logo-mark.png').then(draw);
  draw(null);
  const fname = `bre-wrapped-${new Date().toISOString().slice(0, 10)}.png`;
  $('#wrap-dl', body).addEventListener('click', () => downloadCanvasPng(cv, fname));
  $('#wrap-share', body).addEventListener('click', () => shareCanvasPng(cv, fname, 'Bre Wrapped — Bre Music'));
  modal.classList.remove('hidden');
}
