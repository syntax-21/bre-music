/* Bre Music — Search view, suggestions, recent searches & search/related renderers */

/* ---- Search ---- */
const SEARCH_TYPE_KEY = { song: 'songs', video: 'videos', album: 'albums', artist: 'artists', playlist: 'playlists', podcast: 'podcasts', browse: 'more' };
function pushRecentSearch(q) {
  q = String(q || '').trim();
  if (!q) return;
  const list = [q, ...store.get('srec', []).filter((x) => String(x).toLowerCase() !== q.toLowerCase())].slice(0, 8);
  store.set('srec', list);
}
function removeRecentSearch(q) {
  store.set('srec', store.get('srec', []).filter((x) => x !== q));
}
function isSearchCard(it) {
  const t = it.type || it.browseType;
  return t === 'album' || t === 'playlist' || t === 'artist' || t === 'podcast' || t === 'browse' || (!!it.browseId && !it.videoId);
}
function moodCardHTML(c, i) {
  const raw = String(c.color || '').trim();
  const color = /^#?[0-9a-fA-F]{3,8}$/.test(raw) ? (raw[0] === '#' ? raw : '#' + raw) : MOOD_COLORS[i % MOOD_COLORS.length];
  return `<button type="button" class="mood-card" style="--mc:${esc(color)}" data-b="${esc(c.browseId)}" data-p="${esc(c.params || '')}">${esc(c.title)}</button>`;
}
function bindMoods(root) {
  $$('.mood-card', root).forEach((el) => el.addEventListener('click', () => {
    go(`#/browse/${el.dataset.b}${el.dataset.p ? '?params=' + encodeURIComponent(el.dataset.p) : ''}`);
  }));
}
function topResultHTML(it) {
  const kind = it.type === 'artist' ? 'artist' : '';
  const cta = it.videoId ? t('play') : t('open');
  const ic = it.videoId ? 'i-play' : (it.type === 'artist' ? 'i-search' : 'i-fwd');
  return `<button type="button" class="sr-top ${kind}" data-item='${esc(JSON.stringify(it))}'>
    ${coverHTML(it.thumbnail, 'sr')}
    <div class="sr-meta">
      <div class="sr-kicker">${esc(t('top_result'))}</div>
      <div class="sr-title">${esc(displayTitle(it.title) || it.title)}</div>
      <div class="sr-sub">${esc(it.subtitle || it.artist || '')}</div>
      <span class="pill-btn primary">${icon(ic)}<span>${esc(cta)}</span></span>
    </div>
  </button>`;
}
function searchResultsHTML(sections, filter) {
  if (!sections || !sections.length) {
    return emptyHTML(esc(t('no_results')), esc(t('no_results_sub')), { ic: 'i-search' });
  }
  let html = '';
  const leftover = [];
  for (const sec of sections) {
    if (/^top result$/i.test(sec.title || '') && sec.items && sec.items[0]) {
      html += topResultHTML(sec.items[0]);
      continue;
    }
    leftover.push(...(sec.items || []));
  }
  if (sections.length === 1 && leftover.length && !/^top result$/i.test(sections[0].title || '')) {
    const allCard = leftover.every(isSearchCard);
    const allRow = leftover.every((i) => !isSearchCard(i));
    if (allCard || allRow) {
      const rawTitle = sections[0].title;
      const secTitle = filter === 'episodes' ? t('episodes') : filter === 'podcasts' ? t('podcasts')
        : (!rawTitle || /^results$/i.test(rawTitle)) ? (allRow ? t('songs') : t('more')) : rawTitle;
      html += allRow
        ? `<div class="shelf"><div class="shelf-title">${esc(secTitle)}</div><div class="track-list">${leftover.map((i) => trackRowHTML(i)).join('')}</div></div>`
        : `<div class="shelf"><div class="shelf-title">${esc(secTitle)}</div>${carouselHTML(leftover.map(cardHTML).join(''))}</div>`;
      return html;
    }
  }
  const groups = { song: [], video: [], album: [], artist: [], playlist: [], podcast: [], browse: [] };
  leftover.forEach((it) => {
    let type = it.type || (it.videoId ? 'song' : 'browse');
    if (!groups[type]) type = it.videoId ? 'song' : 'browse';
    groups[type].push(it);
  });
  ['song', 'video', 'album', 'artist', 'playlist', 'podcast', 'browse'].forEach((type) => {
    const items = groups[type];
    if (!items.length) return;
    const title = esc(t(SEARCH_TYPE_KEY[type]));
    html += (type === 'song' || type === 'video')
      ? `<div class="shelf"><div class="shelf-title">${title}</div><div class="track-list">${items.map((i) => trackRowHTML(i)).join('')}</div></div>`
      : `<div class="shelf"><div class="shelf-title">${title}</div>${carouselHTML(items.map(cardHTML).join(''))}</div>`;
  });
  return html || emptyHTML(esc(t('no_results')), esc(t('no_results_sub')), { ic: 'i-search' });
}
function relatedSectionsHTML(sections) {
  return (sections || []).map((sec) => {
    const items = sec.items || [];
    if (!items.length) return '';
    const allSongs = items.every((i) => i.videoId && !isSearchCard(i));
    if (allSongs) {
      return `<div class="shelf"><div class="shelf-title">${esc(sec.title || t('songs'))}</div>
        <div class="track-list">${items.slice(0, 16).map((i) => trackRowHTML(i)).join('')}</div></div>`;
    }
    return `<div class="shelf"><div class="shelf-title">${esc(sec.title || t('more'))}</div>${carouselHTML(items.map(cardHTML).join(''))}</div>`;
  }).join('');
}
function recentSearchHTML() {
  const rec = store.get('srec', []).filter(Boolean).slice(0, 8);
  if (!rec.length) return '';
  return `<div class="shelf-title recent-head"><span>${esc(t('recent_searches'))}</span>
    <button type="button" class="q-clear" id="srec-clear">${esc(t('clear'))}</button></div>
    <div class="recent-row">${rec.map((qq) => `<span class="recent-chip">
      <button type="button" class="recent-go" data-q="${esc(qq)}">${icon('i-clock')}<span>${esc(qq)}</span></button>
      <button type="button" class="recent-x" data-rm="${esc(qq)}" title="${esc(t('remove'))}">${icon('i-x')}</button>
    </span>`).join('')}</div>`;
}
function bindSearchChrome(view, q, filter) {
  const input = $('#search-input');
  const bar = $('.search-bar', view);
  const clearBtn = $('#search-clear');
  const syncClear = () => bar && bar.classList.toggle('has-q', !!(input && input.value.trim()));
  syncClear();
  if (clearBtn) clearBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (input) {
      input.value = '';
      syncClear();
      const sug = $('#suggest');
      if (sug) sug.innerHTML = '';
    }
    if (q) openSearchWithFocus();
    else if (input) {
      input.focus();
      if (window.BreAndroid && typeof window.BreAndroid.showKeyboard === 'function') {
        try { window.BreAndroid.showKeyboard(); } catch (_e) {}
      }
    }
  });
  if (bar && input) {
    bar.addEventListener('click', (e) => {
      if (e.target && e.target.closest('#search-clear, #search-voice')) return;
      input.focus();
      if (window.BreAndroid && typeof window.BreAndroid.showKeyboard === 'function') {
        try { window.BreAndroid.showKeyboard(); } catch (_e) {}
      }
    });
  }
  const voiceBtn = $('#search-voice', view);
  if (voiceBtn && input) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) voiceBtn.style.display = 'none';
    else {
      voiceBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (voiceBtn._rec) {
          try { voiceBtn._rec.stop(); } catch (_e) {}
          return;
        }
        try {
          const rec = new SR();
          rec.lang = intlLocale();
          rec.interimResults = false;
          rec.maxAlternatives = 1;
          voiceBtn._rec = rec;
          voiceBtn.classList.add('listening');
          toast(t('voice_listening'));
          rec.onresult = (ev) => {
            const spoken = ev.results && ev.results[0] && ev.results[0][0] && ev.results[0][0].transcript;
            if (spoken && spoken.trim()) {
              input.value = spoken.trim();
              syncClear();
              submitSearch();
            }
          };
          rec.onerror = () => { toast(t('voice_unsupported')); };
          rec.onend = () => {
            voiceBtn._rec = null;
            voiceBtn.classList.remove('listening');
          };
          rec.start();
        } catch (_e) {
          voiceBtn._rec = null;
          voiceBtn.classList.remove('listening');
          toast(t('voice_unsupported'));
        }
      });
    }
  }
  if (!q && input) {
    input.focus();
    try { input.setSelectionRange((input.value || '').length, (input.value || '').length); } catch (_e) {}
  }
  const submitSearch = () => {
    if (!input || !input.value.trim()) return;
    const term = input.value.trim();
    pushRecentSearch(term);
    input.blur();
    go(`#/search/${encodeURIComponent(term)}${filter && filter !== 'all' ? '?filter=' + filter : ''}`);
  };
  const form = $('#search-form');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      submitSearch();
    });
  }
  let sugT;
  if (input) {
    input.addEventListener('input', () => {
      syncClear();
      clearTimeout(sugT);
      const v = input.value.trim();
      if (!v) { const sugEl = $('#suggest'); if (sugEl) sugEl.innerHTML = ''; return; }
      sugT = setTimeout(async () => {
        try {
          const d = await api(`/api/suggest?q=${encodeURIComponent(v)}`);
          if (!input.isConnected || input.value.trim() !== v) return;
          const sugEl = $('#suggest');
          if (!sugEl) return;
          sugEl.innerHTML = (d.suggestions || []).slice(0, 6).map((s) => `<button type="button">${icon('i-search')}<span>${esc(s)}</span></button>`).join('');
          $$('#suggest button').forEach((b) => b.addEventListener('click', () => {
            const term = b.querySelector('span') ? b.querySelector('span').textContent : b.textContent;
            pushRecentSearch(term);
            go(`#/search/${encodeURIComponent(term)}`);
          }));
        } catch (_e) {}
      }, 220);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { const sugEl = $('#suggest'); if (sugEl) sugEl.innerHTML = ''; input.blur(); return; }
      if ((e.key === 'Enter' || e.keyCode === 13) && input.value.trim()) {
        e.preventDefault();
        submitSearch();
      }
    });
  }
  $$('.search-chips .chip', view).forEach((c) => c.addEventListener('click', () => {
    const f = c.dataset.f;
    const term = (input && input.value.trim()) || q;
    if (!term) return;
    go(`#/search/${encodeURIComponent(term)}${f !== 'all' ? '?filter=' + f : ''}`);
  }));
  $$('.recent-go', view).forEach((b) => b.addEventListener('click', () => go(`#/search/${encodeURIComponent(b.dataset.q)}`)));
  $$('.recent-x', view).forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    removeRecentSearch(b.dataset.rm);
    const chip = b.closest('.recent-chip');
    if (chip) chip.remove();
    if (!$('.recent-chip', view)) {
      const head = $('.recent-head', view);
      const row = $('.recent-row', view);
      if (head) head.remove();
      if (row) row.remove();
    }
  }));
  const clr = $('#srec-clear');
  if (clr) clr.addEventListener('click', () => { store.set('srec', []); viewSearch(view, '', filter); });
}
async function viewSearch(view, q = '', filter = null, isStale = () => false) {
  const filters = ['all', 'songs', 'videos', 'albums', 'artists', 'playlists', 'podcasts', 'episodes'];
  const hist = !q ? Library.history.slice(0, 6) : [];
  view.innerHTML = `
    ${q ? '' : `<div class="page-title">${esc(t('nav_search'))}</div>`}
    <form id="search-form" class="search-bar${q ? ' has-q' : ''}" action="javascript:void(0)">${icon('i-search', 'ic search-ic')}<input id="search-input" type="search" inputmode="search" enterkeyhint="search" placeholder="${esc(t('search_placeholder'))}" value="${esc(q)}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"><button type="button" class="search-voice" id="search-voice" title="${esc(t('voice_search'))}">${icon('i-mic')}</button><button type="button" class="search-clear" id="search-clear" title="${esc(t('clear'))}">${icon('i-x')}</button></form>
    <div class="suggest" id="suggest"></div>
    ${q ? `<div class="search-chips">${filters.map((f) => `<button type="button" class="chip ${((filter || 'all') === f) ? 'active' : ''}" data-f="${f}">${esc(t(f))}</button>`).join('')}</div>` : recentSearchHTML()}
    <div id="search-results">${q
      ? `<div class="loading-note">${esc(t('searching'))}</div>`
      : `${hist.length ? `<div class="shelf"><div class="shelf-title">${esc(t('recently_played'))}</div><div class="track-list">${hist.map((s) => trackRowHTML(Object.assign({}, s, { subtitle: s.artist }))).join('')}</div></div>` : ''}<div id="browse-all"><div class="shelf-title">${esc(t('browse_all'))}</div><div class="mood-grid" id="browse-grid"><div class="loading-note">${esc(t('loading'))}</div></div></div>`}</div>`;
  bindSearchChrome(view, q, filter);
  if (!q) bindItems($('#search-results'));
  if (!q) {
    try {
      const d = await api('/api/moods');
      if (isStale()) return;
      const grid = $('#browse-grid');
      if (grid) {
        grid.innerHTML = (d.categories || []).map(moodCardHTML).join('');
        bindMoods(grid);
      }
    } catch (_e) {
      if (isStale()) return;
      const grid = $('#browse-grid');
      if (grid) grid.innerHTML = emptyHTML(esc(t('could_not_load_moods')), esc(t('check_connection')), { label: esc(t('retry')), go: '#/search', ic: 'i-search' });
    }
    return;
  }
  try {
    const d = await api(`/api/search?q=${encodeURIComponent(q)}${filter && filter !== 'all' ? '&filter=' + filter : ''}`);
    if (isStale()) return;
    pushRecentSearch(q);
    const sug = $('#suggest');
    if (sug) sug.innerHTML = '';
    const res = $('#search-results');
    if (res) {
      res.innerHTML = searchResultsHTML(d.sections || [], filter);
      bindItems(res);
    }
  } catch (e) {
    if (isStale()) return;
    const res = $('#search-results');
    if (res) res.innerHTML = emptyHTML(esc(t('search_failed')), esc(e.message || t('try_again_moment')), { label: esc(t('retry')), go: `#/search/${encodeURIComponent(q)}`, ic: 'i-search' });
  }
}
