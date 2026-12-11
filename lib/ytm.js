/* Bre Music — YouTube Music InnerTube client, parsers & catalog/podcast routes */
const { sanitizeLang, sanitizeRegion, cached, displayTitle } = require('./utils');
const { translateBatch } = require('./translate');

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

// YouTube Music InnerTube rejects unsupported hl codes (e.g. jw, su) with HTTP 400.
// Map known regional/legacy codes to supported YTM hl and auto-fallback on 400/404.
const YTM_HL_MAP = { jw: 'id', su: 'id', tl: 'fil', he: 'iw', no: 'nb' };
const _ytmUnsupportedHl = new Set();

function resolveYtmHl(hl) {
  const raw = sanitizeLang(hl, 'id');
  const mapped = YTM_HL_MAP[raw] || raw;
  return _ytmUnsupportedHl.has(mapped) ? 'id' : mapped;
}

async function yt(endpoint, body = {}, query = '', hl = 'id', gl = 'ID') {
  const lang = resolveYtmHl(hl);
  const reg = sanitizeRegion(gl, 'ID');
  const run = async (useHl, useGl) => {
    const ctx = (useHl === CONTEXT.client.hl && useGl === CONTEXT.client.gl)
      ? CONTEXT
      : { client: { ...CONTEXT.client, hl: useHl, gl: useGl } };
    return fetch(`${YTM}/${endpoint}?prettyPrint=false${query}`, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify({ context: ctx, ...body }),
    });
  };
  let res = await run(lang, reg);
  if (!res.ok && reg === 'ZZ' && (res.status === 400 || res.status === 404)) {
    res = await run(lang, 'US');
  }
  if (!res.ok && lang !== 'id' && (res.status === 400 || res.status === 404)) {
    _ytmUnsupportedHl.add(lang);
    res = await run('id', reg === 'ZZ' ? 'US' : reg);
  }
  if (!res.ok && lang !== 'en' && (res.status === 400 || res.status === 404)) {
    res = await run('en', 'US');
  }
  if (!res.ok) throw new Error(`YTM ${endpoint} -> ${res.status}`);
  return res.json();
}

async function translateTitles(items, targetHl, sourceHl) {
  if (!Array.isArray(items) || !items.length) return items;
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
    const tr = await translateBatch(titles, targetHl, sourceHl);
    if (Array.isArray(tr) && tr.length === titles.length) {
      return items.map((it, i) => {
        const pos = idxs.indexOf(i);
        return pos >= 0 && tr[pos] ? { ...it, title: tr[pos] } : it;
      });
    }
  } catch {}
  return items;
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
  return translateTitles(items, raw, effective);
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
  const out = [];
  if (!o || !o.runs) return out;
  for (const r of o.runs) {
    const be = r.navigationEndpoint && r.navigationEndpoint.browseEndpoint;
    if (be) out.push({ name: r.text, browseId: be.browseId });
  }
  return out;
}

function upscale(url) {
  if (!url) return url;
  if (url.includes('googleusercontent.com')) return url.replace(/=w\d+-h\d+.*$/, '=w544-h544-l90-rj');
  return url;
}

function thumbs(o) {
  const t = findAll(o, 'thumbnails')
    .flat()
    .filter((x) => x && x.url);
  if (!t.length) return null;
  const best = t.reduce((a, b) => ((b.width || 0) >= (a.width || 0) ? b : a));
  return upscale(best.url);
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
  const type = videoId ? 'song' : navInfo.browseType || 'song';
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
  const fixed = findFirst(r, 'musicResponsiveListItemFixedColumnRenderer');
  if (fixed) item.duration = normalizeDuration(text(fixed.text));
  if (videoId && findFirst(r, 'musicVideoType') === 'MUSIC_VIDEO_TYPE_PODCAST_EPISODE') {
    item.podcast = true;
    const parts = subtitle.split(/\s*[\u2022\u00b7]\s*/).filter(Boolean);
    if (parts.length > 1) item.artist = parts[parts.length - 1];
  }
  return item;
}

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

/* ---------------- continuation helpers ---------------- */
function continuationCommandToken(item) {
  return item
    && item.continuationEndpoint
    && item.continuationEndpoint.continuationCommand
    && item.continuationEndpoint.continuationCommand.token;
}
function continuationToken(d) {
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
  const legacy = findFirst(d, 'nextContinuationData');
  if (legacy && legacy.continuation) return legacy.continuation;
  return null;
}
function continuationContents(d) {
  const append = findFirst(d, 'appendContinuationItemsAction');
  if (append && Array.isArray(append.continuationItems)) return append.continuationItems;
  const legacy = findFirst(d, 'sectionListContinuation');
  if (legacy && Array.isArray(legacy.contents)) return legacy.contents;
  const anyItems = findFirst(d, 'continuationItems');
  if (Array.isArray(anyItems)) return anyItems;
  return [];
}

const SEARCH_PARAMS = {
  songs: 'EgWKAQIIAWoMEA4QChADEAQQCRAF',
  videos: 'EgWKAQIQAWoMEA4QChADEAQQCRAF',
  albums: 'EgWKAQIYAWoMEA4QChADEAQQCRAF',
  artists: 'EgWKAQIgAWoMEA4QChADEAQQCRAF',
  playlists: 'EgeKAQQoAEABagwQDhAKEAMQBBAJEAU=',
  podcasts: 'EgWKAQJQAWoMEA4QChADEAQQCRAF',
  episodes: 'EgWKAQJIAWoMEA4QChADEAQQCRAF',
};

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

async function browsePage(rawId, params, hl = 'id', gl = 'ID') {
  let id = rawId || '';
  if (/^(PL|RDCLAK|VLPL|OLAK)/.test(id) && !id.startsWith('VL')) id = 'VL' + id;
  const body = { browseId: id };
  if (params) body.params = params;
  const d = await yt('browse', body, '', hl, gl);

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
          const more = await yt('browse', { continuation: tok }, '', hl, gl);
          const seen = new Set(episodes.map((e) => e.videoId));
          for (const e of findAll(more, 'musicMultiRowListItemRenderer').map(parseMultiRow).filter(Boolean)) {
            if (!seen.has(e.videoId)) { seen.add(e.videoId); episodes.push(e); }
          }
        }
      } catch {}
    }
  }

  let playlistId = null;
  const wpe = findFirst(d, 'watchPlaylistEndpoint');
  if (wpe) playlistId = wpe.playlistId;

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

  let sections = [];
  const sl = findFirst(d, 'sectionListRenderer');
  if (sl) sections = parseSections(sl.contents).filter((s) => !s.list || !tracks.length);
  if (tracks.length) sections = sections.filter((s) => !(s.list && s.items[0] && s.items[0].videoId === tracks[0].videoId));

  const grids = findAll(d, 'gridRenderer');
  for (const g of grids) {
    const items = (g.items || [])
      .map((c) => (c.musicTwoRowItemRenderer ? parseTwoRow(c.musicTwoRowItemRenderer) : null))
      .filter(Boolean);
    if (items.length) sections.push({ title: text(findFirst(g.header || {}, 'title') || {}), items });
  }

  if (header && !header.thumbnail && tracks[0]) header.thumbnail = tracks[0].thumbnail;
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

async function fetchChartsSections(hl, gl) {
  const effGl = gl === 'ZZ' ? 'US' : gl;
  let d = await yt('browse', { browseId: 'FEmusic_charts', formData: { selectedValues: [gl] } }, '', hl, effGl);
  let sl = findFirst(d, 'sectionListRenderer');
  let sections = sl ? parseSections(sl.contents) : [];
  if (!sections.length) {
    d = await yt('browse', { browseId: 'FEmusic_charts' }, '', hl, effGl);
    sl = findFirst(d, 'sectionListRenderer');
    sections = sl ? parseSections(sl.contents) : [];
  }
  return localizeItemTitles(sections, hl);
}

function registerYtmRoutes(app) {
  app.get('/api/home', async (req, res) => {
    try {
      const hl = sanitizeLang(req.query.hl, 'id');
      const gl = sanitizeRegion(req.query.gl, 'ID');
      const data = await cached(`home_${hl}_${gl}`, 10 * 60 * 1000, async () => {
        const effGl = gl === 'ZZ' ? 'US' : gl;
        const [d, chartSecs] = await Promise.all([
          yt('browse', { browseId: 'FEmusic_home' }, '', hl, effGl),
          fetchChartsSections(hl, gl).catch(() => []),
        ]);
        let sections = [];
        const sl = findFirst(d, 'sectionListRenderer');
        if (sl) sections = parseSections(sl.contents);
        let token = continuationToken(d) ||
          (sl && sl.continuations && sl.continuations[0] && sl.continuations[0].nextContinuationData
            && sl.continuations[0].nextContinuationData.continuation);
        let n = 0;
        while (token && n < 3) {
          const d2 = await yt('browse', { continuation: token }, '', hl, effGl);
          const added = continuationContents(d2);
          if (!added.length) break;
          sections = sections.concat(parseSections(added));
          token = continuationToken(d2);
          n++;
        }
        sections = await localizeItemTitles(sections, hl);
        // Prepend regional chart shelves so Home reflects the selected country immediately
        if (Array.isArray(chartSecs) && chartSecs.length) {
          const regional = chartSecs.filter((s) => s && Array.isArray(s.items) && s.items.length).slice(0, 2);
          sections = regional.concat(sections);
        }
        return { sections, region: gl };
      });
      res.json(data);
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  app.get('/api/charts', async (req, res) => {
    try {
      const hl = sanitizeLang(req.query.hl, 'id');
      const gl = sanitizeRegion(req.query.gl, 'ID');
      const data = await cached(`charts_${hl}_${gl}`, 30 * 60 * 1000, async () => {
        const sections = await fetchChartsSections(hl, gl);
        return { sections, region: gl };
      });
      res.json(data);
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  app.get('/api/moods', async (req, res) => {
    try {
      const hl = sanitizeLang(req.query.hl, 'id');
      const gl = sanitizeRegion(req.query.gl, 'ID');
      const data = await cached(`moods_${hl}_${gl}`, 60 * 60 * 1000, async () => {
        const d = await yt('browse', { browseId: 'FEmusic_moods_and_genres' }, '', hl, gl);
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

  app.get('/api/search', async (req, res) => {
    try {
      const q = String(req.query.q || '').trim();
      if (!q) return res.json({ sections: [] });
      const filter = req.query.filter;
      const hl = sanitizeLang(req.query.hl, 'id');
      const gl = sanitizeRegion(req.query.gl, 'ID');
      const body = { query: q };
      if (filter && SEARCH_PARAMS[filter]) body.params = SEARCH_PARAMS[filter];
      const d = await yt('search', body, '', hl, gl);
      const sections = [];
      const shelves = findAll(d, 'musicShelfRenderer');
      for (const shelf of shelves) {
        const items = (shelf.contents || [])
          .map((c) => (c.musicResponsiveListItemRenderer ? parseListItem(c.musicResponsiveListItemRenderer) : null))
          .filter((x) => x && x.title);
        if (items.length) sections.push({ title: text(shelf.title), items });
      }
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
      const gl = sanitizeRegion(req.query.gl, 'ID');
      const d = await yt('music/get_search_suggestions', { input: req.query.q || '' }, '', hl, gl);
      const sugg = findAll(d, 'searchSuggestionRenderer').map((s) => text(s.suggestion));
      res.json({ suggestions: sugg });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  app.get('/api/next', async (req, res) => {
    try {
      const hl = sanitizeLang(req.query.hl, 'id');
      const gl = sanitizeRegion(req.query.gl, 'ID');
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
      const d = await yt('next', body, '', hl, gl);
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
      const gl = sanitizeRegion(req.query.gl, 'ID');
      const d = await yt('browse', { browseId: req.query.browseId }, '', hl, gl);
      const sl = findFirst(d, 'sectionListRenderer');
      let sections = sl ? parseSections(sl.contents) : [];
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
      sections = sections.filter((x) => x.items && x.items.length);
      res.json({ sections });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  app.get('/api/podcasts', async (req, res) => {
    try {
      const hl = sanitizeLang(req.query.hl, 'id');
      const gl = sanitizeRegion(req.query.gl, 'ID');
      const baseLang = hl.split('-')[0].toLowerCase();
      const useIdTopics = baseLang === 'id' || baseLang === 'ms' || baseLang === 'jw' || baseLang === 'su';
      const topics = useIdTopics ? PODCAST_TOPICS.id : PODCAST_TOPICS.en;
      const srcTopicLang = useIdTopics ? 'id' : 'en';
      const data = await cached(`podcasts_${hl}_${gl}`, 30 * 60 * 1000, async () => {
        const out = await Promise.all(topics.map(async ([title, q]) => {
          try {
            const d = await yt('search', { query: q, params: SEARCH_PARAMS.podcasts }, '', hl, gl);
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
        const filtered = out.filter(Boolean);
        return baseLang !== srcTopicLang ? translateTitles(filtered, hl, srcTopicLang) : filtered;
      });
      res.json({ sections: data });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  app.get('/api/browse', async (req, res) => {
    try {
      const hl = sanitizeLang(req.query.hl, 'id');
      const gl = sanitizeRegion(req.query.gl, 'ID');
      res.json(await browsePage(req.query.id, req.query.params, hl, gl));
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });
}

module.exports = {
  YTM,
  CONTEXT,
  HEADERS,
  yt,
  resolveYtmHl,
  normalizeDuration,
  findAll,
  findFirst,
  text,
  parseListItem,
  parseTwoRow,
  parseSections,
  SEARCH_PARAMS,
  localizeItemTitles,
  registerYtmRoutes,
};
