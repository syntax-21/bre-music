/* Bre Music — Multi-source verified lyrics matcher (YTM, LRCLIB, NetEase, KuGou, lyrics.ovh, Deezer) */
const { fetchTimeout } = require('./utils');
const { YTM, CONTEXT, HEADERS, yt, findAll, text } = require('./ytm');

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
  if (out.size < 8) {
    const cjk = plain.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g) || [];
    for (const ch of cjk) out.add(ch);
  }
  return out;
}
function lyricsTextOverlap(textA, textB) {
  const a = lyricWordSet(textA), b = lyricWordSet(textB);
  if (a.size < 5 || b.size < 5) return 1;
  let hit = 0;
  for (const w of a) if (b.has(w)) hit++;
  return hit / Math.min(a.size, b.size);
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

    if (ytmPlain) {
      const overlap = lyricsTextOverlap(ytmPlain, syncedValid ? c.syncedLyrics : c.plainLyrics);
      if (overlap < 0.25) continue;
    }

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

function registerLyricsRoutes(app) {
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
          aUse = primaryArtist(left) || left;
          tUse = right;
        }
      }
      const tShort = bt && bt !== tUse ? bareTitle(tUse) || bt : bareTitle(tUse);
      const qTitle = tShort || tUse;
      const allArtists = artistRaw || aUse;

      let synced = null, plain = null, source = null;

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
}

module.exports = {
  registerLyricsRoutes,
  cleanTitle,
  bareTitle,
  norm,
  simScore,
  titleSim,
  artistSim,
};
