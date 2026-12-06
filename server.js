/* Bre Music - backend proxy for YouTube Music InnerTube API + LRCLIB lyrics */
const express = require('express');
const path = require('path');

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

async function yt(endpoint, body = {}, query = '', hl = 'id') {
  const lang = sanitizeLang(hl, 'id');
  const ctx = lang === CONTEXT.client.hl
    ? CONTEXT
    : { client: { ...CONTEXT.client, hl: lang } };
  const res = await fetch(`${YTM}/${endpoint}?prettyPrint=false${query}`, {
    method: 'POST',
    headers: HEADERS,
    body: JSON.stringify({ context: ctx, ...body }),
  });
  if (!res.ok) throw new Error(`YTM ${endpoint} -> ${res.status}`);
  return res.json();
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
  if (info.browseType === 'album' || info.browseType === 'playlist' || info.browseType === 'artist') type = info.browseType;
  else if (info.videoId) type = 'song';
  else if (info.playlistId || info.watchPlaylist) type = 'playlist';
  const item = {
    type,
    title: text(r.title),
    subtitle: text(r.subtitle),
    thumbnail: thumbs(r.thumbnailRenderer),
    artists: runsInfo(r.subtitle),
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
  return item;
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
      return { sections: sl ? parseSections(sl.contents) : [] };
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
      return { categories: cats.filter((c) => c.browseId) };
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
      sections.unshift({
        title: 'Top result',
        items: [
          {
            type: info.videoId ? 'song' : info.browseType || 'song',
            title: text(top.title),
            subtitle: text(top.subtitle),
            thumbnail: thumbs(top.thumbnail),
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
    const d = await yt('music/get_search_suggestions', { input: req.query.q || '' });
    const sugg = findAll(d, 'searchSuggestionRenderer').map((s) => text(s.suggestion));
    res.json({ suggestions: sugg });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/* queue / radio for a song */
app.get('/api/next', async (req, res) => {
  try {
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
    const d = await yt('next', body);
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
    const d = await yt('browse', { browseId: req.query.browseId });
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
async function browsePage(rawId, params) {
  let id = rawId || '';
  if (/^(PL|RDCLAK|VLPL|OLAK)/.test(id) && !id.startsWith('VL')) id = 'VL' + id;
  const body = { browseId: id };
  if (params) body.params = params;
  const d = await yt('browse', body);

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

  return { header, tracks, sections, playlistId };
}

app.get('/api/browse', async (req, res) => {
  try {
    res.json(await browsePage(req.query.id, req.query.params));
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

/* ---------------- lyrics: multi-strategy matcher ----------------
   YouTube Music (direct browseId or resolved via videoId)
   -> LRCLIB (exact + multi-variant fuzzy) -> NetEase (synced/plain)
   -> Textyl (synced) -> Kugou (synced) -> lyrics.ovh (plain)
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
    .replace(/\((feat|ft|with|prod)[^)]*\)/gi, '')
    .replace(/\[(feat|ft|with|prod)[^\]]*\]/gi, '')
    .replace(/\((official|lyric|lyrics|lirik|audio|video|visualizer|music video|mv|hd|4k|remaster(ed)?( \d{4})?|live|acoustic|explicit|clean|from\s+the[^)]*|from\s+"[^"]*"|ost[^)]*|original\s+soundtrack[^)]*|soundtrack[^)]*|cover[^)]*|remix[^)]*|slowed[^)]*|speed\s*up[^)]*|sped\s*up[^)]*|nightcore[^)]*|karaoke[^)]*|full\s+album[^)]*)[^)]*\)/gi, '')
    .replace(/\[[^\]]*(official|lyric|lirik|audio|video|remaster|visualizer|live|mv|ost|soundtrack|cover|remix|slowed|sped|karaoke)[^\]]*\]/gi, '')
    .replace(/[\(\[]\s*(4k|hd|hq|8d( audio)?|1080p|720p)\s*[\)\]]/gi, '')
    .replace(/\s*\|\s*.*$/g, '')
    .replace(/\s*-\s*(official|lyric|lyrics|lirik|audio|video|visualizer|topic|cover).*/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}
function bareTitle(t) {
  return cleanTitle(t)
    .replace(/\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\s+(?:feat\.?|ft\.?|with)\s+.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}
const META_NOISE_RE = /^(lagu|song|video|single|ep|album|track|playlist|artist|artis|music|musik|\d{1,2}[:.]\d{2}(?:[:.]\d{2})?|\d{4}|\d[\d.,\s]*(?:k|m|b|rb|jt|miliar)?\s*(?:views?|plays?|pemutaran|ditonton|x\s*ditonton|kali\s*diputar)?)$/i;
function cleanArtistRaw(a) {
  const parts = String(a || '').split(/\s*[•·]\s*/).map((s) => s.trim()).filter(Boolean);
  const picked = parts.find((p) => !META_NOISE_RE.test(p)) || parts[0] || '';
  return picked.replace(/\s*-\s*topic$/i, '').trim();
}
function primaryArtist(a) {
  return cleanArtistRaw(a)
    .split(/\s*[,&]\s*|\s+(?:feat\.?|ft\.?|with|x|vs\.?)\s+/i)[0]
    .replace(/\s*-\s*topic$/i, '')
    .trim();
}
function norm(x) {
  return String(x || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]+/g, ' ').trim();
}
function simScore(a, b) {
  a = norm(a); b = norm(b);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.includes(b) || b.includes(a)) return 0.85;
  const aw = new Set(a.split(' ')), bw = new Set(b.split(' '));
  let hit = 0;
  for (const w of aw) if (bw.has(w)) hit++;
  return hit / Math.max(aw.size, bw.size);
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
    const lyr = String(j.lyrics || '').replace(/\r\n/g, '\n').trim();
    return lyr.length > 24 ? lyr : null;
  } catch { return null; }
}

async function neteaseLyrics(title, artist) {
  try {
    const q = `${title} ${artist}`.trim();
    if (!q) return null;
    const r = await fetchTimeout(
      `https://music.163.com/api/search/get/web?s=${encodeURIComponent(q)}&type=1&limit=8`,
      { headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://music.163.com/' } }
    );
    if (!r.ok) return null;
    const j = await r.json();
    const songs = (((j.result || {}).songs) || []);
    let best = null, bestScore = 0;
    for (const song of songs) {
      const an = (song.artists || []).map((a) => a.name).join(' ');
      const score = simScore(song.name, title) * 2 + simScore(an, artist);
      if (score > bestScore) { bestScore = score; best = song; }
    }
    if (!best || bestScore < 1.4) return null;
    const lr = await fetchTimeout(
      `https://music.163.com/api/song/lyric?id=${best.id}&lv=1&kv=1&tv=-1`,
      { headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://music.163.com/' } }
    );
    if (!lr.ok) return null;
    const L = await lr.json();
    const synced = (L.lrc && L.lrc.lyric) || '';
    const hasTime = /\[[0-9]+:[0-9]/.test(synced);
    if (hasTime && synced.length > 40) {
      const plain = synced.replace(/\[[^\]]+\]/g, '').replace(/\n{3,}/g, '\n\n').trim();
      return { synced, plain: plain || null };
    }
    const plain = synced.replace(/\[[^\]]+\]/g, '').trim();
    if (plain.length > 24) return { synced: null, plain };
    return null;
  } catch { return null; }
}

async function lrclibGet(title, artist, duration) {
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
    return await r.json();
  } catch { return []; }
}
function pickBest(cands, title, artist, duration) {
  const dur = Number(duration) || 0;
  let best = null, bestScore = 0;
  for (const c of cands) {
    if (!c || c.instrumental || (!c.syncedLyrics && !c.plainLyrics)) continue;
    const tScore = simScore(c.trackName || c.name, title);
    let score = tScore * 2 + simScore(c.artistName, artist);
    if (dur && c.duration) {
      const diff = Math.abs(c.duration - dur);
      if (diff <= 2) score += 1.2;
      else if (diff <= 5) score += 0.6;
      else if (diff > 20) score -= 1;
    }
    if (c.syncedLyrics) score += 0.8;
    if (score > bestScore) { bestScore = score; best = c; }
  }
  if (!best) return null;
  if (bestScore >= 1.4) return best;
  if (simScore(best.trackName || best.name, title) >= 0.85 && bestScore >= 0.95) return best;
  return null;
}

async function textylLyrics(title, artist) {
  const q = `${artist || ''} ${title || ''}`.trim();
  if (!q) return null;
  try {
    const r = await fetchTimeout(`https://api.textyl.co/api/lyrics?q=${encodeURIComponent(q)}`);
    if (!r.ok) return null;
    const arr = await r.json();
    if (!Array.isArray(arr) || arr.length < 4) return null;
    const synced = arr.map((x) => {
      const sec = Number(x.seconds) || 0;
      const m = Math.floor(sec / 60);
      const s = (sec % 60).toFixed(2).padStart(5, '0');
      return `[${m}:${s}]${x.lyrics || ''}`;
    }).join('\n');
    return synced.length > 40 ? synced : null;
  } catch { return null; }
}

async function kugouLyrics(title, artist) {
  const q = `${title || ''} ${artist || ''}`.trim();
  if (!q) return null;
  try {
    const r = await fetchTimeout(
      `https://lyrics.kugou.com/search?ver=1&man=yes&client=pc&keyword=${encodeURIComponent(q)}`,
      { headers: { 'User-Agent': 'Mozilla/5.0' } },
      3500
    );
    if (!r.ok) return null;
    const j = await r.json();
    const cands = Array.isArray(j && j.candidates) ? j.candidates : [];
    let best = null, bestScore = 0;
    for (const c of cands.slice(0, 6)) {
      const score = simScore(c.song, title) * 2 + simScore(c.singer, artist);
      if (score > bestScore) { bestScore = score; best = c; }
    }
    if (!best || bestScore < 1.35) return null;
    const r2 = await fetchTimeout(
      `https://lyrics.kugou.com/download?ver=1&client=pc&id=${encodeURIComponent(best.id)}&accesskey=${encodeURIComponent(best.accesskey)}&fmt=lrc&charset=utf8`,
      { headers: { 'User-Agent': 'Mozilla/5.0' } },
      3500
    );
    if (!r2.ok) return null;
    const j2 = await r2.json();
    if (!j2 || !j2.content) return null;
    const raw = Buffer.from(j2.content, 'base64').toString('utf8').replace(/\r\n/g, '\n').trim();
    const hasTime = /\[\d+:\d+/.test(raw);
    if (hasTime && raw.length > 40) {
      const plain = raw.replace(/\[[^\]]+\]/g, '').replace(/\n{3,}/g, '\n\n').trim();
      return { synced: raw, plain: plain || null };
    }
    return raw.length > 24 ? { synced: null, plain: raw } : null;
  } catch { return null; }
}

async function deezerCanonical(title, artist) {
  const q = `${title || ''} ${artist || ''}`.trim();
  if (!q) return null;
  try {
    const r = await fetchTimeout(`https://api.lyrics.ovh/suggest/${encodeURIComponent(q)}`, {}, 3500);
    if (!r.ok) return null;
    const j = await r.json();
    const list = Array.isArray(j && j.data) ? j.data : [];
    for (const item of list.slice(0, 5)) {
      const t = item.title_short || item.title || '';
      const a = (item.artist && item.artist.name) || '';
      if (!t || !a) continue;
      if (simScore(t, title) >= 0.45 || (artist && simScore(a, artist) >= 0.5)) {
        return { title: t, artist: a, duration: Number(item.duration) || 0 };
      }
    }
    return null;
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
    const ct = cleanTitle(title);
    const bt = bareTitle(title);
    const pa = primaryArtist(artist);
    let tUse = ct || title;
    let aUse = pa || cleanArtistRaw(artist);
    const dash = String(tUse).match(/^(.{2,48}?)\s*[-–—]\s+(.+)$/);
    if (dash && (!aUse || simScore(dash[1], aUse) >= 0.45)) {
      aUse = aUse || dash[1];
      tUse = dash[2];
    }
    const tShort = bt && bt !== tUse ? bt : bareTitle(tUse);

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
    const exactQueries = [
      lrclibGet(tUse, aUse, duration),
      lrclibGet(tUse, aUse, 0),
    ];
    if (tShort && tShort !== tUse) exactQueries.push(lrclibGet(tShort, aUse, duration), lrclibGet(tShort, aUse, 0));
    const [ytmRes, ...exactHits] = await Promise.all([ytmPromise, ...exactQueries]);

    if (ytmRes) {
      if (ytmRes.synced) { synced = ytmRes.synced; plain = ytmRes.plain; source = 'YouTube Music'; }
      else if (ytmRes.plain) { plain = ytmRes.plain; source = 'YouTube Music'; }
    }
    for (const hit of exactHits) {
      if (!hit) continue;
      synced = synced || hit.syncedLyrics || null;
      plain = plain || hit.plainLyrics || null;
      source = synced ? 'LRCLIB' : (source || 'LRCLIB');
      if (synced) break;
    }

    // 3) Fuzzy LRCLIB + NetEase + Kugou + Textyl + lyrics.ovh in parallel when still no synced
    if (!synced) {
      const qTitle = tShort || tUse;
      const [s1, s2, s3, s4, ne, kg, ovh, tx] = await Promise.all([
        lrclibSearch({ track_name: tUse, artist_name: aUse }),
        lrclibSearch({ q: `${qTitle} ${aUse}`.trim() }),
        lrclibSearch({ track_name: qTitle }),
        tShort && tShort !== tUse ? lrclibSearch({ track_name: tShort, artist_name: aUse }) : [],
        neteaseLyrics(qTitle, aUse),
        kugouLyrics(qTitle, aUse),
        plain ? null : lyricsOvh(qTitle, aUse),
        textylLyrics(qTitle, aUse),
      ]);
      const best = pickBest([].concat(s1 || [], s2 || [], s3 || [], s4 || []), qTitle, aUse, duration);
      if (best) {
        synced = best.syncedLyrics || synced;
        plain = plain || best.plainLyrics;
        source = best.syncedLyrics ? 'LRCLIB' : (source || 'LRCLIB');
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
      if (!synced && tx) {
        synced = tx;
        source = 'Textyl';
      }
      if (!synced && !plain && ovh) {
        plain = ovh;
        source = 'lyrics.ovh';
      }
    }

    // 4) Last-resort canonical metadata resolver (Deezer suggest -> re-query LRCLIB & lyrics.ovh)
    if (!synced && !plain) {
      const canon = await deezerCanonical(tShort || tUse, aUse);
      if (canon && (canon.title !== tUse || canon.artist !== aUse)) {
        const [cExact, cSearch, cOvh] = await Promise.all([
          lrclibGet(canon.title, canon.artist, canon.duration || duration),
          lrclibSearch({ q: `${canon.title} ${canon.artist}`.trim() }),
          lyricsOvh(canon.title, canon.artist),
        ]);
        const cHit = cExact || pickBest(cSearch || [], canon.title, canon.artist, canon.duration || duration);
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

async function translateChunkClients5(chunkTexts, target) {
  const body = new URLSearchParams();
  for (const s of chunkTexts) body.append('q', s);
  const u = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=auto&tl=${encodeURIComponent(target)}`;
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

async function translateChunkGtx(chunkTexts, target) {
  const joined = chunkTexts.join('\n');
  const u = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(target)}&dt=t`;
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

async function translateChunkMyMemory(chunkTexts, target) {
  const joined = chunkTexts.join('\n');
  if (joined.length > 480) throw new Error('mymemory chunk too long');
  const lang = target.split('-')[0];
  const u = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(joined)}&langpair=autodetect|${encodeURIComponent(lang)}`;
  const r = await fetchTimeout(u, { headers: { 'User-Agent': TR_UA } }, 5000);
  if (!r.ok) throw new Error(`mymemory -> ${r.status}`);
  const j = await r.json();
  const txt = j && j.responseData && j.responseData.translatedText;
  if (!txt || /MYMEMORY WARNING/i.test(txt)) throw new Error('mymemory limit');
  const split = String(txt).split('\n').map((x) => x.trim());
  return chunkTexts.map((orig, i) => split[i] || orig);
}

async function translateBatch(uniqueLines, target) {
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
        res = await provider(texts, target);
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
    const rawLines = Array.isArray(req.body && req.body.lines) ? req.body.lines : [];
    if (!target || !rawLines.length) return res.status(400).json({ error: 'target and lines required' });
    const lines = rawLines.slice(0, 350).map((x) => String(x ?? '').replace(/\r/g, '').replace(/\n+/g, ' ').trim());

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

    const cacheKey = `${target}:${uniqueLines.join('\u0001')}`;
    let translatedUnique = translateCache.get(cacheKey);
    if (!translatedUnique) {
      translatedUnique = await translateBatch(uniqueLines, target);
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
    const host = u.hostname;
    const ok =
      host.endsWith('ytimg.com') ||
      host.endsWith('ggpht.com') ||
      host.endsWith('googleusercontent.com');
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

app.use((req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => console.log(`Bre Music running on :${PORT}`));
}
module.exports = app;
