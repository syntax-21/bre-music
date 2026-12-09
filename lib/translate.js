/* Bre Music — Text & lyrics translation (multi-provider cascade + LRU cache) */
const { sanitizeLang, fetchTimeout } = require('./utils');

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

function registerTranslateRoutes(app) {
  app.post('/api/translate', async (req, res) => {
    try {
      const target = sanitizeLang(req.body && req.body.target, '');
      const rawSource = String((req.body && req.body.source) || 'auto').trim();
      const source = rawSource && rawSource.toLowerCase() !== 'auto' ? sanitizeLang(rawSource, 'auto') : 'auto';
      const rawLines = Array.isArray(req.body && req.body.lines) ? req.body.lines : [];
      if (!target || !rawLines.length) return res.status(400).json({ error: 'target and lines required' });
      const lines = rawLines.slice(0, 350).map((x) => String(x ?? '').replace(/\r/g, '').replace(/\n+/g, ' ').trim().slice(0, 500));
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
}

module.exports = {
  translateBatch,
  registerTranslateRoutes,
};
