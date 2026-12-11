/* Bre Music — Device Sync (6-digit transfer code) & Listening Room (Jam Session)
   Uses Turso SQL when configured (persists across serverless invocations),
   falling back gracefully to bounded in-memory stores for local runs. */
const crypto = require('crypto');
const { cleanField, cleanInt, safeCoverUrl, createRateLimiter } = require('./utils');
const { tursoConfig, tursoPipeline } = require('./devices');

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SYNC_TTL_MS = 10 * 60 * 1000; // 10 minutes
const ROOM_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const MAX_MEM_ENTRIES = 120;

const memSync = new Map();
const memRooms = new Map();
let _socialSchemaUrl = '';

function genCode(len = 6) {
  const bytes = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return out;
}

function genHostToken() {
  return crypto.randomBytes(16).toString('hex');
}

function safeEqual(a, b) {
  const ba = Buffer.from(String(a || ''), 'utf8');
  const bb = Buffer.from(String(b || ''), 'utf8');
  if (ba.length !== bb.length || ba.length === 0) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function isValidCode(code) {
  return /^[A-Z2-9]{6}$/.test(String(code || ''));
}

function sanitizeRoomTrack(tr) {
  if (!tr || typeof tr !== 'object') return null;
  const vid = String(tr.videoId || '').trim();
  if (!/^[\w-]{6,20}$/.test(vid)) return null;
  return {
    videoId: vid,
    title: cleanField(tr.title || 'Song', 180),
    artist: cleanField(tr.artist || tr.subtitle || '', 160),
    thumbnail: safeCoverUrl(tr.thumbnail),
    duration: cleanField(tr.duration || '', 24),
    podcast: tr.podcast ? true : undefined,
  };
}

function purgeMemMap(map) {
  const now = Date.now();
  for (const [k, v] of map) {
    if (!v || v.expiresAt <= now) map.delete(k);
  }
  while (map.size >= MAX_MEM_ENTRIES) {
    const first = map.keys().next().value;
    if (first === undefined) break;
    map.delete(first);
  }
}

async function ensureSocialSchema() {
  const cfg = tursoConfig();
  if (!cfg) return false;
  if (_socialSchemaUrl === cfg.httpUrl) return true;
  await tursoPipeline([
    {
      sql: `CREATE TABLE IF NOT EXISTS sync_blobs (
        code TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        expires_at INTEGER NOT NULL
      )`,
    },
    {
      sql: `CREATE TABLE IF NOT EXISTS listen_rooms (
        code TEXT PRIMARY KEY,
        host_token TEXT NOT NULL,
        state_json TEXT NOT NULL,
        expires_at INTEGER NOT NULL
      )`,
    },
  ]);
  _socialSchemaUrl = cfg.httpUrl;
  return true;
}

async function saveSyncBlob(code, payloadStr, expiresAt) {
  if (tursoConfig()) {
    try {
      await ensureSocialSchema();
      const now = Date.now();
      await tursoPipeline([
        { sql: 'DELETE FROM sync_blobs WHERE expires_at <= ?', args: [now] },
        { sql: 'INSERT OR REPLACE INTO sync_blobs (code, payload, expires_at) VALUES (?, ?, ?)', args: [code, payloadStr, expiresAt] },
      ]);
      return 'turso';
    } catch {}
  }
  purgeMemMap(memSync);
  memSync.set(code, { payload: payloadStr, expiresAt });
  return 'memory';
}

async function pullSyncBlob(code) {
  const now = Date.now();
  if (tursoConfig()) {
    try {
      await ensureSocialSchema();
      const [rows] = await tursoPipeline([
        { sql: 'SELECT payload, expires_at FROM sync_blobs WHERE code = ? LIMIT 1', args: [code] },
      ]);
      if (!rows || !rows.length) return null;
      const row = rows[0];
      // Delete after pull (one-time code) or if expired
      await tursoPipeline([{ sql: 'DELETE FROM sync_blobs WHERE code = ?', args: [code] }]).catch(() => {});
      if (Number(row.expires_at) <= now) return null;
      return String(row.payload || '');
    } catch {}
  }
  const hit = memSync.get(code);
  memSync.delete(code);
  if (!hit || hit.expiresAt <= now) return null;
  return hit.payload;
}

async function saveRoom(code, hostToken, stateObj, expiresAt) {
  const stateJson = JSON.stringify(stateObj);
  if (tursoConfig()) {
    try {
      await ensureSocialSchema();
      const now = Date.now();
      await tursoPipeline([
        { sql: 'DELETE FROM listen_rooms WHERE expires_at <= ?', args: [now] },
        { sql: 'INSERT OR REPLACE INTO listen_rooms (code, host_token, state_json, expires_at) VALUES (?, ?, ?, ?)', args: [code, hostToken, stateJson, expiresAt] },
      ]);
      return 'turso';
    } catch {}
  }
  purgeMemMap(memRooms);
  memRooms.set(code, { hostToken, state: stateObj, expiresAt });
  return 'memory';
}

async function loadRoom(code) {
  const now = Date.now();
  if (tursoConfig()) {
    try {
      await ensureSocialSchema();
      const [rows] = await tursoPipeline([
        { sql: 'SELECT host_token, state_json, expires_at FROM listen_rooms WHERE code = ? LIMIT 1', args: [code] },
      ]);
      if (!rows || !rows.length) return null;
      const row = rows[0];
      if (Number(row.expires_at) <= now) {
        await tursoPipeline([{ sql: 'DELETE FROM listen_rooms WHERE code = ?', args: [code] }]).catch(() => {});
        return null;
      }
      return {
        hostToken: String(row.host_token || ''),
        state: JSON.parse(String(row.state_json || '{}')),
        expiresAt: Number(row.expires_at),
      };
    } catch {}
  }
  const hit = memRooms.get(code);
  if (!hit || hit.expiresAt <= now) {
    memRooms.delete(code);
    return null;
  }
  return hit;
}

const syncPushLimiter = createRateLimiter({ windowMs: 60000, max: 10 });
const syncPullLimiter = createRateLimiter({ windowMs: 60000, max: 20 });
const roomCreateLimiter = createRateLimiter({ windowMs: 60000, max: 10 });
const roomReadLimiter = createRateLimiter({ windowMs: 60000, max: 80 });
const roomWriteLimiter = createRateLimiter({ windowMs: 60000, max: 45 });

function registerSocialRoutes(app) {
  /* ---- Device Sync (6-digit one-time transfer) ---- */
  app.post('/api/sync/push', syncPushLimiter, async (req, res) => {
    try {
      const data = req.body;
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        return res.status(400).json({ error: 'Invalid backup payload' });
      }
      if (data.app !== 'bre-music') {
        return res.status(400).json({ error: 'Not a Bre Music sync payload' });
      }
      const str = JSON.stringify(data);
      if (str.length > 380 * 1024) {
        return res.status(413).json({ error: 'Sync data too large (max 380KB). Use JSON file backup instead.' });
      }
      const code = genCode(6);
      const expiresAt = Date.now() + SYNC_TTL_MS;
      const storage = await saveSyncBlob(code, str, expiresAt);
      res.json({ code, expiresAt, ttlSec: Math.round(SYNC_TTL_MS / 1000), storage });
    } catch (e) {
      res.status(500).json({ error: e.message || 'sync push failed' });
    }
  });

  app.get('/api/sync/pull/:code', syncPullLimiter, async (req, res) => {
    try {
      const code = String(req.params.code || '').trim().toUpperCase();
      if (!isValidCode(code)) return res.status(400).json({ error: 'Invalid sync code' });
      const raw = await pullSyncBlob(code);
      if (!raw) return res.status(404).json({ error: 'Sync code not found or expired' });
      res.setHeader('Cache-Control', 'no-store');
      res.json(JSON.parse(raw));
    } catch (e) {
      res.status(500).json({ error: e.message || 'sync pull failed' });
    }
  });

  /* ---- Listening Room (Jam Session) ---- */
  app.post('/api/room/create', roomCreateLimiter, async (req, res) => {
    try {
      const body = req.body || {};
      const code = genCode(6);
      const hostToken = genHostToken();
      const now = Date.now();
      const expiresAt = now + ROOM_TTL_MS;
      const track = sanitizeRoomTrack(body.track);
      const state = {
        code,
        name: cleanField(body.name || 'Bre Jam Session', 64) || 'Bre Jam Session',
        track,
        playing: !!body.playing && !!track,
        position: Math.max(0, Number(body.position) || 0),
        speed: Math.max(0.5, Math.min(2, Number(body.speed) || 1)),
        updatedAt: now,
        queue: Array.isArray(body.queue) ? body.queue.slice(0, 30).map(sanitizeRoomTrack).filter(Boolean) : [],
        peers: {},
      };
      const storage = await saveRoom(code, hostToken, state, expiresAt);
      res.json({ code, hostToken, expiresAt, storage, state: publicRoomView(state, now) });
    } catch (e) {
      res.status(500).json({ error: e.message || 'failed to create room' });
    }
  });

  app.get('/api/room/:code', roomReadLimiter, async (req, res) => {
    try {
      const code = String(req.params.code || '').trim().toUpperCase();
      if (!isValidCode(code)) return res.status(400).json({ error: 'Invalid room code' });
      const room = await loadRoom(code);
      if (!room) return res.status(404).json({ error: 'Room not found or ended' });
      const now = Date.now();
      const peerId = cleanField(req.query.peer || '', 32);
      if (peerId && /^[A-Za-z0-9_-]{4,32}$/.test(peerId)) {
        room.state.peers = room.state.peers || {};
        room.state.peers[peerId] = now;
        for (const [k, ts] of Object.entries(room.state.peers)) {
          if (now - Number(ts) > 25000) delete room.state.peers[k];
        }
        // Keep peer map bounded
        const pKeys = Object.keys(room.state.peers);
        if (pKeys.length > 50) pKeys.slice(0, pKeys.length - 50).forEach((k) => delete room.state.peers[k]);
        await saveRoom(code, room.hostToken, room.state, room.expiresAt);
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json(publicRoomView(room.state, now));
    } catch (e) {
      res.status(500).json({ error: e.message || 'failed to fetch room' });
    }
  });

  app.post('/api/room/:code/state', roomWriteLimiter, async (req, res) => {
    try {
      const code = String(req.params.code || '').trim().toUpperCase();
      if (!isValidCode(code)) return res.status(400).json({ error: 'Invalid room code' });
      const room = await loadRoom(code);
      if (!room) return res.status(404).json({ error: 'Room not found or ended' });
      const body = req.body || {};
      if (!safeEqual(body.hostToken, room.hostToken)) {
        return res.status(403).json({ error: 'Only the room host can update playback state' });
      }
      const now = Date.now();
      if (body.track !== undefined) room.state.track = sanitizeRoomTrack(body.track);
      if (typeof body.playing === 'boolean') room.state.playing = body.playing && !!room.state.track;
      if (Number.isFinite(Number(body.position))) room.state.position = Math.max(0, Math.min(86400, Number(body.position)));
      if (Number.isFinite(Number(body.speed))) room.state.speed = Math.max(0.5, Math.min(2, Number(body.speed)));
      if (Array.isArray(body.queue)) {
        room.state.queue = body.queue.slice(0, 40).map(sanitizeRoomTrack).filter(Boolean);
      }
      room.state.updatedAt = now;
      await saveRoom(code, room.hostToken, room.state, now + ROOM_TTL_MS);
      res.json(publicRoomView(room.state, now));
    } catch (e) {
      res.status(500).json({ error: e.message || 'failed to update room state' });
    }
  });

  app.post('/api/room/:code/queue', roomWriteLimiter, async (req, res) => {
    try {
      const code = String(req.params.code || '').trim().toUpperCase();
      if (!isValidCode(code)) return res.status(400).json({ error: 'Invalid room code' });
      const room = await loadRoom(code);
      if (!room) return res.status(404).json({ error: 'Room not found or ended' });
      const track = sanitizeRoomTrack(req.body && req.body.track);
      if (!track) return res.status(400).json({ error: 'Invalid track' });
      room.state.queue = Array.isArray(room.state.queue) ? room.state.queue : [];
      if (room.state.queue.length >= 40) return res.status(400).json({ error: 'Room queue is full' });
      if (!room.state.queue.some((q) => q.videoId === track.videoId)) {
        room.state.queue.push(track);
      }
      const now = Date.now();
      await saveRoom(code, room.hostToken, room.state, room.expiresAt);
      res.json(publicRoomView(room.state, now));
    } catch (e) {
      res.status(500).json({ error: e.message || 'failed to add to room queue' });
    }
  });
}

function publicRoomView(state, now = Date.now()) {
  const peers = state.peers || {};
  const activeListeners = Object.values(peers).filter((ts) => now - Number(ts) <= 25000).length;
  return {
    code: state.code,
    name: state.name,
    track: state.track || null,
    playing: !!state.playing,
    position: Number(state.position) || 0,
    speed: Number(state.speed) || 1,
    updatedAt: Number(state.updatedAt) || now,
    serverNow: now,
    queue: Array.isArray(state.queue) ? state.queue : [],
    listeners: Math.max(1, activeListeners),
  };
}

module.exports = { registerSocialRoutes, isValidCode, sanitizeRoomTrack };
