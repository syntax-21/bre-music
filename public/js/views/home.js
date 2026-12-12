/* Bre Music — Home, Charts, Moods & Browse (Album/Playlist/Artist) views */

/* ---- Home ---- */
async function viewHome(view, isStale = () => false) {
  view.innerHTML = skeletonHTML;
  const now = new Date();
  const h = now.getHours();
  const greet = h < 11 ? t('good_morning') : h < 16 ? t('good_afternoon') : t('good_evening');
  applyTint(greet);
  let d = { sections: [] };
  let isOfflineHome = false;
  try {
    d = await api('/api/home');
  } catch (err) {
    if (navigator.onLine === false || (err && err.status === 503)) {
      isOfflineHome = true;
    } else {
      throw err;
    }
  }
  if (isStale()) return;
  const hist = Library.history.slice(0, 16);
  const favs = Library.favorites.slice(0, 12);
  const pls = Library.playlists.filter((p) => p.tracks && p.tracks.length);
  const saved = Library.saved.slice(0, 12);
  let dateLine = '';
  try { dateLine = now.toLocaleDateString(intlLocale(), { weekday: 'long', day: 'numeric', month: 'long' }); }
  catch (_e) { dateLine = now.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' }); }
  const shortLang = currentLang().split('-')[0].toUpperCase();
  const themeHref = currentTheme() === 'light' ? '#i-moon' : '#i-sun';
  const showInstall = !!_deferredInstallPrompt;
  const showHomeVol = typeof hasNativeVolume === 'function' && hasNativeVolume();
  const volIc = typeof volumeIconId === 'function' ? volumeIconId(Number(store.get('vol', 100)) || 0, Player.muted) : 'i-volume';
  let html = `<div class="hello-row"><div><div class="greeting">${esc(dateLine)}</div><h1 class="page-title">${esc(greet)}</h1></div><div class="hello-actions"><button type="button" id="home-install-btn" class="pwa-install-btn${showInstall ? '' : ' hidden'}" title="${esc(t('install'))}">${icon('i-download')}<span>${esc(t('install'))}</span></button>${showHomeVol ? `<button type="button" id="home-vol-btn" class="tb-btn${Player.muted ? ' on' : ''}" title="${esc(t('volume'))}"><svg class="ic vol-ic"><use href="#${volIc}"/></svg></button>` : ''}<button type="button" id="home-lang-btn" class="tb-lang-btn" title="${esc(t('choose_language'))}">${icon('i-globe')}<span id="home-lang-code">${esc(shortLang)}</span></button><button type="button" id="home-settings-btn" class="tb-btn" title="${esc(t('settings'))}">${icon('i-settings')}</button><button type="button" id="home-theme-btn" class="tb-btn" title="${esc(t('toggle_theme'))}"><svg class="ic" id="home-theme-ic"><use href="${themeHref}"/></svg></button></div></div>`;
  if (isOfflineHome) {
    html += `<div class="shelf">${emptyHTML(esc(t('offline_banner')), esc(t('no_offline_sub')), { label: esc(t('open_offline')), go: '#/library/offline', ic: 'i-wifi-off' })}</div>`;
  }
  if (hist.length) {
    // Spotify-style: simple track rows (thumbnail + title + artist), no duration
    html += `<div class="shelf recent-shelf"><div class="shelf-title">${esc(t('recently_played'))}</div>
      <div class="track-list">${hist.slice(0, 6).map((s) => trackRowHTML(Object.assign({}, s, { subtitle: s.artist, duration: '' }))).join('')}</div></div>`;
  }
  html += `<div id="mix-slot"></div>`;
  if (hist.length > 6) {
    html += `<div class="shelf"><div class="shelf-title">${esc(t('jump_back_in'))}</div>${carouselHTML(hist
      .slice(6).map((s) => cardHTML(Object.assign({}, s, { type: 'song', subtitle: s.artist }))).join(''))}</div>`;
  }
  if (favs.length) {
    html += `<div class="shelf"><div class="shelf-title">${esc(t('liked_songs'))}</div>
      ${carouselHTML(favs.map((s) => cardHTML(Object.assign({}, s, { type: 'song', subtitle: s.artist }))).join(''))}</div>`;
  }
  if (pls.length) {
    html += `<div class="shelf"><div class="shelf-title">${esc(t('your_playlists'))}</div>
      ${carouselHTML(pls.map((p) => `<div class="card" data-pl="${esc(p.id)}">
        <div class="art">${coverHTML(p.cover || (p.tracks[0] && p.tracks[0].thumbnail))}<div class="play-ov">${icon('i-play')}</div></div>
        <div class="t">${esc(p.name)}</div><div class="s">${esc(tSongs(p.tracks.length))}</div>
      </div>`).join(''))}</div>`;
  }
  if (saved.length) {
    html += `<div class="shelf"><div class="shelf-title">${esc(t('saved'))}</div>
      ${carouselHTML(saved.map(cardHTML).join(''))}</div>`;
  }
  html += d.sections.map(shelfHTML).join('');
  view.innerHTML = html;
  const hInst = $('#home-install-btn', view);
  if (hInst) hInst.addEventListener('click', triggerPwaInstall);
  const hVol = $('#home-vol-btn', view);
  if (hVol) hVol.addEventListener('click', openVolumeModal);
  const hLang = $('#home-lang-btn', view);
  if (hLang) hLang.addEventListener('click', () => openLanguageModal('app'));
  const hSet = $('#home-settings-btn', view);
  if (hSet) hSet.addEventListener('click', () => go('#/settings'));
  const hTheme = $('#home-theme-btn', view);
  if (hTheme) hTheme.addEventListener('click', toggleTheme);
  bindItems(view);
  $$('[data-pl]', view).forEach((el) => el.addEventListener('click', () => go(`#/localpl/${el.dataset.pl}`)));
  if (!isOfflineHome) loadMixForYou(isStale);
}

/* "Mix for you" — personalized-feel shelf built from your listening history (no account needed) */
async function loadMixForYou(isStale = () => false) {
  const hist = Library.history;
  const seeds = [...Library.favorites, ...hist].filter((s) => s.videoId);
  if (!seeds.length) return;
  const slot = $('#mix-slot');
  if (!slot) return;
  try {
    const seed = seeds[Math.floor(Math.random() * Math.min(5, seeds.length))];
    const d = await api(`/api/next?videoId=${encodeURIComponent(seed.videoId)}`);
    if (isStale() || !slot.isConnected) return;
    const items = (d.queue || []).slice(1, 13).map((q) => ({
      type: 'song', videoId: q.videoId, title: q.title, subtitle: q.artist, thumbnail: q.thumbnail,
    }));
    if (!items.length) return;
    slot.innerHTML = shelfHTML({ title: `${t('mix_for_you')} · ${t('based_on')} “${seed.title}”`, items });
    bindItems(slot);
  } catch (_e) {}
}

/* ---- Charts ---- */
async function viewCharts(view, isStale = () => false) {
  view.innerHTML = skeletonHTML;
  const d = await api('/api/charts');
  if (isStale()) return;
  let dateLine = '';
  try { dateLine = new Date().toLocaleDateString(intlLocale(), { weekday: 'long', day: 'numeric', month: 'long' }); }
  catch (_e) { dateLine = new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' }); }
  const secs = d.sections || [];
  let body = '';
  secs.forEach((sec, i) => {
    const items = sec.items || [];
    if (i === 0 && items.length && items.length <= 6 && items.every(isSearchCard)) {
      body += `<div class="shelf"><div class="shelf-title">${esc(sec.title)}</div><div class="chart-grid">${items.map(cardHTML).join('')}</div></div>`;
    } else {
      body += shelfHTML(sec);
    }
  });
  const curReg = currentRegion();
  view.innerHTML = `<div class="hello-row"><div><div class="greeting">${esc(dateLine)}</div><h1 class="page-title">${esc(t('nav_charts'))}</h1></div>
    <div class="charts-actions"><select id="charts-region" class="region-sel" aria-label="${esc(t('region_label'))}">
      ${REGIONS.map((r) => `<option value="${r.code}"${r.code === curReg ? ' selected' : ''}>${esc(r.name)}</option>`).join('')}
    </select></div></div>`
    + (body || emptyHTML(esc(t('no_charts')), esc(t('try_again_moment')), { label: esc(t('retry')), go: '#/charts', ic: 'i-chart' }));
  const regSel = $('#charts-region', view);
  if (regSel) regSel.addEventListener('change', (e) => {
    setRegion(e.target.value);
    viewCharts(view, isStale);
  });
  bindItems(view);
}

/* Spotify browse-tile palette (fallback when YT colors are missing) */
const MOOD_COLORS = ['#1db954','#e13300','#7358ff','#e8115b','#148a08','#dc148c','#bc5900','#8d67ab','#e91429','#1e3264','#537aa1','#af2896','#477d95','#ba5d07','#0d73ec','#8c1932'];

/* ---- Moods ---- */
async function viewMoods(view, isStale = () => false) {
  view.innerHTML = `<div class="page-title">${esc(t('moods_genres'))}</div><div class="loading-note">${esc(t('loading'))}</div>`;
  const d = await api('/api/moods');
  if (isStale()) return;
  view.innerHTML = `<div class="page-title">${esc(t('moods_genres'))}</div>
    <div class="mood-grid">${d.categories.map(moodCardHTML).join('')}</div>`;
  bindMoods(view);
}

/* ---- Podcasts (discover shows by topic) ---- */
async function viewPodcasts(view, isStale = () => false) {
  view.innerHTML = `<div class="page-title">${esc(t('podcasts'))}</div><div class="loading-note">${esc(t('loading'))}</div>`;
  let secs = [];
  try { secs = (await api('/api/podcasts')).sections || []; } catch (_e) {}
  if (isStale()) return;
  const saved = Library.saved.filter((s) => s.type === 'podcast');
  const eps = Library.history.filter((s) => s.podcast).slice(0, 10);
  let body = '';
  if (eps.length) {
    body += `<div class="shelf"><div class="shelf-title">${esc(t('continue_listening'))}</div>
      <div class="track-list">${eps.slice(0, 5).map((s) => trackRowHTML(Object.assign({}, s, { subtitle: s.artist, duration: '' }))).join('')}</div></div>`;
  }
  if (saved.length) {
    body += `<div class="shelf"><div class="shelf-title">${esc(t('your_podcasts'))}</div>${carouselHTML(saved.map(cardHTML).join(''))}</div>`;
  }
  body += secs.map((s) => `<div class="shelf"><div class="shelf-title">${esc(s.title)}</div>${carouselHTML(s.items.map(cardHTML).join(''))}</div>`).join('');
  view.innerHTML = `<div class="hello-row"><div><div class="greeting">${esc(t('podcasts_sub'))}</div><h1 class="page-title">${esc(t('podcasts'))}</h1></div></div>`
    + (body || emptyHTML(esc(t('no_results')), esc(t('check_connection')), { label: esc(t('retry')), go: '#/podcasts', ic: 'i-mic' }));
  bindItems(view);
}

/* ---- Browse (album / playlist / artist / mood) ---- */
async function viewBrowse(view, id, kind, extraParams, isStale = () => false) {
  view.innerHTML = skeletonHTML;
  const d = await api(`/api/browse?id=${encodeURIComponent(id)}${extraParams ? '&params=' + encodeURIComponent(extraParams) : ''}`);
  if (isStale()) return;
  applyTint(id || kind);
  const h = d.header || { title: '', subtitle: '' };
  const kick = kind === 'artist' ? t('artist') : kind === 'album' ? t('album') : kind === 'playlist' ? t('playlist') : kind === 'podcast' ? t('podcast') : t('collection');
  let html = '';
  if (h.title) {
    html += `<div class="detail-head ${kind === 'artist' ? 'artist' : ''}">
      ${safeCover(h.thumbnail) ? `<img src="${esc(h.thumbnail)}" alt="">` : `<div class="detail-ph">${icon('i-note')}</div>`}
      <div class="detail-info"><div class="detail-kicker">${esc(kick)}</div><h1>${esc(h.title)}</h1>
        <div class="sub">${esc([h.strapline, h.subtitle].filter(Boolean).join(' • '))}${h.description ? `<br><span style="font-size:12.5px">${esc(h.description.slice(0, 260))}${h.description.length > 260 ? '…' : ''}</span>` : ''}</div>
        <div class="detail-actions">
          ${d.tracks.length ? `<button class="pill-btn primary play-main" id="br-play" title="${esc(t('play'))}">${icon('i-play')}<span>${esc(t('play'))}</span></button>${kind === 'podcast' ? '' : `<button class="pill-btn" id="br-shuffle">${icon('i-shuffle')}<span>${esc(t('shuffle'))}</span></button>`}` : ''}
          <button class="pill-btn" id="br-save">${icon(Library.isSaved(id) ? 'i-save-f' : 'i-save')}<span>${esc(Library.isSaved(id) ? t('saved') : t('save'))}</span></button>
        </div>
      </div></div>`;
  }
  if (d.tracks.length) {
    const headerArtist = (h.artists && h.artists[0] && h.artists[0].name) || h.strapline || '';
    const headerArtistId = (h.artists && h.artists[0] && h.artists[0].browseId) || '';
    if (kind === 'podcast') {
      html += `<div class="chip-row" id="pod-filter-row" style="margin:12px 0 8px">
        <button type="button" class="chip active" data-pf="all">${esc(t('all'))} (${d.tracks.length})</button>
        <button type="button" class="chip" data-pf="unplayed">${esc(t('podcast_unplayed'))}</button>
      </div>`;
    }
    html += `${trackHeadHTML()}<div class="track-list" id="br-track-list">${d.tracks.map((tr, i) => {
      const fromArr = (tr.artists || []).map((a) => a.name).filter(Boolean).join(', ');
      const artist = tr.artist || fromArr || headerArtist;
      return trackRowHTML(Object.assign({}, tr, {
        tn: i + 1,
        artist,
        subtitle: kind === 'podcast' ? (tr.subtitle || artist) : (artist || tr.subtitle),
        artistBrowseId: tr.artistBrowseId || (tr.artists && tr.artists[0] && tr.artists[0].browseId) || headerArtistId,
        duration: normalizeDuration(tr.duration),
      }));
    }).join('')}</div>`;
  }
  html += (d.sections || []).map(shelfHTML).join('');
  view.innerHTML = html || emptyHTML(esc(t('nothing_here')), esc(t('nothing_here_sub')), { label: esc(t('go_home')), go: '#/home', ic: 'i-note' });
  const toSongs = () => d.tracks.map((tr) => Object.assign({}, songFromItem(tr), { thumbnail: tr.thumbnail || h.thumbnail }));
  bindItems(view, kind !== 'artist' && d.tracks.length ? { queue: toSongs(), name: h.title || '' } : undefined);
  $$('#pod-filter-row .chip', view).forEach((ch) => ch.addEventListener('click', () => {
    $$('#pod-filter-row .chip', view).forEach((x) => x.classList.toggle('active', x === ch));
    const onlyUnplayed = ch.dataset.pf === 'unplayed';
    $$('#br-track-list .track', view).forEach((row) => {
      try {
        const it = JSON.parse(row.dataset.item || '{}');
        row.style.display = onlyUnplayed && Library.isPodDone(it.videoId) ? 'none' : '';
      } catch (_e) {}
    });
  }));
  const bp = $('#br-play');
  if (bp) bp.addEventListener('click', () => { const q = toSongs(); playSong(q[0], q, 0, h.title || ''); });
  const bs = $('#br-shuffle');
  if (bs) bs.addEventListener('click', () => { const q = toSongs().sort(() => Math.random() - 0.5); playSong(q[0], q, 0, h.title || ''); });
  const bsv = $('#br-save');
  if (bsv) bsv.addEventListener('click', () => {
    Library.toggleSaved({
      type: kind === 'artist' ? 'artist' : kind === 'album' ? 'album' : kind === 'podcast' ? 'podcast' : 'playlist',
      browseType: kind, browseId: id,
      title: h.title, subtitle: h.subtitle || '', thumbnail: h.thumbnail,
    });
    bsv.innerHTML = icon(Library.isSaved(id) ? 'i-save-f' : 'i-save') + `<span>${esc(Library.isSaved(id) ? t('saved') : t('save'))}</span>`;
  });
  // playing track highlight handled implicitly on rerender
}
