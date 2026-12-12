/* Bre Music — SPA router, navigation & sidebar library rail */

/* ================= router / views ================= */
const NAV = [
  { id: 'home', label: 'Home', icon: 'i-home-o', iconActive: 'i-home', hash: '#/home' },
  { id: 'search', label: 'Search', icon: 'i-search', iconActive: 'i-search', hash: '#/search' },
  { id: 'charts', label: 'Charts', icon: 'i-chart', iconActive: 'i-chart', hash: '#/charts' },
  { id: 'podcasts', label: 'Podcasts', icon: 'i-mic', iconActive: 'i-mic', hash: '#/podcasts' },
  { id: 'library', label: 'Your Library', icon: 'i-library', iconActive: 'i-library', hash: '#/library' },
];
function openSearchWithFocus() {
  if (window.innerWidth <= 860 && !$('#nowplaying').classList.contains('hidden')) {
    closeNowPlaying();
  }
  const view = $('#view');
  const existing = $('#search-input');
  if ((location.hash || '').startsWith('#/search') && existing) {
    existing.focus();
    try { existing.setSelectionRange(existing.value.length, existing.value.length); } catch (_e) {}
    if (window.BreAndroid && typeof window.BreAndroid.showKeyboard === 'function') {
      try { window.BreAndroid.showKeyboard(); } catch (_e) {}
    }
    return;
  }
  // Render synchronously inside the user tap gesture so mobile browsers & WebView open the soft keyboard.
  const myRoute = ++_routeId;
  const isStale = () => myRoute !== _routeId;
  if (history.pushState) history.pushState(null, '', '#/search');
  else location.hash = '#/search';
  window.scrollTo(0, 0);
  $('#main').scrollTop = 0;
  applyTint('search');
  setActiveNav('search');
  viewSearch(view, '', null, isStale);
  const inp = $('#search-input');
  if (inp) {
    inp.focus();
    try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (_e) {}
    if (window.BreAndroid && typeof window.BreAndroid.showKeyboard === 'function') {
      try { window.BreAndroid.showKeyboard(); } catch (_e) {}
    }
  }
}
function renderNav() {
  const navBtn = (n) => `<button type="button" class="nav-item" data-id="${n.id}" data-ic="${n.icon}" data-ica="${n.iconActive}" data-hash="${n.hash}"><svg class="ic"><use href="#${n.icon}"/></svg><span>${esc(t('nav_' + n.id))}</span></button>`;
  const html = NAV.map(navBtn).join('');
  // desktop sidebar: only Home + Search + Charts (Spotify layout); library lives in its own box
  $('#nav-desktop').innerHTML = NAV.filter((n) => ['home', 'search', 'charts', 'podcasts'].includes(n.id)).map(navBtn).join('');
  $('#nav-mobile').innerHTML = html;
  $$('#nav-desktop .nav-item, #nav-mobile .nav-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.closest('#nav-mobile') && !$('#nowplaying').classList.contains('hidden')) {
        closeNowPlaying();
      }
      if (btn.dataset.id === 'search') openSearchWithFocus();
      else location.hash = btn.dataset.hash;
    });
  });
  renderSidebarLibrary();
}
function setActiveNav(id) {
  document.body.classList.toggle('on-search', id === 'search');
  $$('.nav-item').forEach((el) => {
    const active = el.dataset.id === id;
    el.classList.toggle('active', active);
    const use = el.querySelector('use');
    if (use) use.setAttribute('href', '#' + (active ? el.dataset.ica : el.dataset.ic));
  });
}

/* ---- Your Library sidebar (Spotify left rail) ---- */
const LIB_FILTERS = [
  ['all', 'all'],
  ['playlist', 'playlists'],
  ['artist', 'artists'],
  ['album', 'albums'],
];
function libFilter() { return store.get('lib_filter', 'all'); }
function libSort() { return store.get('lib_sort', 'recents'); } // 'recents' | 'az'
/* Build a unified, filterable, sortable list of everything in the library rail. */
function collectLibraryRows() {
  const rows = [];
  const favs = Library.favorites;
  if (favs.length) {
    rows.push({
      kind: 'playlist', name: t('liked_songs'), _order: Infinity, // Liked Songs pinned to top on Recents
      html: `<button class="lib-row" data-nav="#/library/favorites">
        <span class="lib-ph liked-ph">${icon('i-heart-f')}</span>
        <span class="lr-meta"><span class="lr-t">${esc(t('liked_songs'))}</span><br><span class="lr-s">${esc(t('playlist'))} · ${esc(tSongs(favs.length))}</span></span>
      </button>`,
    });
  }
  Library.playlists.forEach((p, i) => rows.push({
    kind: 'playlist', name: p.name, _order: Library.playlists.length - i,
    html: `<button class="lib-row" data-nav="#/localpl/${p.id}">
      ${coverHTML(p.cover || (p.tracks[0] && p.tracks[0].thumbnail), 'lib')}
      <span class="lr-meta"><span class="lr-t">${esc(p.name)}</span><br><span class="lr-s">${esc(t('playlist'))} · ${esc(tSongs(p.tracks.length))}</span></span>
    </button>`,
  }));
  Library.saved.forEach((it, i) => rows.push({
    kind: it.type === 'artist' ? 'artist' : it.type === 'album' ? 'album' : 'playlist',
    name: it.title || '', _order: Library.saved.length - i,
    html: `<button class="lib-row ${it.type === 'artist' ? 'round' : ''}" data-item='${esc(JSON.stringify(it))}'>
      ${coverHTML(it.thumbnail, 'lib')}
      <span class="lr-meta"><span class="lr-t">${esc(it.title)}</span><br><span class="lr-s">${esc(it.type === 'artist' ? t('artist') : it.type === 'album' ? t('album') : it.type === 'podcast' ? t('podcast') : t('playlist'))}</span></span>
    </button>`,
  }));
  return rows;
}
function renderSidebarLibrary() {
  const el = $('#lib-list');
  if (!el) return;
  const filter = libFilter();
  const sort = libSort();
  let rows = collectLibraryRows();
  const total = rows.length;
  if (filter !== 'all') rows = rows.filter((r) => r.kind === filter);
  if (sort === 'az') rows.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  else rows.sort((a, b) => b._order - a._order); // recents: newest first, Liked Songs pinned

  // controls: filter chips + sort toggle (only when there is something to show)
  let controls = '';
  if (total) {
    controls = `<div class="lib-controls">
      <div class="lib-chips">${LIB_FILTERS.map(([id, key]) =>
        `<button type="button" class="lib-chip ${filter === id ? 'active' : ''}" data-lf="${id}">${esc(t(key))}</button>`).join('')}</div>
      <button type="button" class="lib-sort" id="lib-sort">${esc(sort === 'az' ? t('az') : t('recents'))}</button>
    </div>`;
  }

  let listHtml = rows.map((r) => r.html).join('');
  if (!total) {
    listHtml = `<div class="lib-empty"><b>${esc(t('lib_empty_title'))}</b><br>${esc(t('lib_empty_sub'))}</div>`;
  } else if (!rows.length) {
    listHtml = `<div class="lib-empty">${esc(t('lib_no_items'))}</div>`;
  }
  el.innerHTML = controls + `<div class="lib-scroll">${listHtml}</div>`;

  $$('[data-lf]', el).forEach((b) => b.addEventListener('click', () => {
    store.set('lib_filter', b.dataset.lf === libFilter() && b.dataset.lf !== 'all' ? 'all' : b.dataset.lf);
    renderSidebarLibrary();
  }));
  const sortBtn = $('#lib-sort', el);
  if (sortBtn) sortBtn.addEventListener('click', () => {
    store.set('lib_sort', libSort() === 'az' ? 'recents' : 'az');
    renderSidebarLibrary();
  });
  $$('[data-nav]', el).forEach((b) => b.addEventListener('click', () => go(b.dataset.nav)));
  $$('[data-item]', el).forEach((b) => b.addEventListener('click', () => {
    try { openItem(JSON.parse(b.dataset.item)); } catch (_e) {}
  }));
}
const go = (hash) => { location.hash = hash; };

let _routeId = 0;
async function route() {
  const myRoute = ++_routeId;
  const isStale = () => myRoute !== _routeId;
  const rawHash = location.hash || '#/home';
  const cleanHash = rawHash.startsWith('#/') ? rawHash.slice(2) : rawHash.replace(/^#\/?/, '');
  const [path, qs] = cleanHash.split('?');
  const parts = path.split('/');
  const view = $('#view');
  const params = new URLSearchParams(qs || '');
  window.scrollTo(0, 0);
  $('#main').scrollTop = 0;
  view.classList.remove('view-enter');
  void view.offsetWidth;
  applyTint(parts[0] || 'home');

  try {
    if (parts[0] === '' || parts[0] === 'home') { setActiveNav('home'); await viewHome(view, isStale); }
    else if (parts[0] === 'search') { setActiveNav('search'); await viewSearch(view, decodeURIComponent(parts[1] || ''), params.get('filter'), isStale); }
    else if (parts[0] === 'charts') { setActiveNav('charts'); await viewCharts(view, isStale); }
    else if (parts[0] === 'podcasts') { setActiveNav('podcasts'); await viewPodcasts(view, isStale); }
    else if (parts[0] === 'stats') { setActiveNav('library'); viewStats(view); }
    else if (parts[0] === 'moods') { setActiveNav('moods'); await viewMoods(view, isStale); }
    else if (parts[0] === 'library') { setActiveNav('library'); await viewLibrary(view, parts[1] || 'playlists', isStale); }
    else if (parts[0] === 'album' || parts[0] === 'playlist' || parts[0] === 'artist' || parts[0] === 'browse' || parts[0] === 'podcast') {
      setActiveNav(parts[0] === 'podcast' ? 'podcasts' : '');
      await viewBrowse(view, parts[1], parts[0], params.get('params'), isStale);
    }
    else if (parts[0] === 'localpl') { setActiveNav('library'); viewLocalPlaylist(view, parts[1]); }
    else if (parts[0] === 'sharepl' && parts[1]) { setActiveNav('library'); viewSharedPlaylist(view, parts[1]); }
    else if (parts[0] === 'settings') { setActiveNav(''); await viewSettings(view, isStale); }
    else if (parts[0] === 'room' && parts[1]) {
      setActiveNav('home');
      await viewHome(view, isStale);
      if (!isStale() && typeof RoomSync !== 'undefined') RoomSync.joinFromRoute(parts[1]);
    }
    else if (parts[0] === 'song' && parts[1]) { setActiveNav('home'); await viewHome(view, isStale); if (!isStale()) openSharedSong(parts[1]); }
    else {
      view.innerHTML = emptyHTML(esc(t('page_not_found')), esc(t('page_not_found_sub')), { label: esc(t('go_home')), go: '#/home', ic: 'i-search' });
      bindEmptyCtas(view);
    }
  } catch (e) {
    if (isStale()) return;
    if (navigator.onLine === false || (e && e.status === 503)) {
      view.innerHTML = emptyHTML(esc(t('offline_banner')), esc(t('no_offline_sub')), { label: esc(t('open_offline')), go: '#/library/offline', ic: 'i-wifi-off' });
    } else {
      view.innerHTML = emptyHTML(esc(t('failed_to_load')), esc(e.message || t('try_again_moment')), { label: esc(t('retry')), act: 'reload', ic: 'i-note' });
    }
    bindEmptyCtas(view);
  }
  if (!isStale()) view.classList.add('view-enter');
}
window.addEventListener('hashchange', route);

const skeletonHTML = `<div class="page-title">&nbsp;</div>` + Array(3).fill(`
  <div class="shelf"><div class="skeleton" style="width:180px;height:22px;margin-bottom:12px"></div>
  <div class="carousel">${Array(6).fill('<div><div class="skeleton" style="width:160px;height:160px"></div></div>').join('')}</div></div>`).join('');
