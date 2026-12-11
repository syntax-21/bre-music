/* Bre Music — Shared backend helpers (lang/region sanitize, timeout fetch, cache, rate limit, formatting) */

const VALID_REGIONS = new Set([
  'ID', 'ZZ', 'US', 'GB', 'JP', 'KR', 'MY', 'SG', 'AU', 'CA',
  'DE', 'FR', 'ES', 'IT', 'NL', 'BR', 'MX', 'IN', 'TH', 'VN',
  'PH', 'TW', 'HK', 'SA', 'AE', 'TR', 'PL', 'SE', 'RU', 'AR',
]);

function sanitizeLang(raw, fallback = 'id') {
  const s = String(raw || '').trim();
  return /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,4})?$/.test(s) ? s : fallback;
}

function sanitizeRegion(raw, fallback = 'ID') {
  const s = String(raw || '').trim().toUpperCase();
  return VALID_REGIONS.has(s) ? s : fallback;
}

function safeCoverUrl(src) {
  const u = String(src || '').trim();
  if (!u || u.length > 500 || /["'()\\\r\n\s]/.test(u)) return '';
  if (/^https?:\/\/\S+$/i.test(u)) return u;
  return '';
}

function extractClientIp(req) {
  const hdr = (req && req.headers) || {};
  const xff = String(hdr['x-forwarded-for'] || '').split(',')[0].trim();
  const raw = xff || String(hdr['x-real-ip'] || hdr['cf-connecting-ip'] || (req && req.socket && req.socket.remoteAddress) || '').trim();
  return raw.replace(/^::ffff:/, '').slice(0, 64) || 'unknown';
}

function createRateLimiter({ windowMs = 60000, max = 30 } = {}) {
  const buckets = new Map();
  return function rateLimit(req, res, next) {
    const now = Date.now();
    const key = extractClientIp(req);
    let entry = buckets.get(key);
    if (!entry || now - entry.start >= windowMs) {
      entry = { count: 1, start: now };
      if (buckets.size >= 2000) {
        // Evict expired entries first, then oldest
        for (const [k, v] of buckets) {
          if (now - v.start >= windowMs) buckets.delete(k);
          if (buckets.size < 1800) break;
        }
        if (buckets.size >= 2000) {
          const oldest = buckets.keys().next().value;
          if (oldest !== undefined) buckets.delete(oldest);
        }
      }
      buckets.set(key, entry);
      return next();
    }
    entry.count++;
    if (entry.count > max) {
      const retryAfter = Math.max(1, Math.ceil((windowMs - (now - entry.start)) / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({ error: 'Too many requests, please slow down.' });
    }
    return next();
  };
}

async function fetchTimeout(url, opts = {}, ms = 4500) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: ac.signal });
  } finally {
    clearTimeout(t);
  }
}

const cache = new Map();
function cached(key, ttlMs, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < ttlMs) return Promise.resolve(hit.v);
  return fn().then((v) => {
    if (cache.size > 200) {
      const firstKey = cache.keys().next().value;
      if (firstKey !== undefined) cache.delete(firstKey);
    }
    cache.set(key, { v, t: Date.now() });
    return v;
  });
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

module.exports = {
  VALID_REGIONS,
  sanitizeLang,
  sanitizeRegion,
  safeCoverUrl,
  extractClientIp,
  createRateLimiter,
  fetchTimeout,
  cached,
  displayTitle,
  cleanField,
  cleanInt,
  htmlEsc,
};
