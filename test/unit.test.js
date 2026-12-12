const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const {
  sanitizeLang,
  sanitizeRegion,
  safeCoverUrl,
  displayTitle,
  cleanField,
  cleanInt,
  htmlEsc,
  createRateLimiter,
} = require('../lib/utils');
const { cleanTitle, bareTitle, simScore, titleSim, artistSim } = require('../lib/lyrics');
const { resolveYtmHl, normalizeDuration, parseListItem, parseTwoRow } = require('../lib/ytm');
const { isValidCode, sanitizeRoomTrack } = require('../lib/social');
const app = require('../server');

/* ================= Unit Tests: Utils ================= */
test('utils: sanitizeLang and sanitizeRegion validate strictly', () => {
  assert.equal(sanitizeLang('id'), 'id');
  assert.equal(sanitizeLang('zh-CN'), 'zh-CN');
  assert.equal(sanitizeLang('../../etc/passwd', 'en'), 'en');
  assert.equal(sanitizeLang('<script>', 'id'), 'id');

  assert.equal(sanitizeRegion('jp'), 'JP');
  assert.equal(sanitizeRegion('ZZ'), 'ZZ');
  assert.equal(sanitizeRegion('INVALID', 'ID'), 'ID');
  assert.equal(sanitizeRegion('"; DROP TABLE', 'ID'), 'ID');
});

test('utils: safeCoverUrl, htmlEsc, displayTitle, cleanInt', () => {
  assert.equal(safeCoverUrl('https://i.ytimg.com/vi/abc123/hqdefault.jpg'), 'https://i.ytimg.com/vi/abc123/hqdefault.jpg');
  assert.equal(safeCoverUrl('javascript:alert(1)'), '');
  assert.equal(safeCoverUrl('https://evil.test/" onclick="x'), '');
  assert.equal(htmlEsc('<img src=x onerror="1">'), '&lt;img src=x onerror=&quot;1&quot;&gt;');
  assert.equal(displayTitle('Bohemian Rhapsody (Official Music Video)'), 'Bohemian Rhapsody');
  assert.equal(cleanInt('42', 0, 100), 42);
  assert.equal(cleanInt('9999', 0, 100), 100);
  assert.equal(cleanField('hello\n\tworld', 20), 'hello world');
});

test('utils: createRateLimiter blocks above max with 429 and Retry-After', () => {
  const mw = createRateLimiter({ windowMs: 60000, max: 2 });
  const req = { headers: { 'x-forwarded-for': '203.0.113.5' } };
  let passed = 0;
  let lastStatus = 200;
  let retryHdr = null;
  const res = {
    setHeader(k, v) { if (k === 'Retry-After') retryHdr = v; },
    status(c) { lastStatus = c; return this; },
    json() { return this; },
  };
  mw(req, res, () => { passed++; });
  mw(req, res, () => { passed++; });
  mw(req, res, () => { passed++; });
  assert.equal(passed, 2);
  assert.equal(lastStatus, 429);
  assert.ok(Number(retryHdr) >= 1);
});

/* ================= Unit Tests: Lyrics & YTM Parsers ================= */
test('lyrics: title cleaning and similarity scoring', () => {
  assert.equal(cleanTitle('Dandelions (Official Lyric Video)'), 'Dandelions');
  assert.equal(bareTitle('Stay (feat. Justin Bieber) [HD]'), 'Stay');
  assert.ok(simScore('coldplay', 'Coldplay') === 1);
  assert.ok(titleSim('Fix You (Live)', 'Fix You') >= 0.9);
  assert.ok(artistSim('Tulus - Topic', 'Tulus') >= 0.9);
});

test('ytm: hl fallback, duration normalization & item parsing', () => {
  assert.equal(resolveYtmHl('jw'), 'id');
  assert.equal(resolveYtmHl('su'), 'id');
  assert.equal(resolveYtmHl('tl'), 'fil');
  assert.equal(normalizeDuration('3.45'), '3:45');
  assert.equal(normalizeDuration('04:12'), '04:12');

  const item = parseListItem({
    flexColumns: [
      {
        musicResponsiveListItemFlexColumnRenderer: {
          text: {
            runs: [{ text: 'Test Song (Official Audio)', navigationEndpoint: { watchEndpoint: { videoId: 'dQw4w9WgXcQ' } } }],
          },
        },
      },
      {
        musicResponsiveListItemFlexColumnRenderer: {
          text: {
            runs: [
              { text: 'Test Artist', navigationEndpoint: { browseEndpoint: { browseId: 'UC123456' } } },
            ],
          },
        },
      },
    ],
    fixedColumns: [
      { musicResponsiveListItemFixedColumnRenderer: { text: { runs: [{ text: '3.32' }] } } },
    ],
    thumbnail: { musicThumbnailRenderer: { thumbnail: { thumbnails: [{ url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg' }] } } },
  });
  assert.equal(item.videoId, 'dQw4w9WgXcQ');
  assert.equal(item.title, 'Test Song (Official Audio)');
  assert.equal(item.artists[0].name, 'Test Artist');
  assert.equal(item.duration, '3:32');

  const card = parseTwoRow({
    title: { runs: [{ text: 'Top Hits' }] },
    subtitle: { runs: [{ text: 'Playlist • 50 songs' }] },
    navigationEndpoint: { browseEndpoint: { browseId: 'VLPL12345' } },
    thumbnailRenderer: { musicThumbnailRenderer: { thumbnail: { thumbnails: [{ url: 'https://lh3.googleusercontent.com/test' }] } } },
  });
  assert.equal(card.browseId, 'VLPL12345');
  assert.equal(card.title, 'Top Hits');
});

test('social: code validation & track sanitization', () => {
  assert.equal(isValidCode('AB3K9Z'), true);
  assert.equal(isValidCode('ab3k9z'), false);
  assert.equal(isValidCode('12345'), false);
  assert.equal(sanitizeRoomTrack({ videoId: '../bad', title: 'X' }), null);
  const tr = sanitizeRoomTrack({ videoId: 'dQw4w9WgXcQ', title: 'Song', artist: 'Art', thumbnail: 'javascript:alert(1)' });
  assert.equal(tr.videoId, 'dQw4w9WgXcQ');
  assert.equal(tr.thumbnail, '');
});

test('frontend: pure-JS QR code generator builds valid SVG matrix', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'features.js'), 'utf8');
  const ctx = { TextEncoder, Uint8Array, Int8Array, Array, Math, String, Number };
  vm.runInNewContext(src.slice(0, src.indexOf('/* ================= Device Sync Modal')), ctx);
  const mat = ctx.buildQrMatrix('https://bre-music.vercel.app/#/room/AB3K9Z');
  assert.ok(Array.isArray(mat) && mat.length >= 25);
  // Top-left finder outer border must be dark (1)
  assert.equal(mat[0][0], 1);
  assert.equal(mat[0][6], 1);
  assert.equal(mat[6][0], 1);
  const svg = ctx.renderQrSvg('AB3K9Z');
  assert.ok(svg.startsWith('<svg ') && svg.includes('</svg>'));
});

test('frontend: activeIsPlaying does not throw before YouTube IFrame API loads', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'player.js'), 'utf8');
  const m = src.match(/function activeIsPlaying\(\) \{[\s\S]*?\n\}/);
  assert.ok(m, 'activeIsPlaying function found');
  const ctx = {
    window: {},
    Player: { yt: null, ready: false, wantPlay: false, cued: true },
    isOfflineSong: () => false,
    localAudio: () => null,
  };
  vm.runInNewContext(m[0], ctx);
  assert.equal(ctx.activeIsPlaying(), false);
  // Also works when Player.yt is ready with numeric PLAYING (1) / BUFFERING (3)
  ctx.Player.yt = { getPlayerState: () => 1 };
  ctx.Player.ready = true;
  assert.equal(ctx.activeIsPlaying(), true);
  ctx.Player.yt = { getPlayerState: () => 3 };
  ctx.Player.wantPlay = true;
  ctx.Player.cued = false;
  assert.equal(ctx.activeIsPlaying(), true);
  ctx.Player.wantPlay = false;
  assert.equal(ctx.activeIsPlaying(), false);
});

/* ================= HTTP Integration Tests ================= */
test('HTTP API: health, changelog, security headers, sync, room, SSRF guards', async (t) => {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;

  // 1. Health & security headers
  const hRes = await fetch(`${base}/api/health`);
  assert.equal(hRes.status, 200);
  assert.equal(hRes.headers.get('x-powered-by'), null);
  assert.equal(hRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(hRes.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.ok((hRes.headers.get('permissions-policy') || '').includes('microphone=(self)'));
  const hJson = await hRes.json();
  assert.equal(hJson.ok, true);
  assert.equal(hJson.turso, undefined);
  assert.equal(hJson.version, undefined);

  // 2. Device Sync push -> pull -> one-time deletion
  const badPush = await fetch(`${base}/api/sync/push`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ app: 'other-app' }),
  });
  assert.equal(badPush.status, 400);

  const pushRes = await fetch(`${base}/api/sync/push`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ app: 'bre-music', favorites: [{ videoId: 'dQw4w9WgXcQ', title: 'Test' }], playlists: [] }),
  });
  assert.equal(pushRes.status, 200);
  const pushJson = await pushRes.json();
  assert.match(pushJson.code, /^[A-Z2-9]{6}$/);

  const pullRes = await fetch(`${base}/api/sync/pull/${pushJson.code}`);
  assert.equal(pullRes.status, 200);
  const pullJson = await pullRes.json();
  assert.equal(pullJson.favorites[0].videoId, 'dQw4w9WgXcQ');

  // Second pull must fail (one-time code consumed)
  const pull2 = await fetch(`${base}/api/sync/pull/${pushJson.code}`);
  assert.equal(pull2.status, 404);

  // 4. Listening Room create -> auth check -> state update -> guest queue
  const rmCreate = await fetch(`${base}/api/room/create`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Test Jam',
      track: { videoId: 'dQw4w9WgXcQ', title: 'Song A', artist: 'Artist A' },
      playing: true,
      position: 12,
    }),
  });
  assert.equal(rmCreate.status, 200);
  const rm = await rmCreate.json();
  assert.match(rm.code, /^[A-Z2-9]{6}$/);
  assert.ok(rm.hostToken && rm.hostToken.length === 32);

  // Wrong hostToken rejected with 403
  const badState = await fetch(`${base}/api/room/${rm.code}/state`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ hostToken: 'wrongtoken0000000000000000000000', playing: false }),
  });
  assert.equal(badState.status, 403);

  // Valid hostToken succeeds
  const okState = await fetch(`${base}/api/room/${rm.code}/state`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ hostToken: rm.hostToken, playing: false, position: 45 }),
  });
  assert.equal(okState.status, 200);
  const stJson = await okState.json();
  assert.equal(stJson.playing, false);
  assert.equal(stJson.position, 45);
  assert.equal(stJson.hostToken, undefined); // never leak hostToken!

  // Guest queue add
  const qRes = await fetch(`${base}/api/room/${rm.code}/queue`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ track: { videoId: '9bZkp7q19f0', title: 'Song B', artist: 'Artist B' } }),
  });
  assert.equal(qRes.status, 200);
  const qJson = await qRes.json();
  assert.equal(qJson.queue.length, 1);
  assert.equal(qJson.queue[0].videoId, '9bZkp7q19f0');

  // 5. SSRF protection on /api/thumb and /api/download-progress
  const ssrf1 = await fetch(`${base}/api/thumb?url=${encodeURIComponent('http://127.0.0.1:3000/api/health')}`);
  assert.equal(ssrf1.status, 400);
  const ssrf2 = await fetch(`${base}/api/thumb?url=${encodeURIComponent('http://169.254.169.254/latest/meta-data/')}`);
  assert.equal(ssrf2.status, 400);
  const ssrf3 = await fetch(`${base}/api/download-progress?progressUrl=${encodeURIComponent('https://evil.example.com/p')}`);
  assert.equal(ssrf3.status, 400);

  // 6. URL Resolver recognizes Bre Music room/song + Spotify + YouTube and rejects unknown hosts
  const r1 = await fetch(`${base}/api/resolve?url=${encodeURIComponent('https://bre-music.vercel.app/#/room/AB3K9Z')}`);
  assert.equal(r1.status, 200);
  assert.deepEqual(await r1.json(), { kind: 'room', code: 'AB3K9Z' });
  const r2 = await fetch(`${base}/api/resolve?url=${encodeURIComponent('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M')}`);
  assert.equal(r2.status, 200);
  assert.deepEqual(await r2.json(), { kind: 'spotify', type: 'playlist', id: '37i9dQZF1DXcBWIGoYBM5M' });
  const rBad = await fetch(`${base}/api/resolve?url=${encodeURIComponent('http://127.0.0.1/admin')}`);
  assert.equal(rBad.status, 400);
});
