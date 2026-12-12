/* Bre Music — Now Playing UI, queue/related lists, card/track rendering helpers & cover accent extraction */

/* ================= now playing UI ================= */
function renderNowPlaying() {
  const mini = Player.current;
  const np = Player.pending || Player.current;
  if (mini) {
    $('#mini-art').src = safeCover(mini.thumbnail) || coverPlaceholder();
    const mt = $('#mini-title');
    const ma = $('#mini-artist');
    const title = displayTitle(mini.title) || mini.title || '';
    mt.textContent = title;
    mt.title = title;
    const artist = mini.artist || mini.subtitle || '';
    ma.textContent = artist;
    ma.title = artist;
    ma.classList.toggle('linkish', !!(songArtistBrowseId(mini) || artist.trim()));
    coverAccent(mini.thumbnail || ''); // tint the player bar from the playing track's art
  } else {
    coverAccent('');
  }
  if (!np) return;
  $('#np-art').src = safeCover(np.thumbnail) || coverPlaceholder();
  $('#np-title').textContent = np.title;
  const artEl = $('#np-artist');
  artEl.textContent = np.artist || np.subtitle || '';
  artEl.classList.toggle('linkish', !!(songArtistBrowseId(np) || (np.artist || '').trim()));
  const npBg = safeCover(np.thumbnail);
  $('#np-bg').style.backgroundImage = npBg ? `url("${npBg}")` : 'none';
  npAccent(np.thumbnail || ''); // tint the Now Playing screen from the displayed track
  syncFloatWidget();
  syncDrivingMode();
}
function updateLikeButtons() {
  const mini = Player.current;
  const np = Player.pending || Player.current;
  const miniLiked = mini && Library.isFav(mini.videoId);
  const npLiked = np && Library.isFav(np.videoId);
  $('#mini-like').innerHTML = icon(miniLiked ? 'i-heart-f' : 'i-heart-o');
  $('#mini-like').classList.toggle('liked', !!miniLiked);
  $('#np-like').innerHTML = icon(npLiked ? 'i-heart-f' : 'i-heart-o') + `<span>${esc(npLiked ? t('favorited') : t('favorite'))}</span>`;
  $('#np-like').classList.toggle('liked', !!npLiked);
  syncDrivingMode();
  renderSidebarLibrary();
  if (typeof syncWidgetExtra === 'function') syncWidgetExtra();
}
function renderSideQueue() {
  const el = $('#side-queue');
  const clr = $('#side-q-clear');
  if (!el) return;
  const n = userQueueCount();
  if (clr) clr.classList.toggle('hidden', n === 0);
  if (!Player.current) {
    el.innerHTML = `<div class="sq-empty">${esc(t('queue_empty_idle'))}</div>`;
    return;
  }
  const upcoming = [];
  Player.queue.forEach((q, i) => { if (i > Player.index) upcoming.push({ q, i }); });
  const user = upcoming.filter((x) => x.q._user);
  const rest = upcoming.filter((x) => !x.q._user);
  const now = Player.current;
  let html = `<div class="sq-sec">${esc(t('now_playing'))}</div>
    <button type="button" class="sq-row now" data-qi="${Player.index}">
      ${coverHTML(now.thumbnail, 'sq')}
      <span class="sq-meta"><span class="sq-t">${esc(now.title)}</span><br><span class="sq-s">${esc(now.artist || now.subtitle || '')}</span></span>
    </button>`;
  if (user.length) {
    html += `<div class="sq-sec">${esc(t('your_queue'))} · ${user.length}</div>`;
    html += user.map(({ q, i }, n) => `<button type="button" class="sq-row" data-qi="${i}">
      <span class="sq-n">${n + 1}</span>
      ${coverHTML(q.thumbnail, 'sq')}
      <span class="sq-meta"><span class="sq-t">${esc(q.title)}</span><br><span class="sq-s">${esc(q.artist || q.subtitle || '')}</span></span>
    </button>`).join('');
  }
  if (rest.length) {
    const restLabel = Player.context ? `${t('playing_from')} ${Player.context}` : t('from_radio');
    html += `<div class="sq-sec">${esc(restLabel)} · ${rest.length}</div>`;
    html += rest.slice(0, 12).map(({ q, i }) => `<button type="button" class="sq-row" data-qi="${i}">
      ${coverHTML(q.thumbnail, 'sq')}
      <span class="sq-meta"><span class="sq-t">${esc(q.title)}</span><br><span class="sq-s">${esc(q.artist || q.subtitle || '')}</span></span>
    </button>`).join('');
  }
  if (!user.length && !rest.length) {
    html += `<div class="sq-empty">${esc(t('queue_empty_hint'))}</div>`;
  }
  el.innerHTML = html;
  $$('.sq-row', el).forEach((b) => b.addEventListener('click', () => {
    const idx = Number(b.dataset.qi);
    if (!Number.isFinite(idx) || idx < 0) return;
    if (idx === Player.index) {
      openNowPlaying();
      switchNPTab('player');
      return;
    }
    Player.index = idx;
    startCurrent();
  }));
}
function updateQueueTab() {
  const n = userQueueCount();
  const qLbl = t('tab_queue');
  $$('.np-tab').forEach((tab) => {
    if (tab.dataset.nptab !== 'queue') return;
    const ic = tab.querySelector('svg');
    tab.innerHTML = (ic ? ic.outerHTML : icon('i-queue')) + `<span>${esc(n ? `${qLbl} · ${n}` : qLbl)}</span>`;
  });
  [$('#mini-queue'), $('#mini-queue-m')].forEach((b) => {
    if (!b) return;
    b.classList.toggle('has-q', n > 0);
    b.title = n ? `${qLbl} · ${n}` : qLbl;
  });
}
function renderQueue() {
  updateQueueTab();
  renderSideQueue();
  persistQueue();
  const el = $('#queue-list');
  if (!el) return;
  if (!Player.queue.length) {
    el.innerHTML = `<div class="q-empty">
      <div class="q-empty-title">${esc(t('queue_empty_title'))}</div>
      <div class="q-empty-s">${esc(t('queue_empty_sub'))}</div>
    </div>`;
    persistQueue();
    return;
  }
  const upcoming = [];
  Player.queue.forEach((q, i) => { if (i > Player.index) upcoming.push({ q, i }); });
  const user = upcoming.filter((x) => x.q._user);
  const radio = upcoming.filter((x) => !x.q._user);
  const now = Player.current;
  let html = '';
  if (Player.context) {
    html += `<div class="q-context">${esc(t('playing_from'))} <b>${esc(Player.context)}</b></div>`;
  } else {
    html += `<div class="q-note">${esc(Player.autoplay ? t('queue_note_autoplay_on') : t('queue_note_autoplay_off'))}</div>`;
  }
  if (now) {
    const onlineCount = Player.queue.filter((x) => x && x.videoId && !x._offlineId).length;
    html += `<div class="q-head q-head-row"><span>${esc(t('now_playing'))}</span>${onlineCount ? `<button type="button" class="q-clear" id="q-save-pl">${esc(t('save_queue_playlist'))}</button>` : ''}</div>${trackRowHTML(Object.assign({}, now, { qi: Player.index }), true)}`;
  }
  if (user.length) {
    html += `<div class="q-head q-head-row"><span>${esc(t('your_queue'))} · ${user.length}</span><button type="button" class="q-clear" id="q-clear">${esc(t('clear'))}</button></div>`;
    html += user.map(({ q, i }, n) => {
      const up = n === 0 ? ' disabled' : '';
      const dn = n === user.length - 1 ? ' disabled' : '';
      return trackRowHTML(Object.assign({}, q, { qi: i, qn: n + 1 }), false,
        `<button class="tbtn btn-qup" data-qi="${i}" title="${esc(t('move_up'))}"${up}>${icon('i-chev-up')}</button>` +
        `<button class="tbtn btn-qdn" data-qi="${i}" title="${esc(t('move_down'))}"${dn}>${icon('i-chev-down')}</button>` +
        `<button class="tbtn btn-qrm" data-qi="${i}" title="${esc(t('remove_from_queue'))}">${icon('i-x')}</button>`);
    }).join('');
  } else if (!radio.length) {
    html += `<div class="q-head">${esc(t('your_queue'))}</div><div class="q-hint">${esc(t('queue_nothing_yet'))}</div>`;
  }
  if (radio.length) {
    const nextLabel = Player.context ? `${t('playing_from')} ${Player.context}` : t('from_radio');
    html += `<div class="q-head">${esc(nextLabel)} · ${radio.length}</div>`;
    html += radio.map(({ q, i }) => trackRowHTML(Object.assign({}, q, { qi: i, qRadio: !Player.context }), false)).join('');
  }
  el.innerHTML = html;
  $$('.track', el).forEach((row) => {
    let it;
    try { it = JSON.parse(row.dataset.item); } catch (_e) { return; }
    row.addEventListener('click', (e) => {
      if (e.target.closest('.tbtn')) return;
      const idx = Number(row.dataset.qi);
      if (Number.isFinite(idx) && idx >= 0) { Player.index = idx; startCurrent(); }
    });
    const favBtn = $('.btn-fav', row);
    if (favBtn) favBtn.addEventListener('click', (e) => { e.stopPropagation(); Library.toggleFav(songFromItem(it)); favBtn.innerHTML = icon(Library.isFav(it.videoId) ? 'i-heart-f' : 'i-heart-o'); });
    const addBtn = $('.btn-addpl', row);
    if (addBtn) addBtn.addEventListener('click', (e) => { e.stopPropagation(); openAddToPlaylist(songFromItem(it)); });
    const qBtn = $('.btn-queue', row);
    if (qBtn) qBtn.addEventListener('click', (e) => { e.stopPropagation(); queueSong(songFromItem(it)); });
    const dlBtn = $('.btn-dl', row);
    if (dlBtn) dlBtn.addEventListener('click', (e) => { e.stopPropagation(); downloadSong(songFromItem(it)); });
    const moreBtn = $('.btn-more', row);
    if (moreBtn) moreBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const qi = Number(row.dataset.qi);
      openSongMenu(songFromItem(it), { qi: Number.isFinite(qi) ? qi : undefined });
    });
  });
  $$('.btn-qrm', el).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); removeQueued(Number(b.dataset.qi)); }));
  $$('.btn-qup', el).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); moveQueued(Number(b.dataset.qi), -1); }));
  $$('.btn-qdn', el).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); moveQueued(Number(b.dataset.qi), 1); }));
  const saveQBtn = $('#q-save-pl', el);
  if (saveQBtn) saveQBtn.addEventListener('click', () => {
    const label = Player.context ? `${Player.context} (Queue)` : `Queue ${new Date().toLocaleDateString(intlLocale())}`;
    const pl = Library.saveQueueAsPlaylist(label, Player.queue);
    if (pl) {
      toast(`${t('save_to_playlist')}: ${pl.name}`);
      renderSidebarLibrary();
    }
  });
  if (window.matchMedia('(min-width: 861px)').matches) {
    $$('.track.q-user', el).forEach((row) => {
      row.draggable = true;
      row.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', row.dataset.qi);
        e.dataTransfer.effectAllowed = 'move';
        row.classList.add('dragging');
      });
      row.addEventListener('dragend', () => row.classList.remove('dragging'));
      row.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; row.classList.add('drag-over'); });
      row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
      row.addEventListener('drop', (e) => {
        e.preventDefault();
        row.classList.remove('drag-over');
        const from = Number(e.dataTransfer.getData('text/plain'));
        const to = Number(row.dataset.qi);
        if (!Number.isFinite(from) || !Number.isFinite(to) || from === to) return;
        if (from <= Player.index || to <= Player.index) return;
        if (!Player.queue[from] || !Player.queue[from]._user || !Player.queue[to] || !Player.queue[to]._user) return;
        const [item] = Player.queue.splice(from, 1);
        Player.queue.splice(to, 0, item);
        renderQueue();
      });
    });
  }
  const clr = $('#q-clear', el);
  if (clr) clr.addEventListener('click', clearUserQueue);
  persistQueue();
}
async function loadRelated(force = false) {
  const el = $('#related-list');
  if (!el) return;
  const song = Player.current;
  if (!song) { el.innerHTML = `<div class="loading-note">${esc(t('play_song_first'))}</div>`; return; }
  if (song.podcast) { el.innerHTML = `<div class=\"loading-note\">${esc(t('podcast_no_related'))}</div>`; return; }
  if (Player._relatedLoaded && !force) return;
  Player._relatedLoaded = true;
  el.innerHTML = `<div class="loading-note">${esc(t('loading'))}</div>`;

  const vid = song.videoId;
  const sameSong = () => Player.current && Player.current.videoId === vid;

  for (let i = 0; i < 16 && !Player.relatedBrowseId && sameSong(); i++) {
    await new Promise((r) => setTimeout(r, 300));
    if (!Player._queueFetching && i >= 3 && !Player.relatedBrowseId) break;
  }
  if (!sameSong()) { Player._relatedLoaded = false; return; }

  const renderFail = () => {
    Player._relatedLoaded = false;
    el.innerHTML = `<div class="loading-note">${esc(t('related_failed'))}<br><br>
      <button class="pill-btn" id="related-retry">${icon('i-repeat')}<span>${esc(t('try_again'))}</span></button></div>`;
    const rb = $('#related-retry', el);
    if (rb) rb.addEventListener('click', () => loadRelated(true));
  };

  const paint = (html) => {
    if (!sameSong()) { Player._relatedLoaded = false; return false; }
    el.innerHTML = html;
    bindItems(el);
    return true;
  };

  if (Player.relatedBrowseId) {
    try {
      const d = await api(`/api/related?browseId=${encodeURIComponent(Player.relatedBrowseId)}`);
      if (d.sections && d.sections.length) {
        paint(relatedSectionsHTML(d.sections));
        return;
      }
    } catch (_e) {}
  }
  if (!sameSong()) { Player._relatedLoaded = false; return; }

  try {
    const d = await api(`/api/next?videoId=${encodeURIComponent(vid)}`);
    if (!sameSong()) { Player._relatedLoaded = false; return; }
    if (d.relatedBrowseId) Player.relatedBrowseId = d.relatedBrowseId;
    if (Player.relatedBrowseId) {
      try {
        const rel = await api(`/api/related?browseId=${encodeURIComponent(Player.relatedBrowseId)}`);
        if (rel.sections && rel.sections.length) {
          paint(relatedSectionsHTML(rel.sections));
          return;
        }
      } catch (_e) {}
    }
    const items = (d.queue || [])
      .filter((q) => q.videoId && q.videoId !== vid)
      .slice(0, 25)
      .map((q) => ({ type: 'song', videoId: q.videoId, title: q.title, subtitle: q.artist, thumbnail: q.thumbnail, duration: q.duration, artists: q.artists }));
    if (items.length) {
      paint(shelfHTML({ title: t('similar_songs'), items, list: true }));
      return;
    }
  } catch (_e) {}
  if (sameSong()) renderFail();
}

/* ================= rendering helpers ================= */
function looksLikePlays(s) {
  return /pemutaran|plays|ditonton|views|x ditonton/i.test(String(s || ''));
}
function normalizeDuration(s) {
  const t = String(s || '').trim();
  if (/^\d{1,2}(\.\d{2}){1,2}$/.test(t)) return t.replace(/\./g, ':');
  return t;
}
function displayTitle(t) {
  const raw = String(t || '').trim();
  if (!raw) return '';
  const cleaned = raw
    .replace(/\s*[\(\[]\s*official\s*(hd\s*)?(4k\s*)?(music\s*)?(lyric(s)?\s*)?(audio|video|visualizer|mv)[^\)\]]*[\)\]]/gi, '')
    .replace(/\s*[\(\[]\s*(official\s*)?(hd\s*)?(music\s*)?(lyric(s)?\s*)?(audio|video|visualizer|mv)[^\)\]]*[\)\]]/gi, '')
    .replace(/\s*[\(\[]\s*(official\s*)?(4k|hd|hq|8d(?:\s*audio)?|1080p|720p)\s*[\)\]]/gi, '')
    .replace(/\s*-\s*(official|lyric(s)?|audio|video|visualizer|topic).*$/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned || raw;
}
function normalizeSong(s) {
  if (!s) return s;
  return Object.assign({}, s, { title: displayTitle(s.title) });
}
function extractArtistFromSubtitle(sub) {
  if (!sub) return '';
  for (const part of String(sub).split(/\s*[•·]\s*/)) {
    const clean = part.replace(/\s*-\s*topic$/i, '').trim();
    if (!clean || looksLikePlays(clean) || LYRIC_ARTIST_NOISE_RE.test(clean)) continue;
    return clean;
  }
  return '';
}
function songFromItem(it) {
  const rawArtists = Array.isArray(it.artists) ? it.artists : [];
  const artists = rawArtists.filter((a) => a && a.name && (!a.browseId || !String(a.browseId).startsWith('MPRE')));
  const artistBrowseId = it.artistBrowseId || (artists[0] && artists[0].browseId) || '';
  const fromArr = artists.map((a) => a.name).filter(Boolean).join(', ');
  const fromItArtist = it.artist ? (extractArtistFromSubtitle(it.artist) || it.artist) : '';
  const artist = fromArr || fromItArtist || extractArtistFromSubtitle(it.subtitle);
  const baseSong = {
    videoId: it.videoId, title: it.title,
    artist,
    artists: artists.length ? artists : undefined,
    artistBrowseId,
    thumbnail: it.thumbnail, duration: normalizeDuration(it.duration), playlistId: it.playlistId,
  };
  if (it.podcast) baseSong.podcast = true;
  return normalizeSong(baseSong);
}
const COVER_PH_DARK = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#242424"/><path fill="#6a6a6a" d="M32 24v26.6a7 7 0 1 0 4 6.4V32h14V24H32z"/></svg>'
);
const COVER_PH_LIGHT = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#e8e8e8"/><path fill="#8a8a8a" d="M32 24v26.6a7 7 0 1 0 4 6.4V32h14V24H32z"/></svg>'
);
function safeCover(src) {
  const u = String(src || '').trim();
  if (!u || u === 'undefined' || u === 'null' || u === 'about:blank') return '';
  if (/["'()\\\r\n]/.test(u)) return '';
  if (/^https?:\/\/\S+$/i.test(u)) return u;
  if (/^data:image\/(?:png|jpe?g|webp|gif|svg\+xml)[;,]/i.test(u)) return u;
  return '';
}
function coverHTML(src, kind = '') {
  const u = safeCover(src);
  if (!u) return `<div class="art-ph${kind ? ' art-ph-' + kind : ''}">${icon('i-note')}</div>`;
  return `<img loading="lazy" src="${esc(u)}" alt="">`;
}
function cardHTML(it) {
  const cls = it.type === 'artist' ? 'card artist' : 'card';
  return `<div class="${cls}" data-item='${esc(JSON.stringify(it))}'>
    <div class="art">${coverHTML(it.thumbnail)}<div class="play-ov">${icon(it.type === 'podcast' ? 'i-fwd' : 'i-play')}</div></div>
    <div class="t">${esc(it.title)}</div><div class="s">${esc(it.subtitle || '')}</div>
  </div>`;
}
function trackRowHTML(it, playing = false, extraBtn = '') {
  const qi = it.qi != null ? ` data-qi="${it.qi}"` : '';
  const pl = it.plId ? ` data-pl="${esc(it.plId)}" data-pi="${it.plIndex}"` : '';
  const qn = it.qn ? `<span class="q-num">${it.qn}</span>` : '';
  const tn = it.tn != null
    ? `<span class="t-num"><span class="t-num-n">${it.tn}</span><span class="t-num-play" aria-hidden="true">${icon('i-play')}</span></span>`
    : '';
  const cls = `track${playing ? ' playing' : ''}${it.qRadio ? ' q-radio' : ''}${it.qn ? ' q-user' : ''}${it.plId ? ' pl-track' : ''}`;
  const doneBadge = it.podcast && Library.isPodDone(it.videoId)
    ? `<span class="pod-done-badge">${esc(t('podcast_played'))}</span>`
    : '';
  return `<div class="${cls}"${qi}${pl} data-item='${esc(JSON.stringify(it))}'>
    <span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>
    ${tn}${qn}
    ${coverHTML(it.thumbnail, 'track')}
    <div class="tmeta"><div class="tt">${esc(displayTitle(it.title))}${doneBadge}</div><div class="ts">${esc(it.podcast && it.subtitle ? it.subtitle : (it.artist || it.subtitle || ''))}</div></div>
    <span class="tdur">${it.duration ? esc(it.duration) : ''}</span>
    <button class="tbtn btn-fav" title="${esc(t('favorite'))}">${icon(Library.isFav(it.videoId) ? 'i-heart-f' : 'i-heart-o')}</button>
    <button class="tbtn btn-queue" title="${esc(t('add_queue'))}">${icon('i-queue')}</button>
    <button class="tbtn btn-addpl" title="${esc(t('add_to_playlist'))}">${icon('i-plus')}</button>
    ${ENABLE_MP3_DOWNLOAD ? `<button class="tbtn btn-dl" title="${esc(t('download'))}">${icon('i-download')}</button>` : ''}
    <button class="tbtn btn-more" title="${esc(t('more'))}">${icon('i-more')}</button>
    ${extraBtn}
  </div>`;
}
function trackHeadHTML() {
  return `<div class="track-head" aria-hidden="true"><span class="th-n">#</span><span class="th-t">${esc(t('col_title'))}</span><span class="th-d">${esc(t('col_time'))}</span></div>`;
}
function quickCardHTML(it) {
  return `<button class="quick-card" data-item='${esc(JSON.stringify(it))}'>
    ${coverHTML(it.thumbnail, 'quick')}
    <span class="qc-t">${esc(it.title)}</span>
    <span class="play-ov">${icon('i-play')}</span>
  </button>`;
}
function carouselHTML(inner) {
  return `<div class="carousel-wrap">
    <button type="button" class="car-btn car-prev" aria-label="Scroll left">${icon('i-back')}</button>
    <div class="carousel">${inner}</div>
    <button type="button" class="car-btn car-next" aria-label="Scroll right">${icon('i-fwd')}</button>
  </div>`;
}
function emptyHTML(title, sub, opts = {}) {
  const ic = opts.ic || 'i-note';
  const cta = opts.label
    ? `<button type="button" class="pill-btn primary empty-cta"${opts.go ? ` data-go="${esc(opts.go)}"` : ''}${opts.act ? ` data-act="${esc(opts.act)}"` : ''}>${opts.label}</button>`
    : '';
  return `<div class="empty-block">
    <div class="empty-ic">${icon(ic)}</div>
    <div class="empty-title">${title}</div>
    <div class="empty-s">${sub}</div>
    ${cta}
  </div>`;
}
function likedCardHTML() {
  const n = Library.favorites.length;
  return `<div class="card liked-card" data-nav="#/library/favorites">
    <div class="art liked-cover">${icon('i-heart-f', 'ic liked-heart')}<div class="play-ov">${icon('i-play')}</div></div>
    <div class="t">${esc(t('liked_songs'))}</div>
    <div class="s">${esc(tSongs(n))}</div>
  </div>`;
}
/* Shared Spotify-style detail header (big gradient cover, huge title, actions).
   opts: { kicker, title, subtitle, cover, gradient ('liked'|'playlist'|''), actions } */
function detailHeadHTML(opts) {
  const { kicker = '', title = '', subtitle = '', cover = '', gradient = '', actions = '' } = opts || {};
  let coverHtml;
  if (safeCover(cover)) {
    coverHtml = `<img src="${esc(cover)}" alt="">`;
  } else if (gradient === 'liked') {
    coverHtml = `<div class="detail-ph liked">${icon('i-heart-f')}</div>`;
  } else {
    coverHtml = `<div class="detail-ph">${icon('i-note')}</div>`;
  }
  return `<div class="detail-head">
    ${coverHtml}
    <div class="detail-info">
      <div class="detail-kicker">${esc(kicker)}</div>
      <h1>${esc(title)}</h1>
      <div class="sub">${esc(subtitle)}</div>
      <div class="detail-actions">${actions}</div>
    </div>
  </div>`;
}
function shelfHTML(sec) {
  if (sec.list) {
    return `<div class="shelf"><div class="shelf-title">${esc(sec.title)}</div>
      <div class="track-list">${sec.items.map((i) => (i.videoId ? trackRowHTML(i) : cardHTML(i))).join('')}</div></div>`;
  }
  return `<div class="shelf"><div class="shelf-title">${esc(sec.title)}</div>
    ${carouselHTML(sec.items.map(cardHTML).join(''))}</div>`;
}
function bindCarousels(root) {
  $$('.carousel-wrap', root).forEach((wrap) => {
    const sc = $('.carousel', wrap);
    const prev = $('.car-prev', wrap);
    const next = $('.car-next', wrap);
    if (!sc || !prev || !next) return;
    const step = () => Math.max(200, Math.floor(sc.clientWidth * 0.82));
    const sync = () => {
      const max = sc.scrollWidth - sc.clientWidth - 6;
      prev.classList.toggle('off', sc.scrollLeft <= 6);
      next.classList.toggle('off', sc.scrollLeft >= max);
    };
    prev.addEventListener('click', (e) => { e.stopPropagation(); sc.scrollBy({ left: -step(), behavior: 'smooth' }); });
    next.addEventListener('click', (e) => { e.stopPropagation(); sc.scrollBy({ left: step(), behavior: 'smooth' }); });
    sc.addEventListener('scroll', sync, { passive: true });
    requestAnimationFrame(sync);
  });
}
function bindEmptyCtas(root) {
  $$('.empty-cta', root).forEach((b) => {
    b.addEventListener('click', () => {
      if (b.dataset.act === 'newpl') openCreatePlaylist();
      else if (b.dataset.act === 'reload') location.reload();
      else if (b.dataset.go) go(b.dataset.go);
    });
  });
}
/* Play a song from inside a collection (playlist / liked songs / album): the queue becomes the
   collection itself, so Next, Previous and Shuffle never leave it. */
function openSongInList(list, idx, name) {
  const song = list[idx];
  if (!song || !song.videoId) return;
  const same = Player.current && Player.current.videoId === song.videoId && Player.context === name && !Player.cued;
  if (same) {
    Player.pending = null;
    renderNowPlaying();
    updateLikeButtons();
    renderPlayButtons();
  } else {
    playSong(song, list, idx, name);
  }
  openNowPlaying();
  switchNPTab('player');
}
/* ctx = { queue: Song[], name: string } — optional; rows of the first .track-list play inside that queue. */
function bindItems(root, ctx) {
  $$('.card, .quick-card, .sr-top', root).forEach((el) => {
    el.addEventListener('click', () => {
      try { openItem(JSON.parse(el.dataset.item)); } catch (_e) {}
    });
  });
  const listEl = ctx && Array.isArray(ctx.queue) && ctx.queue.length
    ? (root.classList && root.classList.contains('track-list') ? root : $('.track-list', root))
    : null;
  const listRows = listEl ? $$('.track', listEl) : [];
  $$('.track', root).forEach((el) => {
    let it;
    try { it = JSON.parse(el.dataset.item); } catch (_e) { return; }
    const listIdx = listRows.indexOf(el);
    el.addEventListener('click', (e) => {
      if (e.target.closest('.tbtn')) return;
      if (it.browseId && (it.type === 'album' || it.type === 'playlist' || it.type === 'artist' || it.type === 'podcast')) openItem(it);
      else if (it.videoId && listIdx >= 0 && ctx.queue[listIdx] && ctx.queue[listIdx].videoId === it.videoId) openSongInList(ctx.queue, listIdx, ctx.name || '');
      else if (it.videoId) openSongNowPlaying(songFromItem(it));
      else openItem(it);
    });
    const favBtn = $('.btn-fav', el);
    if (favBtn) favBtn.addEventListener('click', (e) => { e.stopPropagation(); Library.toggleFav(songFromItem(it)); favBtn.innerHTML = icon(Library.isFav(it.videoId) ? 'i-heart-f' : 'i-heart-o'); });
    const addBtn = $('.btn-addpl', el);
    if (addBtn) addBtn.addEventListener('click', (e) => { e.stopPropagation(); openAddToPlaylist(songFromItem(it)); });
    const qBtn = $('.btn-queue', el);
    if (qBtn) qBtn.addEventListener('click', (e) => { e.stopPropagation(); queueSong(songFromItem(it)); });
    const dlBtn = $('.btn-dl', el);
    if (dlBtn) dlBtn.addEventListener('click', (e) => { e.stopPropagation(); downloadSong(songFromItem(it)); });
    const moreBtn = $('.btn-more', el);
    if (moreBtn) moreBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openSongMenu(songFromItem(it), {
        plId: it.plId || el.dataset.pl,
        plIndex: it.plIndex != null ? it.plIndex : (el.dataset.pi !== undefined && el.dataset.pi !== '' ? Number(el.dataset.pi) : undefined),
      });
    });
  });
  bindCarousels(root);
  bindEmptyCtas(root);
  if (typeof bindTrackSwipe === 'function') bindTrackSwipe(root);
}
function openItem(it) {
  if (!it) return;
  const kind = it.browseType || it.type;
  const isPage = it.browseId && (kind === 'album' || kind === 'playlist' || kind === 'artist' || kind === 'browse' || kind === 'podcast');
  if (isPage) {
    closeNowPlaying();
    if (kind === 'podcast') return go(`#/podcast/${it.browseId}`);
    if (kind === 'artist') return go(`#/artist/${it.browseId}`);
    if (kind === 'album') return go(`#/album/${it.browseId}`);
    return go(`#/playlist/${it.browseId}${it.params ? '?params=' + encodeURIComponent(it.params) : ''}`);
  }
  if (it.watchPlaylist && it.playlistId) {
    closeNowPlaying();
    return go(`#/playlist/${String(it.playlistId).startsWith('VL') ? it.playlistId : 'VL' + it.playlistId}`);
  }
  if (it.videoId) return openSongNowPlaying(songFromItem(it));
  if (it.playlistId) {
    closeNowPlaying();
    return go(`#/playlist/${String(it.playlistId).startsWith('VL') ? it.playlistId : 'VL' + it.playlistId}`);
  }
}
function songDurLabel(s) {
  return (s && s.duration) ? String(s.duration) : '0:00';
}
function resetNpSeek(s) {
  const dur = songDurLabel(s);
  const range = $('#np-range'); if (range) range.value = 0;
  const nc = $('#np-cur'); if (nc) nc.textContent = '0:00';
  const nd = $('#np-dur'); if (nd) nd.textContent = dur;
  const lp = $('#np-lyric-preview'); if (lp) lp.textContent = '';
}
function openSongNowPlaying(song) {
  if (!song || !song.videoId) return;
  const same = Player.current && Player.current.videoId === song.videoId;
  // Picking a song plays it immediately (no preview-then-press-Play step).
  if (same) {
    Player.pending = null;
    renderNowPlaying();
    updateLikeButtons();
    renderPlayButtons();
  } else {
    playSong(song);
  }
  openNowPlaying();
  switchNPTab('player');
}

function switchNPTab(name) {
  $$('.np-tab').forEach((t) => t.classList.toggle('active', t.dataset.nptab === name));
  $$('.np-pane').forEach((p) => p.classList.toggle('active', p.id === 'np-' + name));
  if (typeof syncVideoOverlay === 'function') syncVideoOverlay();
  if (name === 'related') loadRelated();
  if (name === 'lyrics') { lastLyricIdx = -2; updateLyricsTransButton(); if (typeof updateLyricsRomanButton === 'function') updateLyricsRomanButton(); }
  if (name === 'queue') renderQueue();
}

/* collapse / expand the desktop sidebar (Spotify). A dedicated button in the
   library header toggles it; the "Your Library" title navigates to the page. */
function setSidebarCollapsed(on) {
  document.body.classList.toggle('lib-collapsed', !!on);
  store.set('lib_collapsed', !!on);
  const c = $('#lib-collapse');
  if (c) c.title = on ? t('expand_library') : t('collapse_library');
  const titleBtn = $('#lib-title-btn');
  if (titleBtn) titleBtn.title = on ? t('expand_library') : t('open_library');
}

/* ---- player-bar accent from the current cover (Spotify-style) ----
   Reads the dominant colour of the cover and tints the player bar with it.
   The cover is loaded through /api/thumb so the canvas isn't CORS-tainted. */
let _tintSrc = '';
const _tintCache = new Map();
/* Extract a cover's dominant colour and write it to a CSS var.
   Two independent targets:
   --player-accent : the player bar (follows the PLAYING track)
   --np-accent     : the Now Playing screen (follows the DISPLAYED track, incl. preview) */
const _tintState = {
  '--player-accent': { src: '' },
  '--np-accent': { src: '' },
};
let _lastPlayerAccentRgb = null;
function setAccentVar(name, rgb) {
  const root = document.documentElement;
  if (!rgb) root.style.removeProperty(name);
  else root.style.setProperty(name, `${rgb[0]}, ${rgb[1]}, ${rgb[2]}`);
  if (name === '--player-accent' && rgb) {
    _lastPlayerAccentRgb = rgb;
    if (typeof currentAccent === 'function' && currentAccent() === 'dynamic' && typeof applyDynamicAccentFromRgb === 'function') {
      applyDynamicAccentFromRgb(rgb);
    }
  }
}
function coverAccentVar(name, url) {
  const st = _tintState[name];
  if (!url) { setAccentVar(name, null); st.src = ''; return; }
  if (url === st.src) return; // already applied for this cover
  st.src = url;
  if (_tintCache.has(url)) { setAccentVar(name, _tintCache.get(url)); return; }
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    if (url !== st.src) return; // a newer cover took over
    try {
      const n = 16; // tiny sample grid — fast and smooths out noise
      const c = document.createElement('canvas');
      c.width = n; c.height = n;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, n, n);
      const data = ctx.getImageData(0, 0, n, n).data;
      let r = 0, g = 0, b = 0, count = 0;
      for (let i = 0; i < data.length; i += 4) {
        const pr = data[i], pg = data[i + 1], pb = data[i + 2], pa = data[i + 3];
        if (pa < 125) continue;
        const max = Math.max(pr, pg, pb), min = Math.min(pr, pg, pb);
        // skip near-black, near-white, and greys so we pick an actual colour
        if (max < 24 || min > 232 || max - min < 12) continue;
        r += pr; g += pg; b += pb; count++;
      }
      let rgb;
      if (count) rgb = [Math.round(r / count), Math.round(g / count), Math.round(b / count)];
      else rgb = [80, 80, 80]; // fallback neutral when the art is flat/mono
      _tintCache.set(url, rgb);
      if (url === st.src) setAccentVar(name, rgb);
    } catch (_e) { setAccentVar(name, null); }
  };
  img.onerror = () => { if (url === st.src) setAccentVar(name, null); };
  img.src = '/api/thumb?url=' + encodeURIComponent(url);
}
// player bar: follows the playing track
function coverAccent(url) { coverAccentVar('--player-accent', url); }
// Now Playing screen: follows the displayed track (preview-aware)
function npAccent(url) { coverAccentVar('--np-accent', url); }
