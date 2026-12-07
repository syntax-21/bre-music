/* Bre Music - backend proxy for YouTube Music InnerTube API + LRCLIB lyrics */
const express = require('express');
const path = require('path');
const crypto = require('crypto');

const app = express();
app.use(express.json({ limit: '512kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const YTM = 'https://music.youtube.com/youtubei/v1';
const CONTEXT = {
  client: {
    clientName: 'WEB_REMIX',
    clientVersion: '1.20240101.00.00',
    hl: 'id',
    gl: 'ID',
  },
};
const HEADERS = {
  'Content-Type': 'application/json',
  Origin: 'https://music.youtube.com',
  Referer: 'https://music.youtube.com/',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
};

function sanitizeLang(raw, fallback = 'id') {
  const s = String(raw || '').trim();
  return /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,4})?$/.test(s) ? s : fallback;
}

// YouTube Music InnerTube rejects unsupported hl codes (e.g. jw, su) with HTTP 400.
// Map known regional/legacy codes to supported YTM hl and auto-fallback on 400/404.
const YTM_HL_MAP = { jw: 'id', su: 'id', tl: 'fil', he: 'iw', no: 'nb' };
const _ytmUnsupportedHl = new Set();

function resolveYtmHl(hl) {
  const raw = sanitizeLang(hl, 'id');
  const mapped = YTM_HL_MAP[raw] || raw;
  return _ytmUnsupportedHl.has(mapped) ? 'id' : mapped;
}

async function yt(endpoint, body = {}, query = '', hl = 'id') {
  const lang = resolveYtmHl(hl);
  const run = async (useHl) => {
    const ctx = useHl === CONTEXT.client.hl
      ? CONTEXT
      : { client: { ...CONTEXT.client, hl: useHl } };
    return fetch(`${YTM}/${endpoint}?prettyPrint=false${query}`, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify({ context: ctx, ...body }),
    });
  };
  let res = await run(lang);
  if (!res.ok && lang !== 'id' && (res.status === 400 || res.status === 404)) {
    _ytmUnsupportedHl.add(lang);
    res = await run('id');
  }
  if (!res.ok && lang !== 'en' && (res.status === 400 || res.status === 404)) {
    res = await run('en');
  }
  if (!res.ok) throw new Error(`YTM ${endpoint} -> ${res.status}`);
  return res.json();
}

async function localizeItemTitles(items, targetHl) {
  if (!Array.isArray(items) || !items.length) return items;
  const raw = sanitizeLang(targetHl, 'id');
  const effective = resolveYtmHl(raw);
  // Only translate shelf/category titles when YTM had to fall back to a different language
  // (e.g. jw/su -> id), not for simple code aliases like tl->fil, he->iw, no->nb.
  const aliasOnly = (raw === 'tl' && effective === 'fil')
    || (raw === 'he' && effective === 'iw')
    || (raw === 'no' && effective === 'nb');
  if (raw === effective || aliasOnly) return items;
  const idxs = [];
  const titles = [];
  items.forEach((it, i) => {
    if (it && typeof it.title === 'string' && it.title.trim()) {
      idxs.push(i);
      titles.push(it.title.trim());
    }
  });
  if (!titles.length) return items;
  try {
    const tr = await translateBatch(titles, raw, effective);
    if (Array.isArray(tr) && tr.length === titles.length) {
      return items.map((it, i) => {
        const pos = idxs.indexOf(i);
        return pos >= 0 && tr[pos] ? { ...it, title: tr[pos] } : it;
      });
    }
  } catch {}
  return items;
}

/* ---------------- deep helpers ---------------- */
function findAll(obj, key, out = []) {
  if (!obj || typeof obj !== 'object') return out;
  if (Array.isArray(obj)) {
    for (const v of obj) findAll(v, key, out);
    return out;
  }
  for (const k of Object.keys(obj)) {
    if (k === key) out.push(obj[k]);
    findAll(obj[k], key, out);
  }
  return out;
}
const findFirst = (obj, key) => findAll(obj, key)[0];

const text = (o) =>
  o && o.runs ? o.runs.map((r) => r.text).join('') : (o && o.simpleText) || '';

function normalizeDuration(s) {
  const t = String(s || '').trim();
  if (/^\d{1,2}(\.\d{2}){1,2}$/.test(t)) return t.replace(/\./g, ':');
  return t;
}

function runsInfo(o) {
  // extract artists/albums with browseIds from runs
  const out = [];
  if (!o || !o.runs) return out;
  for (const r of o.runs) {
    const be = r.navigationEndpoint && r.navigationEndpoint.browseEndpoint;
    if (be) out.push({ name: r.text, browseId: be.browseId });
  }
  return out;
}

function thumbs(o) {
  const t = findAll(o, 'thumbnails')
    .flat()
    .filter((x) => x && x.url);
  if (!t.length) return null;
  const best = t.reduce((a, b) => ((b.width || 0) >= (a.width || 0) ? b : a));
  return upscale(best.url);
}
function upscale(url) {
  if (!url) return url;
  if (url.includes('googleusercontent.com')) return url.replace(/=w\d+-h\d+.*$/, '=w544-h544-l90-rj');
  return url;
}

function endpointInfo(nav) {
  if (!nav) return {};
  const we = nav.watchEndpoint;
  const be = nav.browseEndpoint;
  const wpe = nav.watchPlaylistEndpoint;
  if (we) return { videoId: we.videoId, playlistId: we.playlistId };
  if (wpe) return { playlistId: wpe.playlistId, watchPlaylist: true };
  if (be) {
    const id = be.browseId;
    let type = 'browse';
    if (id.startsWith('MPRE')) type = 'album';
    else if (id.startsWith('UC') || id.startsWith('MPLA')) type = 'artist';
    else if (id.startsWith('VL') || id.startsWith('PL') || id.startsWith('RDCLAK')) type = 'playlist';
    else if (id.startsWith('MPSP')) type = 'podcast';
    return { browseId: id, browseType: type };
  }
  return {};
}

/* ---------------- item parsers ---------------- */
function parseTwoRow(r) {
  const nav = r.navigationEndpoint || {};
  let info = endpointInfo(nav);
  // title may browse to album/playlist even if overlay is a watchEndpoint
  if (!info.browseId && r.title && r.title.runs) {
    const tNav = r.title.runs[0] && r.title.runs[0].navigationEndpoint;
    const extra = endpointInfo(tNav || {});
    if (extra.browseId) info = { ...info, ...extra };
  }
  let type = 'song';
  if (info.browseType === 'album' || info.browseType === 'playlist' || info.browseType === 'artist' || info.browseType === 'podcast') type = info.browseType;
  else if (info.videoId) type = 'song';
  else if (info.playlistId || info.watchPlaylist) type = 'playlist';
  const subRuns = runsInfo(r.subtitle);
  const artists = subRuns.filter((e) => !e.browseId.startsWith('MPRE'));
  const album = subRuns.find((e) => e.browseId.startsWith('MPRE')) || null;
  const item = {
    type,
    title: text(r.title),
    subtitle: text(r.subtitle),
    thumbnail: thumbs(r.thumbnailRenderer),
    artists,
    album,
    ...info,
  };
  // circle thumbnails => artist
  if (r.thumbnailRenderer && findFirst(r, 'musicThumbnailRenderer')) {
    const style = findFirst(r, 'musicThumbnailRenderer').thumbnailCrop;
    if (style === 'MUSIC_THUMBNAIL_CROP_CIRCLE') item.type = 'artist';
  }
  return item;
}

function parseListItem(r) {
  const cols = (r.flexColumns || []).map((c) =>
    c.musicResponsiveListItemFlexColumnRenderer ? c.musicResponsiveListItemFlexColumnRenderer.text : null
  );
  const title = cols[0] ? text(cols[0]) : '';
  const subtitle = cols
    .slice(1)
    .map((c) => text(c))
    .filter(Boolean)
    .join(' • ');
  let videoId = null;
  if (r.playlistItemData) videoId = r.playlistItemData.videoId;
  if (!videoId && cols[0] && cols[0].runs) {
    const we = cols[0].runs[0] && cols[0].runs[0].navigationEndpoint && cols[0].runs[0].navigationEndpoint.watchEndpoint;
    if (we) videoId = we.videoId;
  }
  if (!videoId) {
    const we = findFirst(r.overlay || {}, 'watchEndpoint');
    if (we) videoId = we.videoId;
  }
  const navInfo = endpointInfo(r.navigationEndpoint);
  const artists = [];
  const albums = [];
  for (const c of cols.slice(1)) {
    for (const e of runsInfo(c)) {
      if (e.browseId.startsWith('MPRE')) albums.push(e);
      else artists.push(e);
    }
  }
  let type = videoId ? 'song' : navInfo.browseType || 'song';
  const item = {
    type,
    title,
    subtitle,
    videoId,
    thumbnail: thumbs(r.thumbnail),
    artists,
    album: albums[0] || null,
    ...navInfo,
  };
  // duration from fixed column
  const fixed = findFirst(r, 'musicResponsiveListItemFixedColumnRenderer');
  if (fixed) item.duration = normalizeDuration(text(fixed.text));
  if (videoId && findFirst(r, 'musicVideoType') === 'MUSIC_VIDEO_TYPE_PODCAST_EPISODE') {
    item.podcast = true;
    // subtitle looks like "5 h lalu • Show name" — the show is the "artist"
    const parts = subtitle.split(/\s*[\u2022\u00b7]\s*/).filter(Boolean);
    if (parts.length > 1) item.artist = parts[parts.length - 1];
  }
  return item;
}

/* Podcast episode row (YouTube Music "multi row" list item) */
function parseMultiRow(r) {
  const we = findFirst(r.onTap || {}, 'watchEndpoint') || findFirst(r.overlay || {}, 'watchEndpoint');
  if (!we || !we.videoId) return null;
  const pp = r.playbackProgress && r.playbackProgress.musicPlaybackProgressRenderer;
  const duration = pp && pp.durationText ? text(pp.durationText).replace(/^[\s\u2022]+/, '').trim() : '';
  return {
    type: 'song',
    podcast: true,
    videoId: we.videoId,
    playlistId: we.playlistId,
    title: text(r.title),
    subtitle: text(r.subtitle),
    description: text(r.description).slice(0, 400),
    thumbnail: thumbs(r.thumbnail),
    duration,
  };
}

function parseSections(contents) {
  const sections = [];
  for (const s of contents || []) {
    const car = s.musicCarouselShelfRenderer;
    const shelf = s.musicShelfRenderer;
    if (car) {
      const header = findFirst(car.header || {}, 'title');
      const items = (car.contents || [])
        .map((c) =>
          c.musicTwoRowItemRenderer
            ? parseTwoRow(c.musicTwoRowItemRenderer)
            : c.musicResponsiveListItemRenderer
            ? parseListItem(c.musicResponsiveListItemRenderer)
            : null
        )
        .filter((x) => x && x.title);
      if (items.length) sections.push({ title: text(header), items });
    } else if (shelf) {
      const items = (shelf.contents || [])
        .map((c) => (c.musicResponsiveListItemRenderer ? parseListItem(c.musicResponsiveListItemRenderer) : null))
        .filter((x) => x && x.title);
      if (items.length) sections.push({ title: text(shelf.title), items, list: true });
    }
  }
  return sections;
}

/* ---------------- continuation helpers ----------------
   Works with both the modern InnerTube format (continuationItemRenderer ->
   continuationEndpoint.continuationCommand.token, response carries an
   appendContinuationItemsAction/continuationItems) and the legacy
   nextContinuationData / sectionListContinuation format. */
function continuationCommandToken(item) {
  return item
    && item.continuationEndpoint
    && item.continuationEndpoint.continuationCommand
    && item.continuationEndpoint.continuationCommand.token;
}
function continuationToken(d) {
  // modern: prefer the continuation that belongs to the sectionList (loads the
  // next page of shelves) over one nested inside a single shelf.
  const sl = findFirst(d, 'sectionListRenderer');
  if (sl && Array.isArray(sl.contents)) {
    for (const item of sl.contents) {
      const cir = item && item.continuationItemRenderer;
      const t = continuationCommandToken(cir);
      if (t) return t;
    }
  }
  for (const item of findAll(d, 'continuationItemRenderer')) {
    const t = continuationCommandToken(item);
    if (t) return t;
  }
  // legacy
  const legacy = findFirst(d, 'nextContinuationData');
  if (legacy && legacy.continuation) return legacy.continuation;
  return null;
}
function continuationContents(d) {
  // modern: appendContinuationItemsAction.continuationItems (or any continuationItems)
  const append = findFirst(d, 'appendContinuationItemsAction');
  if (append && Array.isArray(append.continuationItems)) return append.continuationItems;
  // legacy: sectionListContinuation.contents
  const legacy = findFirst(d, 'sectionListContinuation');
  if (legacy && Array.isArray(legacy.contents)) return legacy.contents;
  // fallback: any continuationItems array present
  const anyItems = findFirst(d, 'continuationItems');
  if (Array.isArray(anyItems)) return anyItems;
  return [];
}

/* ---------------- routes ---------------- */
const cache = new Map();
function cached(key, ttlMs, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < ttlMs) return Promise.resolve(hit.v);
  return fn().then((v) => {
    cache.set(key, { v, t: Date.now() });
    return v;
  });
}

app.get('/api/home', async (req, res) => {
  try {
    const hl = sanitizeLang(req.query.hl, 'id');
    const data = await cached(`home_${hl}`, 10 * 60 * 1000, async () => {
      let d = await yt('browse', { browseId: 'FEmusic_home' }, '', hl);
      let sections = [];
      let sl = findFirst(d, 'sectionListRenderer');
      if (sl) sections = parseSections(sl.contents);
      // fetch a few continuations for more shelves.
      // The token must be sent in the POST body (`{ continuation: <token> }`),
      // not the query string. Support both the modern InnerTube format
      // (continuationItemRenderer -> continuationEndpoint.continuationCommand.token
      // with an appendContinuationItemsAction response) and the legacy
      // nextContinuationData / sectionListContinuation format.
      let token = continuationToken(d) ||
        (sl && sl.continuations && sl.continuations[0] && sl.continuations[0].nextContinuationData
          && sl.continuations[0].nextContinuationData.continuation);
      let n = 0;
      while (token && n < 3) {
        const d2 = await yt('browse', { continuation: token }, '', hl);
        const added = continuationContents(d2);
        if (!added.length) break;
        sections = sections.concat(parseSections(added));
        token = continuationToken(d2);
        n++;
      }
      sections = await localizeItemTitles(sections, hl);
      return { sections };
    });
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/charts', async (req, res) => {
  try {
    const hl = sanitizeLang(req.query.hl, 'id');
    const data = await cached(`charts_${hl}`, 30 * 60 * 1000, async () => {
      const d = await yt('browse', { browseId: 'FEmusic_charts' }, '', hl);
      const sl = findFirst(d, 'sectionListRenderer');
      const sections = await localizeItemTitles(sl ? parseSections(sl.contents) : [], hl);
      return { sections };
    });
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/* SponsorBlock segments (skip non-music parts) */
app.get('/api/sponsorblock', async (req, res) => {
  try {
    const vid = String(req.query.videoId || '');
    const cats = encodeURIComponent(JSON.stringify(['sponsor', 'selfpromo', 'interaction', 'intro', 'outro', 'music_offtopic']));
    const r = await fetch(`https://sponsor.ajay.app/api/skipSegments?videoID=${encodeURIComponent(vid)}&categories=${cats}`);
    if (r.status === 404) return res.json({ segments: [] });
    if (!r.ok) return res.json({ segments: [] });
    const arr = await r.json();
    const segments = (Array.isArray(arr) ? arr : [])
      // skip-type only, and only community-trusted segments (SponsorBlock
      // recommends ignoring segments with negative votes unless locked)
      .filter((s) => s && s.actionType === 'skip' && Array.isArray(s.segment))
      .filter((s) => s.locked === 1 || s.locked === true || typeof s.votes !== 'number' || s.votes >= 0)
      .map((s) => ({ category: s.category, start: Number(s.segment[0]), end: Number(s.segment[1]) }))
      // valid, sane ranges only
      .filter((s) => Number.isFinite(s.start) && Number.isFinite(s.end) && s.end > s.start && s.start >= 0)
      .sort((a, b) => a.start - b.start);
    res.json({ segments });
  } catch {
    res.json({ segments: [] });
  }
});

app.get('/api/moods', async (req, res) => {
  try {
    const hl = sanitizeLang(req.query.hl, 'id');
    const data = await cached(`moods_${hl}`, 60 * 60 * 1000, async () => {
      const d = await yt('browse', { browseId: 'FEmusic_moods_and_genres' }, '', hl);
      const cats = findAll(d, 'musicNavigationButtonRenderer').map((b) => ({
        title: text(b.buttonText),
        color: b.solid ? '#' + (b.solid.leftStripeColor >>> 0).toString(16).padStart(8, '0').slice(2) : null,
        browseId: b.clickCommand && b.clickCommand.browseEndpoint && b.clickCommand.browseEndpoint.browseId,
        params: b.clickCommand && b.clickCommand.browseEndpoint && b.clickCommand.browseEndpoint.params,
      }));
      const categories = await localizeItemTitles(cats.filter((c) => c.browseId), hl);
      return { categories };
    });
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

const SEARCH_PARAMS = {
  songs: 'EgWKAQIIAWoMEA4QChADEAQQCRAF',
  videos: 'EgWKAQIQAWoMEA4QChADEAQQCRAF',
  albums: 'EgWKAQIYAWoMEA4QChADEAQQCRAF',
  artists: 'EgWKAQIgAWoMEA4QChADEAQQCRAF',
  playlists: 'EgeKAQQoAEABagwQDhAKEAMQBBAJEAU=',
  podcasts: 'EgWKAQJQAWoMEA4QChADEAQQCRAF',
  episodes: 'EgWKAQJIAWoMEA4QChADEAQQCRAF',
};

app.get('/api/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) return res.json({ sections: [] });
    const filter = req.query.filter;
    const hl = sanitizeLang(req.query.hl, 'id');
    const body = { query: q };
    if (filter && SEARCH_PARAMS[filter]) body.params = SEARCH_PARAMS[filter];
    const d = await yt('search', body, '', hl);
    const sections = [];
    const shelves = findAll(d, 'musicShelfRenderer');
    for (const shelf of shelves) {
      const items = (shelf.contents || [])
        .map((c) => (c.musicResponsiveListItemRenderer ? parseListItem(c.musicResponsiveListItemRenderer) : null))
        .filter((x) => x && x.title);
      if (items.length) sections.push({ title: text(shelf.title), items });
    }
    // Newer general-search layout: flat itemSectionRenderers, one item each
    if (!sections.length) {
      const flat = [];
      const seen = new Set();
      for (const sec of findAll(d, 'itemSectionRenderer')) {
        for (const c of sec.contents || []) {
          if (!c.musicResponsiveListItemRenderer) continue;
          const it = parseListItem(c.musicResponsiveListItemRenderer);
          const key = it.videoId || it.browseId || it.title;
          if (it.title && !seen.has(key)) { seen.add(key); flat.push(it); }
        }
      }
      if (flat.length) sections.push({ title: 'Results', items: flat });
    }
    const top = findFirst(d, 'musicCardShelfRenderer');
    if (top) {
      const info = endpointInfo(findFirst(top.title || {}, 'navigationEndpoint') || (top.title.runs && top.title.runs[0].navigationEndpoint));
      const topRuns = runsInfo(top.subtitle);
      const topArtists = topRuns.filter((e) => !e.browseId.startsWith('MPRE'));
      const topAlbum = topRuns.find((e) => e.browseId.startsWith('MPRE')) || null;
      sections.unshift({
        title: 'Top result',
        items: [
          {
            type: info.videoId ? 'song' : info.browseType || 'song',
            title: text(top.title),
            subtitle: text(top.subtitle),
            thumbnail: thumbs(top.thumbnail),
            artists: topArtists,
            album: topAlbum,
            ...info,
          },
        ],
      });
    }
    res.json({ sections });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/suggest', async (req, res) => {
  try {
    const hl = sanitizeLang(req.query.hl, 'id');
    const d = await yt('music/get_search_suggestions', { input: req.query.q || '' }, '', hl);
    const sugg = findAll(d, 'searchSuggestionRenderer').map((s) => text(s.suggestion));
    res.json({ suggestions: sugg });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/* queue / radio for a song */
app.get('/api/next', async (req, res) => {
  try {
    const hl = sanitizeLang(req.query.hl, 'id');
    const body = { isAudioOnly: true, tunerSettingValue: 'AUTOMIX_SETTING_NORMAL' };
    if (req.query.videoId) {
      body.videoId = req.query.videoId;
      body.playlistId = req.query.playlistId || `RDAMVM${req.query.videoId}`;
      body.watchEndpointMusicSupportedConfigs = {
        watchEndpointMusicConfig: { musicVideoType: 'MUSIC_VIDEO_TYPE_ATV' },
      };
    } else if (req.query.playlistId) {
      body.playlistId = req.query.playlistId;
    }
    if (req.query.params) body.params = req.query.params;
    const d = await yt('next', body, '', hl);
    const panels = findAll(d, 'playlistPanelVideoRenderer');
    const queue = panels.map((p) => ({
      videoId: p.videoId,
      title: displayTitle(text(p.title)),
      artist: text(p.shortBylineText || p.longBylineText),
      artists: runsInfo(p.longBylineText),
      duration: text(p.lengthText),
      thumbnail: thumbs(p.thumbnail),
      selected: !!p.selected,
    }));
    // lyrics + related browse ids from tabs
    let lyricsBrowseId = null;
    let relatedBrowseId = null;
    for (const tab of findAll(d, 'tabRenderer')) {
      const id = tab.endpoint && tab.endpoint.browseEndpoint && tab.endpoint.browseEndpoint.browseId;
      if (!id) continue;
      if (id.startsWith('MPLYt')) lyricsBrowseId = id;
      if (id.startsWith('MPTRt')) relatedBrowseId = id;
    }
    res.json({ queue, lyricsBrowseId, relatedBrowseId });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/related', async (req, res) => {
  try {
    const hl = sanitizeLang(req.query.hl, 'id');
    const d = await yt('browse', { browseId: req.query.browseId }, '', hl);
    const sl = findFirst(d, 'sectionListRenderer');
    let sections = sl ? parseSections(sl.contents) : [];
    // some related pages use grids instead of carousels/shelves
    for (const g of findAll(d, 'gridRenderer')) {
      const items = (g.items || [])
        .map((c) => {
          if (c.musicTwoRowItemRenderer) return parseTwoRow(c.musicTwoRowItemRenderer);
          if (c.musicResponsiveListItemRenderer) return parseListItem(c.musicResponsiveListItemRenderer);
          return null;
        })
        .filter((x) => x && x.title);
      if (items.length) sections.push({ title: text(findFirst(g.header || {}, 'title') || {}), items });
    }
    // dedupe empty-title dupes & drop empty sections
    sections = sections.filter((x) => x.items && x.items.length);
    res.json({ sections });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/* album / playlist / artist / mood pages */
async function browsePage(rawId, params, hl = 'id') {
  let id = rawId || '';
  if (/^(PL|RDCLAK|VLPL|OLAK)/.test(id) && !id.startsWith('VL')) id = 'VL' + id;
  const body = { browseId: id };
  if (params) body.params = params;
  const d = await yt('browse', body, '', hl);

    // header
    let header = null;
    const hResp =
      findFirst(d, 'musicResponsiveHeaderRenderer') ||
      findFirst(d, 'musicDetailHeaderRenderer') ||
      findFirst(d, 'musicImmersiveHeaderRenderer') ||
      findFirst(d, 'musicVisualHeaderRenderer') ||
      findFirst(d, 'musicEditablePlaylistDetailHeaderRenderer');
    if (hResp) {
      header = {
        title: text(hResp.title),
        subtitle: [text(hResp.subtitle), text(hResp.secondSubtitle)].filter(Boolean).join(' • '),
        description: text(hResp.description) || text(findFirst(hResp, 'description') || {}),
        thumbnail: thumbs(hResp.thumbnail || hResp.foregroundThumbnail || {}),
        artists: runsInfo(hResp.subtitle).concat(runsInfo(hResp.straplineTextOne)),
        strapline: text(hResp.straplineTextOne),
      };
      if (!header.thumbnail) header.thumbnail = thumbs(hResp);
    }

    // podcast show page: episodes are "multi row" items (first page + one continuation page)
    let podcast = false;
    let episodes = [];
    if (/^MPSP/.test(id)) {
      episodes = findAll(d, 'musicMultiRowListItemRenderer').map(parseMultiRow).filter(Boolean);
      if (episodes.length) {
        podcast = true;
        try {
          const shelf0 = findAll(d, 'musicShelfRenderer')[0];
          const nc = shelf0 && Array.isArray(shelf0.continuations) && shelf0.continuations[0] && shelf0.continuations[0].nextContinuationData;
          const tok = (nc && nc.continuation) || continuationToken(d);
          if (tok) {
            const more = await yt('browse', { continuation: tok }, '', hl);
            const seen = new Set(episodes.map((e) => e.videoId));
            for (const e of findAll(more, 'musicMultiRowListItemRenderer').map(parseMultiRow).filter(Boolean)) {
              if (!seen.has(e.videoId)) { seen.add(e.videoId); episodes.push(e); }
            }
          }
        } catch {}
      }
    }

    // shuffle/radio playlist ids
    let playlistId = null;
    const wpe = findFirst(d, 'watchPlaylistEndpoint');
    if (wpe) playlistId = wpe.playlistId;

    // track list (musicShelfRenderer or playlistShelfRenderer contents)
    let tracks = [];
    const shelves = findAll(d, 'musicShelfRenderer').concat(findAll(d, 'musicPlaylistShelfRenderer'));
    for (const shelf of shelves) {
      const items = (shelf.contents || [])
        .map((c) => (c.musicResponsiveListItemRenderer ? parseListItem(c.musicResponsiveListItemRenderer) : null))
        .filter((x) => x && x.title);
      if (items.length && items.filter((i) => i.videoId).length >= items.length / 2 && !tracks.length) {
        tracks = items;
      }
    }

    if (podcast) tracks = episodes;

    // other sections (carousels: related albums, artist albums etc.)
    let sections = [];
    const sl = findFirst(d, 'sectionListRenderer');
    if (sl) sections = parseSections(sl.contents).filter((s) => !s.list || !tracks.length);
    // for artist pages the first musicShelf (songs) is in sections too; dedupe
    if (tracks.length) sections = sections.filter((s) => !(s.list && s.items[0] && s.items[0].videoId === tracks[0].videoId));

    // grid (mood/genre pages)
    const grids = findAll(d, 'gridRenderer');
    for (const g of grids) {
      const items = (g.items || [])
        .map((c) => (c.musicTwoRowItemRenderer ? parseTwoRow(c.musicTwoRowItemRenderer) : null))
        .filter(Boolean);
      if (items.length) sections.push({ title: text(findFirst(g.header || {}, 'title') || {}), items });
    }

    // fallback thumbnail from first track
    if (header && !header.thumbnail && tracks[0]) header.thumbnail = tracks[0].thumbnail;
    // album pages often omit per-track artist; copy from header
    if (header && tracks.length) {
      const ha = (header.artists && header.artists[0]) || (header.strapline ? { name: header.strapline } : null);
      if (ha && ha.name) {
        tracks = tracks.map((t) => {
          if (t.artist || (t.artists && t.artists.length)) return t;
          return { ...t, artist: ha.name, artists: t.artists && t.artists.length ? t.artists : [ha], artistBrowseId: ha.browseId || t.artistBrowseId };
        });
      }
    }

  return { header, tracks, sections, playlistId, podcast };
}

/* Podcast discovery: curated searches (YouTube Music has no public podcast home feed) */
const PODCAST_TOPICS = {
  id: [
    ['Populer', 'podcast indonesia'], ['Komedi', 'podcast komedi'], ['Berita & Politik', 'podcast berita politik'],
    ['Religi', 'podcast religi'], ['Bisnis & Karier', 'podcast bisnis'], ['Horor & Misteri', 'podcast horor misteri'],
    ['Edukasi', 'podcast edukasi'], ['Kesehatan', 'podcast kesehatan mental'],
  ],
  en: [
    ['Popular', 'top podcasts'], ['Comedy', 'comedy podcast'], ['News & Politics', 'news politics podcast'],
    ['True Crime', 'true crime podcast'], ['Business', 'business podcast'], ['Education', 'education podcast'],
    ['Health & Wellness', 'health wellness podcast'], ['Technology', 'technology podcast'],
  ],
};
app.get('/api/podcasts', async (req, res) => {
  try {
    const hl = sanitizeLang(req.query.hl, 'id');
    const topics = PODCAST_TOPICS[hl.split('-')[0]] || PODCAST_TOPICS.en;
    const data = await cached(`podcasts_${hl}`, 30 * 60 * 1000, async () => {
      const out = await Promise.all(topics.map(async ([title, q]) => {
        try {
          const d = await yt('search', { query: q, params: SEARCH_PARAMS.podcasts }, '', hl);
          const seen = new Set();
          const items = [];
          for (const r of findAll(d, 'musicResponsiveListItemRenderer')) {
            const it = parseListItem(r);
            if (it.type !== 'podcast' || !it.browseId || seen.has(it.browseId)) continue;
            seen.add(it.browseId);
            items.push(it);
          }
          return items.length ? { title, items: items.slice(0, 16) } : null;
        } catch { return null; }
      }));
      return out.filter(Boolean);
    });
    res.json({ sections: data });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/browse', async (req, res) => {
  try {
    const hl = sanitizeLang(req.query.hl, 'id');
    res.json(await browsePage(req.query.id, req.query.params, hl));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/* ---------------- music download via third-party converter (loader.to) ----------------
   Highest quality MP3 (320kbps). Our server orchestrates the conversion job:
   start -> poll progress -> hand the final direct file URL to the browser.
   The user never sees or visits the third-party site — the file just downloads. */
const LOADER_API = 'https://loader.to/ajax/download.php';
const DL_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
// loader.to now gates its download endpoint behind an API key. Supply one via
// the LOADER_API_KEY env var (e.g. a Vercel environment variable) — never commit
// a key to the repo. Without it we still try the keyless endpoint, which may be
// rejected by the service.
const LOADER_API_KEY = process.env.LOADER_API_KEY || '';

/* start a conversion job: returns { jobId, progressUrl } */
app.get('/api/download-start', async (req, res) => {
  const videoId = String(req.query.videoId || '');
  if (!/^[\w-]{6,20}$/.test(videoId)) return res.status(400).json({ error: 'bad id' });
  try {
    const target = encodeURIComponent('https://www.youtube.com/watch?v=' + videoId);
    const u = `${LOADER_API}?format=mp3&url=${target}${LOADER_API_KEY ? `&apikey=${encodeURIComponent(LOADER_API_KEY)}` : ''}`;
    const r = await fetch(u, { headers: { 'User-Agent': DL_UA, Referer: 'https://loader.to/' } });
    if (!r.ok) {
      // surface the upstream status so the client can tell "service down" apart
      // from "this song refused"
      return res.status(502).json({ error: `converter responded ${r.status}`, upstreamStatus: r.status });
    }
    let d;
    try { d = await r.json(); }
    catch { return res.status(502).json({ error: 'converter returned a non-JSON response (likely blocked or rate-limited)' }); }
    if (!d.success || !d.id) {
      const reason = d.text || d.message || d.error || 'converter refused this song';
      return res.status(502).json({ error: String(reason) });
    }
    res.json({ jobId: d.id, progressUrl: d.progress_url, title: d.title || null });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

/* poll job progress: returns { progress (0-1000), done, url } */
app.get('/api/download-progress', async (req, res) => {
  const purl = String(req.query.progressUrl || '');
  try {
    const pu = new URL(purl);
    // Only poll over HTTPS and only on the converter's known domain family.
    // loader.to rotates the progress host (e.g. p.savenow.to, *.oceansaver.in),
    // so we allow-list the whole family rather than a single host — but keep it
    // a strict allow-list to avoid turning this into an open SSRF proxy.
    const PROGRESS_HOSTS = ['loader.to', 'savenow.to', 'affadaffa.com', 'oceansaver.in'];
    const host = pu.hostname;
    const okHost = pu.protocol === 'https:'
      && PROGRESS_HOSTS.some((h) => host === h || host.endsWith('.' + h));
    if (!okHost) {
      return res.status(400).json({ error: 'bad progress url' });
    }
    const r = await fetch(purl, { headers: { 'User-Agent': DL_UA } });
    if (!r.ok) throw new Error(`progress -> ${r.status}`);
    const d = await r.json();
    const progress = Number(d.progress) || 0;
    const url = d.download_url || null;
    const done = (d.success === 1 || d.success === true) && !!url;
    // The converter reports completion at progress 1000. If it hits 1000 (or
    // flags success/error) without a usable download_url, the job failed —
    // tell the client so it can stop instead of polling until timeout.
    const failed = !done && (progress >= 1000 || d.success === false || d.error || d.status === 'error');
    res.json({
      progress,
      done,
      failed: !!failed,
      url,
      text: d.text || d.message || d.error || '',
    });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

/* resolve a YT Music / YouTube / Spotify URL (playlist, album, artist, song) into an app route */
app.get('/api/resolve', async (req, res) => {
  try {
    const raw = String(req.query.url || '').trim();
    let u;
    try { u = new URL(raw.includes('://') ? raw : 'https://' + raw); } catch { return res.status(400).json({ error: 'Invalid URL' }); }
    const host = u.hostname.toLowerCase();
    // Spotify public playlist / album / track links
    if (host === 'open.spotify.com' || host.endsWith('.spotify.com')) {
      const sm = u.pathname.match(/\/(?:intl-[a-z-]+\/)?(playlist|album|track)\/([A-Za-z0-9]{10,32})/);
      if (sm) return res.json({ kind: 'spotify', type: sm[1], id: sm[2] });
      return res.status(400).json({ error: 'Paste a public Spotify playlist, album, or track link.' });
    }
    // Short youtu.be/<id> links
    if (host === 'youtu.be') {
      const vid = u.pathname.replace(/^\/+/, '').split('/')[0];
      if (/^[\w-]{6,20}$/.test(vid)) return res.json({ kind: 'song', videoId: vid, playlistId: u.searchParams.get('list') || null });
    }
    const list = u.searchParams.get('list');
    const v = u.searchParams.get('v');
    const m = u.pathname.match(/\/(playlist|channel|browse|watch)\/?([^/]*)?/);
    if (list && !v) return res.json({ kind: 'playlist', id: list });
    if (v) return res.json({ kind: 'song', videoId: v, playlistId: list || null });
    if (m && m[1] === 'channel' && m[2]) return res.json({ kind: 'artist', id: m[2] });
    if (m && m[1] === 'browse' && m[2]) return res.json({ kind: m[2].startsWith('MPRE') ? 'album' : 'playlist', id: m[2] });
    return res.status(400).json({ error: 'Could not recognize this link. Paste a YouTube Music or Spotify playlist/album/song link.' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/* ---------------- Spotify public embed -> YouTube Music matcher ---------------- */
async function matchYtmSong(title, artist) {
  const q = `${title || ''} ${artist || ''}`.replace(/\u00a0/g, ' ').trim();
  if (!q) return null;
  try {
    const d = await yt('search', { query: q, params: SEARCH_PARAMS.songs });
    const shelf = findFirst(d, 'musicShelfRenderer');
    const first = shelf && (shelf.contents || []).find((c) => c && c.musicResponsiveListItemRenderer);
    if (first) {
      const it = parseListItem(first.musicResponsiveListItemRenderer);
      if (it && it.videoId) return it;
    }
    // Fallback general search if songs filter had no hit
    const d2 = await yt('search', { query: q });
    for (const sh of findAll(d2, 'musicShelfRenderer')) {
      for (const c of sh.contents || []) {
        if (!c || !c.musicResponsiveListItemRenderer) continue;
        const it = parseListItem(c.musicResponsiveListItemRenderer);
        if (it && it.videoId) return it;
      }
    }
    return null;
  } catch { return null; }
}

app.get('/api/spotify-import', async (req, res) => {
  try {
    const type = String(req.query.type || '').toLowerCase();
    const id = String(req.query.id || '').trim();
    if (!['playlist', 'album', 'track'].includes(type) || !/^[A-Za-z0-9]{10,32}$/.test(id)) {
      return res.status(400).json({ error: 'Invalid Spotify link' });
    }
    const r = await fetchTimeout(`https://open.spotify.com/embed/${type}/${id}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    }, 6000);
    if (!r.ok) return res.status(502).json({ error: 'Could not read Spotify page (may be private)' });
    const html = await r.text();
    const m = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
    if (!m) return res.status(502).json({ error: 'Could not parse Spotify embed data' });
    const data = JSON.parse(m[1]);
    const entity = data && data.props && data.props.pageProps && data.props.pageProps.state && data.props.pageProps.state.data && data.props.pageProps.state.data.entity;
    if (!entity) return res.status(404).json({ error: 'Spotify playlist/track not found or private' });

    const name = String(entity.name || entity.title || 'Spotify Import').trim();
    const cover = (entity.coverArt && Array.isArray(entity.coverArt.sources) && entity.coverArt.sources[0] && entity.coverArt.sources[0].url)
      || (entity.visualIdentity && entity.visualIdentity.image && entity.visualIdentity.image[0] && entity.visualIdentity.image[0].url)
      || null;

    let rawTracks = [];
    if (type === 'track') {
      const artists = Array.isArray(entity.artists) ? entity.artists.map((a) => a.name).join(', ') : (entity.subtitle || '');
      rawTracks = [{ title: entity.name || entity.title || '', artist: artists }];
    } else if (Array.isArray(entity.trackList)) {
      rawTracks = entity.trackList.map((tr) => ({
        title: String(tr.title || '').trim(),
        artist: String(tr.subtitle || '').replace(/\u00a0/g, ' ').trim(),
      })).filter((x) => x.title);
    }
    if (!rawTracks.length) return res.status(404).json({ error: 'No tracks found in Spotify link' });

    const slice = rawTracks.slice(0, 35);
    const matched = new Array(slice.length).fill(null);
    let cursor = 0;
    const workers = Array.from({ length: Math.min(5, slice.length) }, async () => {
      while (cursor < slice.length) {
        const idx = cursor++;
        const item = slice[idx];
        const hit = await matchYtmSong(item.title, item.artist);
        if (hit) matched[idx] = hit;
      }
    });
    await Promise.all(workers);
    const tracks = matched.filter(Boolean);
    res.json({ name, cover, total: rawTracks.length, tracks });
  } catch (e) {
    res.status(500).json({ error: e.message || 'Spotify import failed' });
  }
});

/* ---------------- lyrics: verified multi-strategy matcher ----------------
   YouTube Music (direct browseId or resolved via videoId)
   -> LRCLIB (exact + strict verified fuzzy) -> NetEase (verified)
   -> KuGou (verified) -> lyrics.ovh (plain)
   -> Deezer canonical title/artist fallback retry. */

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
function cleanTitle(t) {
  return String(t || '')
    .replace(/\((feat|ft|featuring|with|prod)[^)]*\)/gi, '')
    .replace(/\[(feat|ft|featuring|with|prod)[^\]]*\]/gi, '')
    .replace(/\((official|lyric|lyrics|lirik|audio|video|visualizer|music video|mv|hd|4k|remaster(ed)?( \d{4})?|live|acoustic|explicit|clean|from\s+the[^)]*|from\s+"[^"]*"|ost[^)]*|original\s+soundtrack[^)]*|soundtrack[^)]*|cover[^)]*|remix[^)]*|slowed[^)]*|speed\s*up[^)]*|sped\s*up[^)]*|nightcore[^)]*|karaoke[^)]*|full\s+album[^)]*)[^)]*\)/gi, '')
    .replace(/\[[^\]]*(official|lyric|lirik|audio|video|remaster|visualizer|live|mv|ost|soundtrack|cover|remix|slowed|sped|karaoke)[^\]]*\]/gi, '')
    .replace(/[\(\[]\s*(4k|hd|hq|8d( audio)?|1080p|720p)\s*[\)\]]/gi, '')
    .replace(/\s*\|\s*.*$/g, '')
    .replace(/\s*-\s*(official|lyric|lyrics|lirik|audio|video|visualizer|topic|cover|mv|karaoke).*/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}
function bareTitle(t) {
  return cleanTitle(t)
    .replace(/\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\s+(?:feat\.?|ft\.?|featuring|with)\s+.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}
const META_NOISE_RE = /^(lagu|song|video|single|ep|album|track|playlist|artist|artis|music|musik|muzik|mv|podcast|episode|曲|動画|노래|동영상|歌曲|视频|canción|cancion|chanson|titel|\d{1,2}[:.]\d{2}(?:[:.]\d{2})?|\d{4}|\d[\d.,\s]*(?:k|m|b|rb|jt|miliar)?\s*(?:views?|plays?|pemutaran|ditonton|x\s*ditonton|kali\s*diputar)?)$/i;
const TITLE_TAG_RE = /^(official|lyric|lyrics|lirik|audio|video|visualizer|topic|cover|mv|remix|live|acoustic|karaoke|instrumental|slowed|sped\s*up|nightcore|full|ost|soundtrack|version|edit|radio\s*edit)/i;
const INSTRUMENTAL_RE = /\b(instrumental|karaoke|minus\s*one|backing\s*track|off\s*vocal|no\s*vocal)\b/i;

function cleanArtistRaw(a) {
  const parts = String(a || '').split(/\s*[•·]\s*/).map((s) => s.trim()).filter(Boolean);
  const picked = parts.find((p) => !META_NOISE_RE.test(p)) || parts[0] || '';
  return picked.replace(/\s*-\s*topic$/i, '').trim();
}
function stripChannelSuffix(a) {
  return String(a || '')
    .replace(/\s*-\s*topic$/i, '')
    .replace(/\b(official(\s+music)?(\s+channel)?|vevo|music\s+channel|records|entertainment)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}
function splitArtists(a) {
  const raw = cleanArtistRaw(a);
  if (!raw) return [];
  return raw
    .split(/\s*(?:,|&|\/|\+|×)\s*|\s+(?:feat\.?|ft\.?|featuring|with|x|vs\.?|dan|and)\s+/i)
    .map((s) => stripChannelSuffix(s))
    .filter((s) => s && !META_NOISE_RE.test(s));
}
function primaryArtist(a) {
  const list = splitArtists(a);
  if (list.length) return list[0];
  return stripChannelSuffix(cleanArtistRaw(a));
}
function norm(x) {
  return String(x || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\u0400-\u04ff\u0600-\u06ff\u0900-\u097f\u0e00-\u0e7f\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]+/g, ' ')
    .trim();
}
function tokenize(na) {
  const words = na.split(' ').filter(Boolean);
  if (words.length >= 2) return new Set(words);
  const s = words[0] || '';
  if (!s) return new Set();
  // For CJK / Thai / unspaced scripts, use 2-char bigrams for reliable partial matching
  if (/[\u0e00-\u0e7f\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(s) && s.length >= 2) {
    const out = new Set();
    for (let i = 0; i < s.length - 1; i++) out.add(s.slice(i, i + 2));
    return out;
  }
  return new Set(words);
}
function simScore(a, b) {
  const na = norm(a), nb = norm(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const aw = tokenize(na), bw = tokenize(nb);
  if (!aw.size || !bw.size) return 0;
  let hit = 0;
  for (const w of aw) if (bw.has(w)) hit++;
  const maxScore = hit / Math.max(aw.size, bw.size);
  const dice = (2 * hit) / (aw.size + bw.size);
  let score = Math.max(maxScore, dice * 0.92);
  // Only boost substring containment when the shorter string covers >= 72% of the longer
  // on word boundaries — prevents "Angin" inside "Negoro Angin" from scoring 0.85.
  const minLen = Math.min(na.length, nb.length);
  const maxLen = Math.max(na.length, nb.length);
  if (minLen >= 4 && minLen / maxLen >= 0.72) {
    const paddedA = ` ${na} `, paddedB = ` ${nb} `;
    if (paddedA.includes(paddedB) || paddedB.includes(paddedA)) {
      score = Math.max(score, Math.min(0.92, 0.75 + (minLen / maxLen) * 0.18));
    }
  }
  return score;
}
function titleSim(candTitle, targetTitle) {
  const s1 = simScore(candTitle, targetTitle);
  const b1 = bareTitle(candTitle), b2 = bareTitle(targetTitle);
  const s2 = (b1 && b2) ? simScore(b1, b2) : 0;
  return Math.max(s1, s2);
}
function artistSim(candArtist, targetArtist, targetAllRaw = '') {
  const cClean = stripChannelSuffix(candArtist);
  const tClean = stripChannelSuffix(targetArtist);
  let best = simScore(cClean, tClean);
  if (targetAllRaw && targetAllRaw !== targetArtist) {
    best = Math.max(best, simScore(cClean, stripChannelSuffix(targetAllRaw)));
  }
  const cParts = splitArtists(candArtist);
  const tParts = splitArtists(targetAllRaw || targetArtist);
  if (cParts.length && tParts.length) {
    for (const cp of cParts) {
      for (const tp of tParts) {
        const s = simScore(cp, tp);
        // Strong match on a credited artist (e.g. duet "Ade Govinda & Gloria Jessica")
        if (s >= 0.8) best = Math.max(best, s * 0.95);
        else best = Math.max(best, s * 0.85);
      }
    }
  }
  return best;
}
function stripLrcTags(raw) {
  return String(raw || '')
    .replace(/\[(?:ti|ar|al|by|offset|re|ve|length|id|hash|sign|qq|total):[^\]]*\]/gi, '')
    .replace(/\[\d+:\d+(?:[.:]\d+)?\]/g, '')
    .replace(/<\d+:\d+(?:[.:]\d+)?>/g, '')
    .replace(/\r\n/g, '\n')
    .trim();
}
const LRC_CREDIT_LINE_RE = /^(?:作词|作曲|编曲|制作人?|混音|母带|和声|演唱|歌手|词|曲|录音|监制|吉他|贝斯|鼓|弦乐|出品|发行|by|lyrics?\s*by|composed\s*by|produced\s*by)\s*[:：]/i;
const LRC_INSTRUMENTAL_TEXT_RE = /(纯音乐.*请欣赏|此歌曲为没有填词的纯音乐|本歌曲为纯音乐|instrumental\s+only|no\s+lyrics\s+available)/i;

function isValidLyricText(raw) {
  const plain = stripLrcTags(raw);
  if (plain.length < 28) return false;
  if (LRC_INSTRUMENTAL_TEXT_RE.test(plain)) return false;
  const lines = plain.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length < 3) return false;
  const contentLines = lines.filter((l) => !LRC_CREDIT_LINE_RE.test(l) && l !== '♪' && l !== '...');
  return contentLines.length >= 3;
}
function lyricWordSet(raw) {
  const plain = norm(stripLrcTags(raw));
  const out = new Set();
  for (const w of plain.split(' ')) {
    if (w.length >= 2) out.add(w);
  }
  // Also add single CJK chars if word list is tiny
  if (out.size < 8) {
    const cjk = plain.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g) || [];
    for (const ch of cjk) out.add(ch);
  }
  return out;
}
function lyricsTextOverlap(textA, textB) {
  const a = lyricWordSet(textA), b = lyricWordSet(textB);
  if (a.size < 5 || b.size < 5) return 1; // too short to judge reliably
  let hit = 0;
  for (const w of a) if (b.has(w)) hit++;
  return hit / Math.min(a.size, b.size);
}
async function fetchTimeout(url, opts = {}, ms = 4500) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: ac.signal });
  } finally { clearTimeout(t); }
}

async function lyricsOvh(title, artist) {
  if (!title || !artist) return null;
  try {
    const r = await fetchTimeout(`https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`);
    if (!r.ok) return null;
    const j = await r.json();
    let lyr = String(j.lyrics || '').replace(/\r\n/g, '\n').trim();
    lyr = lyr.replace(/^Paroles de la chanson[^\n]*\n+/i, '').trim();
    return isValidLyricText(lyr) ? lyr : null;
  } catch { return null; }
}

async function neteaseLyrics(title, artist, duration = 0, allArtistRaw = '', ytmPlain = '') {
  try {
    const q = `${title} ${artist}`.trim();
    if (!q) return null;
    const dur = Number(duration) || 0;
    const wantInst = INSTRUMENTAL_RE.test(title);
    const r = await fetchTimeout(
      `https://music.163.com/api/search/get/web?s=${encodeURIComponent(q)}&type=1&limit=8`,
      { headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://music.163.com/' } }
    );
    if (!r.ok) return null;
    const j = await r.json();
    const songs = (((j.result || {}).songs) || []);
    let best = null, bestScore = 0, bestDiff = Infinity;
    for (const song of songs) {
      if (!song || !song.name) continue;
      if (!wantInst && INSTRUMENTAL_RE.test(song.name)) continue;
      const an = (song.artists || []).map((a) => a.name).join(', ');
      const tScore = titleSim(song.name, title);
      const aScore = artist ? artistSim(an, artist, allArtistRaw) : 0;
      if (tScore < 0.72) continue;
      if (artist && aScore < 0.55) continue;
      if (!artist && tScore < 0.90) continue;
      const sDur = song.duration ? song.duration / 1000 : 0;
      const diff = (dur > 0 && sDur > 0) ? Math.abs(sDur - dur) : 0;
      if (dur > 0 && sDur > 0 && diff > 40 && !(tScore >= 0.95 && aScore >= 0.85)) continue;
      if (!artist && dur > 0 && sDur > 0 && diff > 8) continue;
      let score = tScore * 2.4 + (artist ? aScore * 1.8 : 0);
      if (dur > 0 && sDur > 0) {
        if (diff <= 3) score += 1.2;
        else if (diff <= 8) score += 0.6;
        else if (diff > 20) score -= 1.0;
      }
      if (score > bestScore) { bestScore = score; best = song; bestDiff = diff; }
    }
    const minScore = artist ? 2.7 : 2.1;
    if (!best || bestScore < minScore) return null;
    const lr = await fetchTimeout(
      `https://music.163.com/api/song/lyric?id=${best.id}&lv=1&kv=1&tv=-1`,
      { headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://music.163.com/' } }
    );
    if (!lr.ok) return null;
    const L = await lr.json();
    const rawSynced = (L.lrc && L.lrc.lyric) || '';
    if (!isValidLyricText(rawSynced)) return null;
    if (ytmPlain && lyricsTextOverlap(ytmPlain, rawSynced) < 0.25) return null;
    const hasTime = /\[[0-9]+:[0-9]/.test(rawSynced);
    const plain = stripLrcTags(rawSynced).replace(/\n{3,}/g, '\n\n').trim();
    const timingOk = !dur || !best.duration || bestDiff <= 22;
    if (hasTime && timingOk && rawSynced.length > 40) {
      return { synced: rawSynced, plain: plain || null };
    }
    return plain.length > 28 ? { synced: null, plain } : null;
  } catch { return null; }
}

async function lrclibGet(title, artist, duration) {
  if (!title || !artist) return null;
  try {
    const u = `https://lrclib.net/api/get?track_name=${encodeURIComponent(title)}&artist_name=${encodeURIComponent(artist)}${duration ? `&duration=${Math.round(duration)}` : ''}`;
    const r = await fetchTimeout(u, { headers: { 'User-Agent': 'BreMusic/1.0' } }, 4000);
    if (!r.ok) return null;
    const j = await r.json();
    if (j.instrumental) return null;
    return (j.syncedLyrics || j.plainLyrics) ? j : null;
  } catch { return null; }
}
async function lrclibSearch(params) {
  try {
    const qs = new URLSearchParams(params).toString();
    const r = await fetchTimeout(`https://lrclib.net/api/search?${qs}`, { headers: { 'User-Agent': 'BreMusic/1.0' } }, 4000);
    if (!r.ok) return [];
    const data = await r.json();
    return Array.isArray(data) ? data : [];
  } catch { return []; }
}
function pickBest(cands, title, artist, duration, allArtistRaw = '', ytmPlain = '') {
  const dur = Number(duration) || 0;
  const wantInst = INSTRUMENTAL_RE.test(title);
  let best = null, bestScore = 0;
  for (const c of cands) {
    if (!c || c.instrumental || (!c.syncedLyrics && !c.plainLyrics)) continue;
    const cTitle = c.trackName || c.name || '';
    if (!wantInst && INSTRUMENTAL_RE.test(cTitle)) continue;
    const tScore = titleSim(cTitle, title);
    const aScore = artist ? artistSim(c.artistName || '', artist, allArtistRaw) : 0;
    // Hard accuracy gates: reject unrelated titles or wrong artists
    if (tScore < 0.68) continue;
    if (artist && aScore < 0.50) continue;
    if (!artist && tScore < 0.90) continue;

    const cDur = Number(c.duration) || 0;
    const diff = (dur > 0 && cDur > 0) ? Math.abs(cDur - dur) : 0;
    if (dur > 0 && cDur > 0) {
      if (diff > 45 && !(tScore >= 0.95 && aScore >= 0.85)) continue;
      if (!artist && diff > 8) continue;
    }

    const syncedValid = !!(c.syncedLyrics && isValidLyricText(c.syncedLyrics));
    const plainValid = !!(c.plainLyrics && isValidLyricText(c.plainLyrics));
    if (!syncedValid && !plainValid) continue;

    // Cross-validate against YouTube Music verified plain lyrics when present
    if (ytmPlain) {
      const overlap = lyricsTextOverlap(ytmPlain, syncedValid ? c.syncedLyrics : c.plainLyrics);
      if (overlap < 0.25) continue;
    }

    // Only keep synced timestamps when duration is close enough to stay in sync
    const usableSynced = syncedValid && (dur <= 0 || cDur <= 0 || diff <= 22) ? c.syncedLyrics : null;
    const usablePlain = plainValid ? c.plainLyrics : (syncedValid ? stripLrcTags(c.syncedLyrics) : null);

    let score = tScore * 2.4 + (artist ? aScore * 1.8 : 0);
    if (dur > 0 && cDur > 0) {
      if (diff <= 2) score += 1.2;
      else if (diff <= 5) score += 0.7;
      else if (diff <= 12) score += 0.25;
      else if (diff > 20) score -= 1.0;
    }
    if (usableSynced) score += 0.6;
    if (score > bestScore) {
      bestScore = score;
      best = { ...c, syncedLyrics: usableSynced, plainLyrics: usablePlain };
    }
  }
  const minScore = artist ? 2.6 : 2.1;
  if (!best || bestScore < minScore) return null;
  return best;
}

async function kugouLyrics(title, artist, duration = 0, allArtistRaw = '', ytmPlain = '') {
  const q = `${title || ''} ${artist || ''}`.trim();
  if (!q) return null;
  const dur = Number(duration) || 0;
  const wantInst = INSTRUMENTAL_RE.test(title);
  try {
    const r = await fetchTimeout(
      `https://lyrics.kugou.com/search?ver=1&man=yes&client=pc&keyword=${encodeURIComponent(q)}`,
      { headers: { 'User-Agent': 'Mozilla/5.0' } },
      3500
    );
    if (!r.ok) return null;
    const j = await r.json();
    const cands = Array.isArray(j && j.candidates) ? j.candidates : [];
    let best = null, bestScore = 0, bestDiff = Infinity;
    for (const c of cands.slice(0, 8)) {
      if (!c || !c.song) continue;
      if (!wantInst && INSTRUMENTAL_RE.test(c.song)) continue;
      const tScore = titleSim(c.song, title);
      const aScore = artist ? artistSim(c.singer || '', artist, allArtistRaw) : 0;
      if (tScore < 0.72) continue;
      if (artist && aScore < 0.55) continue;
      if (!artist && tScore < 0.90) continue;
      const cDur = c.duration ? c.duration / 1000 : 0;
      const diff = (dur > 0 && cDur > 0) ? Math.abs(cDur - dur) : 0;
      if (dur > 0 && cDur > 0 && diff > 40 && !(tScore >= 0.95 && aScore >= 0.85)) continue;
      if (!artist && dur > 0 && cDur > 0 && diff > 8) continue;
      let score = tScore * 2.4 + (artist ? aScore * 1.8 : 0);
      if (dur > 0 && cDur > 0) {
        if (diff <= 3) score += 1.2;
        else if (diff <= 8) score += 0.6;
        else if (diff > 20) score -= 1.0;
      }
      if (score > bestScore) { bestScore = score; best = c; bestDiff = diff; }
    }
    const minScore = artist ? 2.7 : 2.1;
    if (!best || bestScore < minScore) return null;
    const r2 = await fetchTimeout(
      `https://lyrics.kugou.com/download?ver=1&client=pc&id=${encodeURIComponent(best.id)}&accesskey=${encodeURIComponent(best.accesskey)}&fmt=lrc&charset=utf8`,
      { headers: { 'User-Agent': 'Mozilla/5.0' } },
      3500
    );
    if (!r2.ok) return null;
    const j2 = await r2.json();
    if (!j2 || !j2.content) return null;
    const raw = Buffer.from(j2.content, 'base64').toString('utf8').replace(/\r\n/g, '\n').trim();
    if (!isValidLyricText(raw)) return null;
    if (ytmPlain && lyricsTextOverlap(ytmPlain, raw) < 0.25) return null;
    const hasTime = /\[\d+:\d+/.test(raw);
    const plain = stripLrcTags(raw).replace(/\n{3,}/g, '\n\n').trim();
    const timingOk = !dur || !best.duration || bestDiff <= 22;
    if (hasTime && timingOk && raw.length > 40) {
      return { synced: raw, plain: plain || null };
    }
    return plain.length > 28 ? { synced: null, plain } : null;
  } catch { return null; }
}

async function deezerCanonical(title, artist, allArtistRaw = '', duration = 0) {
  const q = `${title || ''} ${artist || ''}`.trim();
  if (!q) return null;
  const dur = Number(duration) || 0;
  try {
    const r = await fetchTimeout(`https://api.lyrics.ovh/suggest/${encodeURIComponent(q)}`, {}, 3500);
    if (!r.ok) return null;
    const j = await r.json();
    const list = Array.isArray(j && j.data) ? j.data : [];
    let best = null, bestScore = 0;
    for (const item of list.slice(0, 6)) {
      const t = item.title_short || item.title || '';
      const a = (item.artist && item.artist.name) || '';
      if (!t || !a) continue;
      const tScore = titleSim(t, title);
      const aScore = artist ? artistSim(a, artist, allArtistRaw) : 0;
      // Require BOTH title and artist match when artist is known (fixes OR bug swapping songs!)
      if (artist) {
        if (tScore < 0.68 || aScore < 0.55) continue;
      } else if (tScore < 0.90) {
        continue;
      }
      const cDur = Number(item.duration) || 0;
      if (dur > 0 && cDur > 0 && Math.abs(cDur - dur) > (artist ? 35 : 10)) continue;
      const score = tScore * 2 + aScore * 1.5;
      if (score > bestScore) {
        bestScore = score;
        best = { title: t, artist: a, duration: cDur };
      }
    }
    return best;
  } catch { return null; }
}

async function resolveYtmLyricsBrowseId(videoId) {
  if (!videoId || !/^[\w-]{6,20}$/.test(String(videoId))) return null;
  try {
    const d = await yt('next', { videoId: String(videoId), isAudioOnly: true });
    for (const tab of findAll(d, 'tabRenderer')) {
      const id = tab && tab.endpoint && tab.endpoint.browseEndpoint && tab.endpoint.browseEndpoint.browseId;
      if (id && id.startsWith('MPLYt')) return id;
    }
    return null;
  } catch { return null; }
}

function extractYtmLyrics(d) {
  // Check timed lyrics if YouTube Music returned them
  const timedList = findAll(d, 'timedLyricsData').flat().filter((x) => x && x.lyricLine);
  if (timedList.length >= 4) {
    const synced = timedList.map((x) => {
      const ms = Number((x.cueRange && x.cueRange.startTimeMilliseconds) || 0);
      const sec = ms / 1000;
      const m = Math.floor(sec / 60);
      const s = (sec % 60).toFixed(2).padStart(5, '0');
      return `[${m}:${s}]${String(x.lyricLine || '').trim()}`;
    }).join('\n');
    const plain = timedList.map((x) => String(x.lyricLine || '').trim()).join('\n');
    if (synced.length > 40) return { synced, plain };
  }
  for (const shelf of findAll(d, 'musicDescriptionShelfRenderer')) {
    const lyr = text(shelf.description);
    if (lyr && lyr.length > 20) return { synced: null, plain: lyr };
  }
  for (const block of findAll(d, 'formattedDescription')) {
    const lyr = text(block);
    if (lyr && lyr.length > 40 && lyr.split('\n').length > 4) return { synced: null, plain: lyr };
  }
  return null;
}

app.get('/api/lyrics', async (req, res) => {
  const { title = '', artist = '', duration = 0, browseId = '', videoId = '' } = req.query;
  try {
    const dur = Number(duration) || 0;
    const ct = cleanTitle(title);
    const bt = bareTitle(title);
    const artistRaw = cleanArtistRaw(artist);
    const pa = primaryArtist(artist);
    let tUse = ct || title;
    let aUse = pa || artistRaw;
    // Handle both "Artist - Title" and "Title - Artist" formats cleanly
    const dash = String(tUse).match(/^(.{2,64}?)\s+[-–—]\s+(.+)$/);
    if (dash) {
      const left = dash[1].trim(), right = dash[2].trim();
      if (aUse) {
        const leftIsArt = artistSim(left, aUse, artistRaw);
        const rightIsArt = artistSim(right, aUse, artistRaw);
        if (leftIsArt >= 0.55 && leftIsArt >= rightIsArt) {
          tUse = right;
        } else if (rightIsArt >= 0.55 && rightIsArt > leftIsArt) {
          tUse = left;
        }
      } else if (!TITLE_TAG_RE.test(right) && !TITLE_TAG_RE.test(left)) {
        // When artist is missing, treat "Artist - Title" pattern carefully
        aUse = primaryArtist(left) || left;
        tUse = right;
      }
    }
    const tShort = bt && bt !== tUse ? bareTitle(tUse) || bt : bareTitle(tUse);
    const qTitle = tShort || tUse;
    const allArtists = artistRaw || aUse;

    let synced = null, plain = null, source = null;

    // 1) YouTube Music lyrics (use passed browseId, or resolve directly from videoId!)
    const ytmPromise = (async () => {
      try {
        const bid = browseId || (videoId ? await resolveYtmLyricsBrowseId(videoId) : null);
        if (!bid) return null;
        const body = {
          context: { client: { ...CONTEXT.client, hl: 'id', gl: 'ID' } },
          browseId: bid,
        };
        const r = await fetchTimeout(`${YTM}/browse?prettyPrint=false`, {
          method: 'POST',
          headers: HEADERS,
          body: JSON.stringify(body),
        }, 4500);
        if (!r.ok) return null;
        return extractYtmLyrics(await r.json());
      } catch { return null; }
    })();

    // 2) LRCLIB exact (synced preferred) — parallel with YTM browse
    const exactQueries = [];
    if (aUse) {
      exactQueries.push(lrclibGet(tUse, aUse, dur));
      if (dur) exactQueries.push(lrclibGet(tUse, aUse, 0));
      if (tShort && tShort !== tUse) {
        exactQueries.push(lrclibGet(tShort, aUse, dur));
        if (dur) exactQueries.push(lrclibGet(tShort, aUse, 0));
      }
    }
    const [ytmRes, ...exactHits] = await Promise.all([ytmPromise, ...exactQueries]);
    const ytmPlain = (ytmRes && ytmRes.plain) || '';

    if (ytmRes) {
      if (ytmRes.synced) { synced = ytmRes.synced; plain = ytmRes.plain; source = 'YouTube Music'; }
      else if (ytmRes.plain) { plain = ytmRes.plain; source = 'YouTube Music'; }
    }
    if (!synced) {
      const validExact = pickBest(exactHits.filter(Boolean), qTitle, aUse, dur, allArtists, ytmPlain);
      if (validExact) {
        if (validExact.syncedLyrics) {
          synced = validExact.syncedLyrics;
          plain = plain || validExact.plainLyrics;
          source = 'LRCLIB';
        } else if (!plain && validExact.plainLyrics) {
          plain = validExact.plainLyrics;
          source = 'LRCLIB';
        }
      }
    }

    // 3) Verified fuzzy LRCLIB + NetEase + KuGou + lyrics.ovh in parallel when still no synced
    if (!synced) {
      const [s1, s2, s3, s4, ne, kg, ovh] = await Promise.all([
        aUse ? lrclibSearch({ track_name: tUse, artist_name: aUse }) : [],
        lrclibSearch({ q: `${qTitle} ${aUse}`.trim() }),
        aUse ? [] : lrclibSearch({ track_name: qTitle }),
        aUse && tShort && tShort !== tUse ? lrclibSearch({ track_name: tShort, artist_name: aUse }) : [],
        neteaseLyrics(qTitle, aUse, dur, allArtists, ytmPlain),
        kugouLyrics(qTitle, aUse, dur, allArtists, ytmPlain),
        plain || !aUse ? null : lyricsOvh(qTitle, aUse),
      ]);
      const best = pickBest([].concat(s1 || [], s2 || [], s3 || [], s4 || []), qTitle, aUse, dur, allArtists, ytmPlain);
      if (best) {
        if (best.syncedLyrics) {
          synced = best.syncedLyrics;
          plain = plain || best.plainLyrics;
          source = 'LRCLIB';
        } else if (!plain && best.plainLyrics) {
          plain = best.plainLyrics;
          source = 'LRCLIB';
        }
      }
      if (!synced && ne && ne.synced) {
        synced = ne.synced;
        plain = plain || ne.plain;
        source = 'NetEase';
      } else if (!plain && ne && ne.plain) {
        plain = ne.plain;
        source = source || 'NetEase';
      }
      if (!synced && kg && kg.synced) {
        synced = kg.synced;
        plain = plain || kg.plain;
        source = 'KuGou';
      } else if (!plain && kg && kg.plain) {
        plain = kg.plain;
        source = source || 'KuGou';
      }
      if (!synced && !plain && ovh) {
        plain = ovh;
        source = 'lyrics.ovh';
      }
    }

    // 4) Last-resort canonical metadata resolver (Deezer suggest -> re-query LRCLIB & lyrics.ovh)
    if (!synced && !plain) {
      const canon = await deezerCanonical(qTitle, aUse, allArtists, dur);
      if (canon && (norm(canon.title) !== norm(qTitle) || norm(canon.artist) !== norm(aUse))) {
        const effDur = dur || canon.duration;
        const [cExact, cSearch, cOvh] = await Promise.all([
          lrclibGet(canon.title, canon.artist, effDur),
          lrclibSearch({ q: `${canon.title} ${canon.artist}`.trim() }),
          lyricsOvh(canon.title, canon.artist),
        ]);
        const cHit = pickBest([cExact, ...(cSearch || [])].filter(Boolean), canon.title, canon.artist, effDur, allArtists || canon.artist);
        if (cHit) {
          synced = cHit.syncedLyrics || null;
          plain = cHit.plainLyrics || null;
          source = 'LRCLIB';
        } else if (cOvh) {
          plain = cOvh;
          source = 'lyrics.ovh';
        }
      }
    }

    res.json({ synced: synced || null, plain: plain || null, source });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});


/* ---------------- text / lyrics translation (multi-provider with fallback) ---------------- */
const translateCache = new Map();
function setTranslateCache(key, val) {
  if (translateCache.size > 250) {
    const firstKey = translateCache.keys().next().value;
    if (firstKey !== undefined) translateCache.delete(firstKey);
  }
  translateCache.set(key, val);
}

const TR_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

async function translateChunkClients5(chunkTexts, target, source = 'auto') {
  const body = new URLSearchParams();
  for (const s of chunkTexts) body.append('q', s);
  const sl = source && source !== 'auto' ? source : 'auto';
  const u = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(target)}`;
  const r = await fetchTimeout(u, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8', 'User-Agent': TR_UA },
    body: body.toString(),
  }, 5500);
  if (!r.ok) throw new Error(`clients5 -> ${r.status}`);
  const j = await r.json();
  if (!Array.isArray(j)) throw new Error('clients5 bad payload');
  if (chunkTexts.length === 1 && typeof j[0] === 'string') return [j[0].trim()];
  if (j.length === chunkTexts.length) {
    return j.map((item) => (Array.isArray(item) ? String(item[0] || '') : String(item || '')).trim());
  }
  throw new Error('clients5 length mismatch');
}

async function translateChunkGtx(chunkTexts, target, source = 'auto') {
  const joined = chunkTexts.join('\n');
  const sl = source && source !== 'auto' ? source : 'auto';
  const u = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(target)}&dt=t`;
  const r = await fetchTimeout(u, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8', 'User-Agent': TR_UA },
    body: new URLSearchParams({ q: joined }).toString(),
  }, 5500);
  if (!r.ok) throw new Error(`gtx -> ${r.status}`);
  const j = await r.json();
  const full = Array.isArray(j && j[0]) ? j[0].map((seg) => (seg && seg[0]) || '').join('') : '';
  const split = full.split('\n').map((x) => x.trim());
  if (split.length === chunkTexts.length) return split;
  // Best-effort proportional mapping without hammering upstream with 30+ parallel calls
  return chunkTexts.map((orig, i) => split[i] || orig);
}

async function translateChunkMyMemory(chunkTexts, target, source = 'auto') {
  const joined = chunkTexts.join('\n');
  if (joined.length > 480) throw new Error('mymemory chunk too long');
  const lang = target.split('-')[0];
  const srcLang = source && source !== 'auto' ? source.split('-')[0] : 'autodetect';
  const u = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(joined)}&langpair=${encodeURIComponent(srcLang)}|${encodeURIComponent(lang)}`;
  const r = await fetchTimeout(u, { headers: { 'User-Agent': TR_UA } }, 5000);
  if (!r.ok) throw new Error(`mymemory -> ${r.status}`);
  const j = await r.json();
  const txt = j && j.responseData && j.responseData.translatedText;
  if (!txt || /MYMEMORY WARNING/i.test(txt)) throw new Error('mymemory limit');
  const split = String(txt).split('\n').map((x) => x.trim());
  return chunkTexts.map((orig, i) => split[i] || orig);
}

async function translateBatch(uniqueLines, target, source = 'auto') {
  const chunks = [];
  let cur = [];
  let curLen = 0;
  for (let i = 0; i < uniqueLines.length; i++) {
    const line = uniqueLines[i];
    const addLen = line.length + 10;
    if (cur.length >= 24 || (cur.length && curLen + addLen > 1400)) {
      chunks.push(cur);
      cur = [];
      curLen = 0;
    }
    cur.push({ idx: i, text: line });
    curLen += addLen;
  }
  if (cur.length) chunks.push(cur);

  const out = new Array(uniqueLines.length).fill('');
  for (const chunk of chunks) {
    const texts = chunk.map((c) => c.text);
    let res = null;
    for (const provider of [translateChunkClients5, translateChunkGtx, translateChunkMyMemory]) {
      try {
        res = await provider(texts, target, source);
        if (Array.isArray(res) && res.length === texts.length) break;
      } catch {}
    }
    if (!res) throw new Error('All translation providers unavailable');
    for (let k = 0; k < chunk.length; k++) out[chunk[k].idx] = res[k] || '';
  }
  return out;
}

app.post('/api/translate', async (req, res) => {
  try {
    const target = sanitizeLang(req.body && req.body.target, '');
    const rawSource = String((req.body && req.body.source) || 'auto').trim();
    const source = rawSource && rawSource.toLowerCase() !== 'auto' ? sanitizeLang(rawSource, 'auto') : 'auto';
    const rawLines = Array.isArray(req.body && req.body.lines) ? req.body.lines : [];
    if (!target || !rawLines.length) return res.status(400).json({ error: 'target and lines required' });
    const lines = rawLines.slice(0, 350).map((x) => String(x ?? '').replace(/\r/g, '').replace(/\n+/g, ' ').trim());
    if (source !== 'auto' && source.toLowerCase() === target.toLowerCase()) {
      return res.json({ target, translations: lines });
    }

    const uniqueMap = new Map();
    const uniqueLines = [];
    for (const line of lines) {
      if (!line || line === '♪' || line === '…') continue;
      if (!uniqueMap.has(line)) {
        uniqueMap.set(line, uniqueLines.length);
        uniqueLines.push(line);
      }
    }
    if (!uniqueLines.length) return res.json({ target, translations: lines });

    const cacheKey = `${source}>${target}:${uniqueLines.join('\u0001')}`;
    let translatedUnique = translateCache.get(cacheKey);
    if (!translatedUnique) {
      translatedUnique = await translateBatch(uniqueLines, target, source);
      setTranslateCache(cacheKey, translatedUnique);
    }

    const translations = lines.map((line) => {
      if (!line || line === '♪' || line === '…') return '';
      const i = uniqueMap.get(line);
      return i !== undefined ? (translatedUnique[i] || '') : '';
    });
    res.json({ target, translations });
  } catch (e) {
    res.status(502).json({ error: e.message || 'translation failed' });
  }
});

/* album-art proxy so the PiP canvas is not CORS-tainted */
app.get('/api/thumb', async (req, res) => {
  try {
    const raw = String(req.query.url || '');
    const u = new URL(raw);
    const host = u.hostname.toLowerCase();
    const ok = (u.protocol === 'https:' || u.protocol === 'http:')
      && ['ytimg.com', 'ggpht.com', 'googleusercontent.com'].some((h) => host === h || host.endsWith('.' + h));
    if (!ok) return res.status(400).end();
    const r = await fetch(raw, {
      headers: { 'User-Agent': 'Mozilla/5.0 BreMusicThumb/1.0', Accept: 'image/*' },
    });
    if (!r.ok) return res.status(502).end();
    res.setHeader('Content-Type', r.headers.get('content-type') || 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    // allow the canvas to read pixels (cover-colour extraction) without tainting
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.send(Buffer.from(await r.arrayBuffer()));
  } catch {
    res.status(500).end();
  }
});

/* ---------------- Android device tracking (Turso HTTP API + Telegram Bot) ---------------- */
const deviceDedup = new Map();
let _tursoSchemaUrl = '';

function cleanField(val, maxLen = 64) {
  return String(val ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}
function cleanInt(val, min = 0, max = 999999) {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.trunc(n)));
}
function htmlEsc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function formatDeviceLabel(manufacturer, brand, model) {
  const mfg = cleanField(manufacturer || brand, 40);
  const mdl = cleanField(model, 64);
  if (!mfg) return mdl || 'Unknown Android';
  if (!mdl) return mfg;
  const capMfg = mfg.charAt(0).toUpperCase() + mfg.slice(1);
  if (mdl.toLowerCase().startsWith(mfg.toLowerCase())) return mdl;
  return `${capMfg} ${mdl}`;
}
function formatWibTime(iso) {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
    return wib.toISOString().replace('T', ' ').slice(0, 19) + ' WIB';
  } catch {
    return String(iso || '');
  }
}

function tursoConfig() {
  const rawUrl = String(process.env.TURSO_DATABASE_URL || '').trim();
  const token = String(process.env.TURSO_AUTH_TOKEN || '').trim();
  if (!rawUrl || !token) return null;
  const httpUrl = rawUrl.replace(/^libsql:\/\//i, 'https://').replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(httpUrl)) return null;
  return { httpUrl, token };
}

function tursoArg(v) {
  if (v === null || v === undefined) return { type: 'null' };
  if (typeof v === 'number') {
    if (Number.isInteger(v)) return { type: 'integer', value: String(v) };
    return { type: 'float', value: v };
  }
  return { type: 'text', value: String(v) };
}

function tursoParseRows(execRes) {
  const res = execRes && execRes.result;
  if (!res || !Array.isArray(res.cols) || !Array.isArray(res.rows)) return [];
  const cols = res.cols.map((c) => c.name);
  return res.rows.map((row) => {
    const obj = {};
    for (let i = 0; i < cols.length; i++) {
      const cell = row[i];
      if (!cell || cell.type === 'null') obj[cols[i]] = null;
      else if (cell.type === 'integer') obj[cols[i]] = Number(cell.value);
      else if (cell.type === 'float') obj[cols[i]] = Number(cell.value);
      else obj[cols[i]] = cell.value ?? '';
    }
    return obj;
  });
}

async function tursoPipeline(statements) {
  const cfg = tursoConfig();
  if (!cfg) throw new Error('Turso not configured');
  const requests = statements.map((s) => ({
    type: 'execute',
    stmt: {
      sql: s.sql,
      args: (s.args || []).map(tursoArg),
    },
  }));
  requests.push({ type: 'close' });
  const r = await fetchTimeout(`${cfg.httpUrl}/v2/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ requests }),
  }, 6000);
  if (!r.ok) throw new Error(`Turso HTTP ${r.status}`);
  const j = await r.json();
  if (!j || !Array.isArray(j.results)) throw new Error('Turso bad response');
  const out = [];
  for (let i = 0; i < statements.length; i++) {
    const item = j.results[i];
    if (!item || item.type === 'error') {
      throw new Error((item && item.error && item.error.message) || 'Turso SQL error');
    }
    out.push(tursoParseRows(item.response));
  }
  return out;
}

function extractClientIp(req) {
  const hdr = (req && req.headers) || {};
  const xff = String(hdr['x-forwarded-for'] || '').split(',')[0].trim();
  const raw = xff || String(hdr['x-real-ip'] || hdr['cf-connecting-ip'] || (req && req.socket && req.socket.remoteAddress) || '').trim();
  const cleaned = raw.replace(/^::ffff:/i, '').trim();
  return /^[0-9a-fA-F:.]{3,45}$/.test(cleaned) ? cleaned : '';
}
function extractClientCity(req) {
  const hdr = (req && req.headers) || {};
  const raw = String(hdr['x-vercel-ip-city'] || '').trim();
  if (!raw) return '';
  try { return cleanField(decodeURIComponent(raw), 48); }
  catch { return cleanField(raw, 48); }
}

async function ensureTursoDeviceSchema() {
  const cfg = tursoConfig();
  if (!cfg) return false;
  if (_tursoSchemaUrl === cfg.httpUrl) return true;
  const [, , colRows] = await tursoPipeline([
    {
      sql: `CREATE TABLE IF NOT EXISTS android_devices (
        install_id TEXT PRIMARY KEY,
        manufacturer TEXT NOT NULL DEFAULT '',
        brand TEXT NOT NULL DEFAULT '',
        model TEXT NOT NULL DEFAULT '',
        device TEXT NOT NULL DEFAULT '',
        android_version TEXT NOT NULL DEFAULT '',
        sdk_int INTEGER NOT NULL DEFAULT 0,
        app_version TEXT NOT NULL DEFAULT '',
        version_code INTEGER NOT NULL DEFAULT 0,
        locale TEXT NOT NULL DEFAULT '',
        screen TEXT NOT NULL DEFAULT '',
        country TEXT NOT NULL DEFAULT '',
        city TEXT NOT NULL DEFAULT '',
        ip TEXT NOT NULL DEFAULT '',
        first_seen TEXT NOT NULL,
        last_seen TEXT NOT NULL,
        launches INTEGER NOT NULL DEFAULT 1
      )`,
    },
    { sql: 'CREATE INDEX IF NOT EXISTS idx_android_devices_last_seen ON android_devices(last_seen DESC)' },
    { sql: 'PRAGMA table_info(android_devices)' },
  ]);
  const cols = new Set((colRows || []).map((r) => String(r.name || '').toLowerCase()));
  const alters = [];
  if (cols.size && !cols.has('city')) alters.push({ sql: "ALTER TABLE android_devices ADD COLUMN city TEXT NOT NULL DEFAULT ''" });
  if (cols.size && !cols.has('ip')) alters.push({ sql: "ALTER TABLE android_devices ADD COLUMN ip TEXT NOT NULL DEFAULT ''" });
  if (alters.length) await tursoPipeline(alters);
  _tursoSchemaUrl = cfg.httpUrl;
  return true;
}

async function sendTelegramMessage(htmlText) {
  const token = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(process.env.TELEGRAM_CHAT_ID || '').trim();
  if (!token || !chatId) return false;
  const threadId = String(process.env.TELEGRAM_THREAD_ID || '').trim();
  const body = {
    chat_id: chatId,
    text: htmlText,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
  };
  if (/^\d+$/.test(threadId)) body.message_thread_id = Number(threadId);
  const r = await fetchTimeout(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }, 5500);
  if (!r.ok) throw new Error(`Telegram HTTP ${r.status}`);
  return true;
}

function timingSafeEqualStr(a, b) {
  const ba = Buffer.from(String(a || ''), 'utf8');
  const bb = Buffer.from(String(b || ''), 'utf8');
  if (ba.length !== bb.length || !ba.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

app.post('/api/device-register', async (req, res) => {
  try {
    const b = req.body && typeof req.body === 'object' ? req.body : {};
    const installId = cleanField(b.installId, 64);
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(installId)) {
      return res.status(400).json({ error: 'Invalid installId' });
    }
    const rawLegacy = cleanField(b.legacyInstallId, 64);
    const legacyInstallId = (/^[a-zA-Z0-9_-]{8,64}$/.test(rawLegacy) && rawLegacy !== installId) ? rawLegacy : '';

    const manufacturer = cleanField(b.manufacturer, 48);
    const brand = cleanField(b.brand, 48);
    const model = cleanField(b.model, 64);
    const device = cleanField(b.device, 64);
    const androidVersion = cleanField(b.androidVersion, 24);
    const sdkInt = cleanInt(b.sdkInt, 0, 200);
    const appVersion = cleanField(b.appVersion, 24);
    const versionCode = cleanInt(b.versionCode, 0, 9999999);
    const locale = cleanField(b.locale, 24);
    const screen = cleanField(b.screen, 24);
    const rawCountry = (req.headers && (req.headers['x-vercel-ip-country'] || req.headers['cf-ipcountry'])) || b.country || '';
    const country = cleanField(rawCountry, 8).toUpperCase();
    const city = extractClientCity(req);
    const ip = extractClientIp(req);
    const hintRaw = cleanField(b.event, 16).toLowerCase();
    const clientHint = (hintRaw === 'install' || hintRaw === 'update' || hintRaw === 'heartbeat') ? hintRaw : 'install';

    // Short cooldown to avoid duplicate hits on rapid Activity recreation
    const dedupKey = `${installId}:${appVersion}:${versionCode}`;
    const lastHit = deviceDedup.get(dedupKey);
    const nowMs = Date.now();
    if (lastHit && nowMs - lastHit < 30 * 1000) {
      return res.json({ ok: true, deduped: true });
    }

    const nowIso = new Date(nowMs).toISOString();
    let event = clientHint;
    let prevAppVersion = '';
    let stored = false;
    let totalDevices = null;
    let tursoError = null;

    if (tursoConfig()) {
      try {
        await ensureTursoDeviceSchema();
        const lookupStmts = [
          { sql: 'SELECT install_id, app_version, version_code, launches FROM android_devices WHERE install_id = ? LIMIT 1', args: [installId] },
        ];
        if (legacyInstallId) {
          lookupStmts.push({
            sql: 'SELECT install_id, app_version, version_code, launches FROM android_devices WHERE install_id = ? LIMIT 1',
            args: [legacyInstallId],
          });
        }
        const lookupRes = await tursoPipeline(lookupStmts);
        const existingByNew = (lookupRes[0] && lookupRes[0][0]) || null;
        const existingByLegacy = (lookupRes[1] && lookupRes[1][0]) || null;
        const existing = existingByNew || existingByLegacy;
        if (!existing) {
          event = 'install';
          const [, countRows] = await tursoPipeline([
            {
              sql: `INSERT INTO android_devices (
                install_id, manufacturer, brand, model, device,
                android_version, sdk_int, app_version, version_code,
                locale, screen, country, city, ip, first_seen, last_seen, launches
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
              args: [
                installId, manufacturer, brand, model, device,
                androidVersion, sdkInt, appVersion, versionCode,
                locale, screen, country, city, ip, nowIso, nowIso,
              ],
            },
            { sql: 'SELECT COUNT(*) AS total FROM android_devices' },
          ]);
          totalDevices = countRows[0] ? Number(countRows[0].total) : null;
        } else {
          prevAppVersion = String(existing.app_version || '');
          const prevCode = Number(existing.version_code || 0);
          const versionChanged = (appVersion && appVersion !== prevAppVersion) || (versionCode && versionCode !== prevCode);
          event = versionChanged ? 'update' : 'heartbeat';
          const updateStmts = [];
          if (!existingByNew && existingByLegacy) {
            // Seamlessly migrate legacy UUID row to persistent ANDROID_ID hash
            updateStmts.push({
              sql: `UPDATE android_devices SET
                install_id = ?,
                manufacturer = ?, brand = ?, model = ?, device = ?,
                android_version = ?, sdk_int = ?, app_version = ?, version_code = ?,
                locale = ?, screen = ?,
                country = CASE WHEN ? != '' THEN ? ELSE country END,
                city = CASE WHEN ? != '' THEN ? ELSE city END,
                ip = CASE WHEN ? != '' THEN ? ELSE ip END,
                last_seen = ?, launches = launches + 1
              WHERE install_id = ?`,
              args: [
                installId,
                manufacturer, brand, model, device,
                androidVersion, sdkInt, appVersion, versionCode,
                locale, screen,
                country, country,
                city, city,
                ip, ip,
                nowIso, legacyInstallId,
              ],
            });
          } else {
            updateStmts.push({
              sql: `UPDATE android_devices SET
                manufacturer = ?, brand = ?, model = ?, device = ?,
                android_version = ?, sdk_int = ?, app_version = ?, version_code = ?,
                locale = ?, screen = ?,
                country = CASE WHEN ? != '' THEN ? ELSE country END,
                city = CASE WHEN ? != '' THEN ? ELSE city END,
                ip = CASE WHEN ? != '' THEN ? ELSE ip END,
                last_seen = ?, launches = launches + 1
              WHERE install_id = ?`,
              args: [
                manufacturer, brand, model, device,
                androidVersion, sdkInt, appVersion, versionCode,
                locale, screen,
                country, country,
                city, city,
                ip, ip,
                nowIso, installId,
              ],
            });
            if (existingByLegacy) {
              updateStmts.push({ sql: 'DELETE FROM android_devices WHERE install_id = ?', args: [legacyInstallId] });
            }
          }
          updateStmts.push({ sql: 'SELECT COUNT(*) AS total FROM android_devices' });
          const updateRes = await tursoPipeline(updateStmts);
          const countRows = updateRes[updateRes.length - 1] || [];
          totalDevices = countRows[0] ? Number(countRows[0].total) : null;
        }
        stored = true;
      } catch (e) {
        tursoError = e.message || 'Turso error';
      }
    }

    let notified = false;
    if (event === 'install' || event === 'update') {
      const label = formatDeviceLabel(manufacturer, brand, model);
      const shortId = installId.slice(0, 12);
      const totalLine = totalDevices !== null ? ` (#${totalDevices})` : '';
      const locStr = [city, country].filter(Boolean).join(', ') || '-';
      let msg = '';
      if (event === 'install') {
        msg = [
          `📱 <b>Install Baru Bre Music</b>${htmlEsc(totalLine)}`,
          `• Perangkat: <b>${htmlEsc(label)}</b>${device ? ` (${htmlEsc(device)})` : ''}`,
          `• Android: ${htmlEsc(androidVersion || '?')}${sdkInt ? ` (SDK ${sdkInt})` : ''}`,
          `• Aplikasi: v${htmlEsc(appVersion || '?')}${versionCode ? ` (${versionCode})` : ''}`,
          `• IP: <code>${htmlEsc(ip || '-')}</code>`,
          `• Lokasi / Bahasa: ${htmlEsc(locStr)} / ${htmlEsc(locale || '-')}`,
          screen ? `• Layar: ${htmlEsc(screen)}` : '',
          `• ID: <code>${htmlEsc(shortId)}</code> · ${htmlEsc(formatWibTime(nowIso))}`,
        ].filter(Boolean).join('\n');
      } else {
        msg = [
          `🔄 <b>Update APK Bre Music</b>`,
          `• Perangkat: <b>${htmlEsc(label)}</b>`,
          `• Versi: ${prevAppVersion ? `v${htmlEsc(prevAppVersion)} → ` : ''}<b>v${htmlEsc(appVersion || '?')}</b>${versionCode ? ` (${versionCode})` : ''}`,
          `• Android: ${htmlEsc(androidVersion || '?')}${sdkInt ? ` (SDK ${sdkInt})` : ''}`,
          `• IP: <code>${htmlEsc(ip || '-')}</code> · ${htmlEsc(locStr)}${totalDevices !== null ? ` · Total: ${totalDevices}` : ''}`,
          `• ID: <code>${htmlEsc(shortId)}</code> · ${htmlEsc(formatWibTime(nowIso))}`,
        ].join('\n');
      }
      try {
        notified = await sendTelegramMessage(msg);
      } catch {}
    }

    if (tursoError && !notified) {
      return res.status(503).json({ ok: false, error: tursoError });
    }
    if (!tursoError) {
      if (deviceDedup.size > 1000) {
        const firstKey = deviceDedup.keys().next().value;
        if (firstKey !== undefined) deviceDedup.delete(firstKey);
      }
      deviceDedup.set(dedupKey, nowMs);
    }

    res.json({
      ok: true,
      event,
      stored,
      notified,
      totalDevices,
      ...(tursoError ? { warning: tursoError } : {}),
    });
  } catch (e) {
    res.status(500).json({ error: e.message || 'device register failed' });
  }
});

app.get('/api/admin/devices', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    const secret = String(process.env.ADMIN_SECRET || '').trim();
    if (!secret) return res.status(503).json({ error: 'ADMIN_SECRET is not configured' });
    const hdr = req.headers || {};
    const bearer = String(hdr.authorization || '').replace(/^Bearer\s+/i, '').trim();
    const provided = String(hdr['x-admin-secret'] || bearer || (req.query && req.query.key) || '').trim();
    if (!timingSafeEqualStr(provided, secret)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (!tursoConfig()) {
      return res.status(503).json({ error: 'Turso is not configured' });
    }

    await ensureTursoDeviceSchema();
    const rawLimit = req.query && req.query.limit;
    const limit = rawLimit !== undefined && rawLimit !== '' ? cleanInt(rawLimit, 1, 200) : 50;
    const cutoff24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const cutoff7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

    const [summaryRows, brandRows, androidRows, appRows, devices] = await tursoPipeline([
      {
        sql: `SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN last_seen >= ? THEN 1 ELSE 0 END) AS active_24h,
          SUM(CASE WHEN last_seen >= ? THEN 1 ELSE 0 END) AS active_7d,
          COALESCE(SUM(launches), 0) AS total_launches
        FROM android_devices`,
        args: [cutoff24h, cutoff7d],
      },
      {
        sql: `SELECT COALESCE(NULLIF(manufacturer, ''), NULLIF(brand, ''), 'Unknown') AS name, COUNT(*) AS count
        FROM android_devices GROUP BY name ORDER BY count DESC LIMIT 15`,
      },
      {
        sql: `SELECT COALESCE(NULLIF(android_version, ''), 'Unknown') AS version, COUNT(*) AS count
        FROM android_devices GROUP BY version ORDER BY count DESC LIMIT 15`,
      },
      {
        sql: `SELECT COALESCE(NULLIF(app_version, ''), 'Unknown') AS version, COUNT(*) AS count
        FROM android_devices GROUP BY version ORDER BY count DESC LIMIT 15`,
      },
      {
        sql: `SELECT install_id, manufacturer, brand, model, device, android_version, sdk_int,
          app_version, version_code, locale, screen, country, city, ip, first_seen, last_seen, launches
        FROM android_devices ORDER BY last_seen DESC LIMIT ?`,
        args: [limit],
      },
    ]);

    const s = summaryRows[0] || {};
    const payload = {
      summary: {
        totalDevices: Number(s.total || 0),
        active24h: Number(s.active_24h || 0),
        active7d: Number(s.active_7d || 0),
        totalLaunches: Number(s.total_launches || 0),
      },
      byBrand: brandRows,
      byAndroid: androidRows,
      byAppVersion: appRows,
      devices,
    };

    if (String((req.query && req.query.view) || '').toLowerCase() === 'html') {
      const rowsHtml = devices.map((d, i) => {
        const loc = [d.city, d.country].filter(Boolean).join(', ') || '-';
        return `<tr>
        <td>${i + 1}</td>
        <td><b>${htmlEsc(formatDeviceLabel(d.manufacturer, d.brand, d.model))}</b><div class="sub">${htmlEsc(String(d.install_id || '').slice(0, 12))} · ${htmlEsc(d.device || '-')}</div></td>
        <td>Android ${htmlEsc(d.android_version || '?')} <span class="sub">(SDK ${Number(d.sdk_int || 0)})</span></td>
        <td>v${htmlEsc(d.app_version || '?')} <span class="sub">(${Number(d.version_code || 0)})</span></td>
        <td><code>${htmlEsc(d.ip || '-')}</code><div class="sub">${htmlEsc(loc)} · ${htmlEsc(d.locale || '-')}</div></td>
        <td>${Number(d.launches || 1)}×</td>
        <td>${htmlEsc(formatWibTime(d.first_seen))}</td>
        <td>${htmlEsc(formatWibTime(d.last_seen))}</td>
      </tr>`;
      }).join('');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.send(`<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bre Music · Android Devices</title>
<style>body{margin:0;padding:20px;background:#0e0e0e;color:#f3f3f3;font-family:system-ui,-apple-system,Segoe UI,sans-serif}h1{margin:0 0 16px;font-size:22px}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;margin-bottom:20px}.card{background:#181818;border:1px solid #2a2a2a;border-radius:12px;padding:14px}.card b{display:block;font-size:24px;color:#1ed760}.card span{font-size:12px;color:#aaa}.wrap{overflow-x:auto;background:#161616;border:1px solid #2a2a2a;border-radius:12px}table{width:100%;border-collapse:collapse;font-size:13px}th,td{padding:10px 12px;text-align:left;border-bottom:1px solid #242424}th{color:#aaa;font-weight:600;background:#1b1b1b}.sub{font-size:11px;color:#999}code{font-family:ui-monospace,Consolas,monospace;font-size:12px;color:#9be7b5}</style>
</head><body><h1>Bre Music · Perangkat Android</h1>
<div class="cards">
  <div class="card"><b>${payload.summary.totalDevices}</b><span>Total Device Unik</span></div>
  <div class="card"><b>${payload.summary.active24h}</b><span>Aktif 24 Jam</span></div>
  <div class="card"><b>${payload.summary.active7d}</b><span>Aktif 7 Hari</span></div>
  <div class="card"><b>${payload.summary.totalLaunches}</b><span>Total Kunjungan</span></div>
</div>
<div class="wrap"><table><thead><tr><th>#</th><th>Perangkat</th><th>Android</th><th>Versi APK</th><th>IP &amp; Lokasi</th><th>Buka</th><th>Install</th><th>Terakhir Aktif</th></tr></thead><tbody>${rowsHtml || '<tr><td colspan="8">Belum ada perangkat tercatat.</td></tr>'}</tbody></table></div></body></html>`);
    }

    res.json(payload);
  } catch (e) {
    res.status(500).json({ error: e.message || 'failed to query devices' });
  }
});

app.use((req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => console.log(`Bre Music running on :${PORT}`));
}
module.exports = app;
