/* Bre Music — Media utilities (SponsorBlock, MP3 download, Spotify import, URL resolver, thumb proxy) */
const { fetchTimeout, createRateLimiter } = require('./utils');
const { yt, findAll, findFirst, parseListItem, SEARCH_PARAMS } = require('./ytm');

const importLimiter = createRateLimiter({ windowMs: 60000, max: 15 });
const downloadLimiter = createRateLimiter({ windowMs: 60000, max: 15 });

const LOADER_API = 'https://loader.to/ajax/download.php';
const DL_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const LOADER_API_KEY = process.env.LOADER_API_KEY || '';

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

function registerMediaRoutes(app) {
  app.get('/api/sponsorblock', async (req, res) => {
    try {
      const vid = String(req.query.videoId || '').trim();
      if (!/^[\w-]{6,20}$/.test(vid)) return res.json({ segments: [] });
      const cats = encodeURIComponent(JSON.stringify(['sponsor', 'selfpromo', 'interaction', 'intro', 'outro', 'music_offtopic']));
      const r = await fetchTimeout(`https://sponsor.ajay.app/api/skipSegments?videoID=${encodeURIComponent(vid)}&categories=${cats}`, {}, 5000);
      if (r.status === 404 || !r.ok) return res.json({ segments: [] });
      const arr = await r.json();
      const segments = (Array.isArray(arr) ? arr : [])
        .filter((s) => s && s.actionType === 'skip' && Array.isArray(s.segment))
        .filter((s) => s.locked === 1 || s.locked === true || typeof s.votes !== 'number' || s.votes >= 0)
        .map((s) => ({ category: s.category, start: Number(s.segment[0]), end: Number(s.segment[1]) }))
        .filter((s) => Number.isFinite(s.start) && Number.isFinite(s.end) && s.end > s.start && s.start >= 0)
        .sort((a, b) => a.start - b.start);
      res.json({ segments });
    } catch {
      res.json({ segments: [] });
    }
  });

  app.get('/api/download-start', downloadLimiter, async (req, res) => {
    const videoId = String(req.query.videoId || '');
    if (!/^[\w-]{6,20}$/.test(videoId)) return res.status(400).json({ error: 'bad id' });
    try {
      const target = encodeURIComponent('https://www.youtube.com/watch?v=' + videoId);
      const u = `${LOADER_API}?format=mp3&url=${target}${LOADER_API_KEY ? `&apikey=${encodeURIComponent(LOADER_API_KEY)}` : ''}`;
      const r = await fetchTimeout(u, { headers: { 'User-Agent': DL_UA, Referer: 'https://loader.to/' } }, 10000);
      if (!r.ok) {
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

  app.get('/api/download-progress', async (req, res) => {
    const purl = String(req.query.progressUrl || '');
    try {
      const pu = new URL(purl);
      const PROGRESS_HOSTS = ['loader.to', 'savenow.to', 'affadaffa.com', 'oceansaver.in'];
      const host = pu.hostname;
      const okHost = pu.protocol === 'https:'
        && PROGRESS_HOSTS.some((h) => host === h || host.endsWith('.' + h));
      if (!okHost) return res.status(400).json({ error: 'bad progress url' });
      const r = await fetchTimeout(purl, { headers: { 'User-Agent': DL_UA } }, 8000);
      if (!r.ok) throw new Error(`progress -> ${r.status}`);
      const d = await r.json();
      const progress = Number(d.progress) || 0;
      const url = d.download_url || null;
      const done = (d.success === 1 || d.success === true) && !!url;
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

  app.get('/api/resolve', async (req, res) => {
    try {
      const raw = String(req.query.url || '').trim();
      let u;
      try { u = new URL(raw.includes('://') ? raw : 'https://' + raw); } catch { return res.status(400).json({ error: 'Invalid URL' }); }
      const host = u.hostname.toLowerCase();
      if (host === 'open.spotify.com' || host.endsWith('.spotify.com')) {
        const sm = u.pathname.match(/\/(?:intl-[a-z-]+\/)?(playlist|album|track)\/([A-Za-z0-9]{10,32})/);
        if (sm) return res.json({ kind: 'spotify', type: sm[1], id: sm[2] });
        return res.status(400).json({ error: 'Paste a public Spotify playlist, album, or track link.' });
      }
      // Bre Music own share / room links
      const hashStr = String(u.hash || '');
      const bmSong = hashStr.match(/^#\/song\/([\w-]{6,20})$/);
      if (bmSong) return res.json({ kind: 'song', videoId: bmSong[1], playlistId: null });
      const bmRoom = hashStr.match(/^#\/room\/([A-Za-z0-9]{6})$/);
      if (bmRoom) return res.json({ kind: 'room', code: bmRoom[1].toUpperCase() });
      const bmPl = hashStr.match(/^#\/sharepl\/([A-Za-z0-9_-]{8,12000})$/);
      if (bmPl) return res.json({ kind: 'sharepl', encoded: bmPl[1] });
      const isYoutube = host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be';
      if (!isYoutube) {
        return res.status(400).json({ error: 'Could not recognize this link. Paste a YouTube Music or Spotify playlist/album/song link.' });
      }
      if (host === 'youtu.be') {
        const vid = u.pathname.replace(/^\/+/, '').split('/')[0];
        const listParam = u.searchParams.get('list');
        const safeList = listParam && /^[\w-]{4,80}$/.test(listParam) ? listParam : null;
        if (/^[\w-]{6,20}$/.test(vid)) return res.json({ kind: 'song', videoId: vid, playlistId: safeList });
      }
      const rawList = u.searchParams.get('list') || '';
      const rawV = u.searchParams.get('v') || '';
      const list = /^[\w-]{4,80}$/.test(rawList) ? rawList : null;
      const v = /^[\w-]{6,20}$/.test(rawV) ? rawV : null;
      const m = u.pathname.match(/\/(playlist|channel|browse|watch)\/?([^/]*)?/);
      const pathId = m && m[2] && /^[\w-]{4,80}$/.test(m[2]) ? m[2] : null;
      if (list && !v) return res.json({ kind: 'playlist', id: list });
      if (v) return res.json({ kind: 'song', videoId: v, playlistId: list || null });
      if (m && m[1] === 'channel' && pathId) return res.json({ kind: 'artist', id: pathId });
      if (m && m[1] === 'browse' && pathId) return res.json({ kind: pathId.startsWith('MPRE') ? 'album' : 'playlist', id: pathId });
      return res.status(400).json({ error: 'Could not recognize this link. Paste a YouTube Music or Spotify playlist/album/song link.' });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  app.get('/api/spotify-import', importLimiter, async (req, res) => {
    try {
      const type = String(req.query.type || '').toLowerCase();
      const id = String(req.query.id || '').trim();
      if (!['playlist', 'album', 'track'].includes(type) || !/^[A-Za-z0-9]{10,32}$/.test(id)) {
        return res.status(400).json({ error: 'Invalid Spotify link' });
      }
      const r = await fetchTimeout(`https://open.spotify.com/embed/${type}/${id}`, {
        headers: {
          'User-Agent': DL_UA,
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

  app.get('/api/thumb', async (req, res) => {
    try {
      const THUMB_HOSTS = ['ytimg.com', 'ggpht.com', 'googleusercontent.com'];
      const isAllowedThumbUrl = (candidate) => {
        try {
          const parsed = new URL(candidate);
          const h = parsed.hostname.toLowerCase();
          return (parsed.protocol === 'https:' || parsed.protocol === 'http:')
            && THUMB_HOSTS.some((d) => h === d || h.endsWith('.' + d));
        } catch { return false; }
      };
      const raw = String(req.query.url || '');
      if (!isAllowedThumbUrl(raw)) return res.status(400).end();
      const r = await fetchTimeout(raw, {
        headers: { 'User-Agent': 'Mozilla/5.0 BreMusicThumb/1.0', Accept: 'image/*' },
        redirect: 'follow',
      }, 6000);
      if (!r.ok) return res.status(502).end();
      if (r.url && !isAllowedThumbUrl(r.url)) return res.status(400).end();
      const ct = String(r.headers.get('content-type') || 'image/jpeg').toLowerCase();
      if (!ct.startsWith('image/')) return res.status(415).end();
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length > 4 * 1024 * 1024) return res.status(413).end();
      res.setHeader('Content-Type', ct.split(';')[0]);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.send(buf);
    } catch {
      res.status(500).end();
    }
  });
}

module.exports = { registerMediaRoutes };
