/* Bre Music — Lyrics fetching, translation, LRC parser, sync highlight, offset, karaoke & manual search */

/* ================= lyrics + translation ================= */
let lyricsReqId = 0; // guard against out-of-order responses on fast skips
let lyricsTransReqId = 0;
let lyricsRomanReqId = 0;
let _lyricsTranslating = false;
let _lyricsRomanizing = false;
const NON_LATIN_LYRIC_RE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u0400-\u04ff\u0600-\u06ff\u0900-\u097f\u0e00-\u0e7f\u0370-\u03ff\u0590-\u05ff]/;

function updateLyricsRomanButton() {
  const btn = $('#lyrics-roman-btn');
  if (!btn) return;
  btn.classList.toggle('on', !!Player.lyricsRoman);
  const sp = btn.querySelector('span');
  if (sp) sp.textContent = _lyricsRomanizing ? '…' : 'Aa';
  const lrcBtn = $('#lyrics-lrc-btn');
  if (lrcBtn) lrcBtn.classList.toggle('hidden', !isOfflineSong());
}
function toggleLyricsRoman() {
  Player.lyricsRoman = !Player.lyricsRoman;
  store.set('lyrics_rm', Player.lyricsRoman);
  updateLyricsRomanButton();
  if (Player.lyricsRoman) romanizeActiveLyrics();
  else renderLyrics();
  toast(Player.lyricsRoman ? `${t('romanize_lyrics')}: ${t('on')}` : `${t('romanize_lyrics')}: ${t('off')}`);
}
async function romanizeActiveLyrics() {
  const L = Player.lyrics;
  if (!Player.lyricsRoman || (!L.lines.length && !L.plain)) {
    updateLyricsRomanButton();
    return;
  }
  if (L.romanizedLines || L.romanizedPlain) {
    updateLyricsRomanButton();
    renderLyrics();
    return;
  }
  const srcLines = L.lines.length
    ? L.lines.map((l) => l.text || '')
    : String(L.plain || '').split('\n');
  if (!srcLines.some((s) => NON_LATIN_LYRIC_RE.test(s))) {
    updateLyricsRomanButton();
    return;
  }
  const myReq = ++lyricsRomanReqId;
  const songId = Player.current && Player.current.videoId;
  _lyricsRomanizing = true;
  updateLyricsRomanButton();
  try {
    const r = await fetch('/api/romanize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lines: srcLines }),
    });
    if (!r.ok) throw new Error('romanize failed');
    const j = await r.json();
    if (myReq !== lyricsRomanReqId) return;
    if (songId && Player.current && Player.current.videoId !== songId) return;
    if (Array.isArray(j.romanized)) {
      if (L.lines.length) L.romanizedLines = j.romanized;
      else L.romanizedPlain = j.romanized;
      if (songId && typeof OfflineDB !== 'undefined' && OfflineDB.putLyrics) {
        OfflineDB.putLyrics({ id: songId, synced: L.synced, plain: L.plain, source: L.source, romanizedLines: L.romanizedLines, romanizedPlain: L.romanizedPlain });
      }
    }
  } catch (_e) {}
  finally {
    if (myReq === lyricsRomanReqId) {
      _lyricsRomanizing = false;
      updateLyricsRomanButton();
      renderLyrics();
    }
  }
}
function importLocalLrcFile() {
  const cur = Player.current;
  if (!cur || !cur.videoId) { toast(t('play_song_first')); return; }
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.lrc,.txt,text/plain';
  inp.onchange = () => {
    const f = inp.files && inp.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const txt = String(reader.result || '').trim();
      if (!txt) return;
      const lines = parseLRC(txt);
      const isSynced = lines.length > 0;
      Player.lyrics = {
        synced: isSynced ? txt : null,
        plain: isSynced ? null : txt,
        source: 'Local .LRC',
        lines,
        translatedLines: null,
        translatedPlain: null,
        translatedLang: '',
        romanizedLines: null,
        romanizedPlain: null,
      };
      if (typeof OfflineDB !== 'undefined' && OfflineDB.putLyrics) {
        await OfflineDB.putLyrics({ id: cur.videoId, synced: Player.lyrics.synced, plain: Player.lyrics.plain, source: 'Local .LRC' });
      }
      renderLyrics();
      if (Player.lyricsRoman) romanizeActiveLyrics();
      if (Player.lyricsLang) translateActiveLyrics();
      toast(t('lrc_loaded'));
    };
    reader.readAsText(f);
  };
  inp.click();
}

function updateLyricsTransButton() {
  const btn = $('#lyrics-trans-btn');
  const lbl = $('#lyrics-trans-label');
  if (!btn || !lbl) return;
  const tl = Player.lyricsLang || '';
  btn.classList.toggle('on', !!tl);
  if (_lyricsTranslating) {
    lbl.textContent = '…';
    btn.title = t('translating');
  } else if (tl) {
    lbl.textContent = tl.split('-')[0].toUpperCase();
    btn.title = `${t('choose_lyrics_lang')}: ${langInfo(tl).name}`;
  } else {
    lbl.textContent = '';
    btn.title = t('choose_lyrics_lang');
  }
}

function setLyricsTranslationLang(code) {
  Player.lyricsLang = code || '';
  store.set('lyrics_tl', Player.lyricsLang);
  Player.lyrics.translatedLines = null;
  Player.lyrics.translatedPlain = null;
  Player.lyrics.translatedLang = '';
  updateLyricsTransButton();
  if (!Player.lyricsLang) {
    renderLyrics();
    return;
  }
  translateActiveLyrics();
}

async function translateActiveLyrics() {
  const target = Player.lyricsLang;
  const L = Player.lyrics;
  if (!target || (!L.lines.length && !L.plain)) {
    updateLyricsTransButton();
    return;
  }
  if (L.translatedLang === target && (L.translatedLines || L.translatedPlain)) {
    updateLyricsTransButton();
    renderLyrics();
    return;
  }
  const myReq = ++lyricsTransReqId;
  const songId = Player.current && Player.current.videoId;
  _lyricsTranslating = true;
  updateLyricsTransButton();
  try {
    const srcLines = L.lines.length
      ? L.lines.map((l) => l.text || '')
      : String(L.plain || '').split('\n');
    const tr = await translateLinesReliable(srcLines, target);
    if (myReq !== lyricsTransReqId) return;
    if (songId && Player.current && Player.current.videoId !== songId) return;
    if (L.lines.length) {
      L.translatedLines = tr;
      L.translatedPlain = null;
    } else {
      L.translatedPlain = tr;
      L.translatedLines = null;
    }
    L.translatedLang = target;
  } catch (_e) {
    if (myReq !== lyricsTransReqId) return;
    toast(t('translate_failed'));
  } finally {
    if (myReq === lyricsTransReqId) {
      _lyricsTranslating = false;
      updateLyricsTransButton();
      renderLyrics();
    }
  }
}

const LYRIC_ARTIST_NOISE_RE = /^(lagu|song|video|single|ep|album|track|playlist|artist|artis|music|musik|muzik|mv|podcast|episode|曲|動画|노래|동영상|歌曲|视频|canción|cancion|chanson|titel|\d{1,2}[:.]\d{2}(?:[:.]\d{2})?|\d{4})$/i;
function parseDurationSec(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return Math.round(raw);
  const s = normalizeDuration(raw);
  if (!s) return 0;
  if (/^\d+$/.test(s)) return Number(s) || 0;
  const parts = s.split(':').map((x) => Number(x));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}
function songDurationForLyrics(song) {
  if (!song) return 0;
  if (isOfflineSong(song)) {
    const la = localAudio();
    if (la && Number.isFinite(la.duration) && la.duration > 0) return Math.round(la.duration);
    return parseDurationSec(song.duration);
  }
  // Only trust YouTube IFrame duration if it has actually switched to THIS videoId!
  try {
    if (Player.yt && Player.ready && Player.yt.getVideoData && Player.yt.getDuration) {
      const vd = Player.yt.getVideoData();
      if (vd && vd.video_id === song.videoId) {
        const d = Math.round(Player.yt.getDuration() || 0);
        if (d > 0) return d;
      }
    }
  } catch (_e) {}
  return parseDurationSec(song.duration);
}
function extractLyricsArtist(song) {
  if (!song) return '';
  const candidates = [];
  if (Array.isArray(song.artists) && song.artists.length) {
    const valid = song.artists
      .filter((a) => a && a.name && (!a.browseId || !String(a.browseId).startsWith('MPRE')))
      .map((a) => String(a.name).replace(/\s*-\s*topic$/i, '').trim())
      .filter((n) => n && !looksLikePlays(n) && !LYRIC_ARTIST_NOISE_RE.test(n));
    if (valid.length) return valid.join(', ');
  }
  for (const raw of [song.artist, song.subtitle]) {
    if (!raw) continue;
    for (const part of String(raw).split(/\s*[•·]\s*/)) candidates.push(part);
  }
  for (const c of candidates) {
    const clean = String(c || '').replace(/\s*-\s*topic$/i, '').trim();
    if (!clean || looksLikePlays(clean) || LYRIC_ARTIST_NOISE_RE.test(clean)) continue;
    return clean;
  }
  return '';
}

async function loadLyrics(song, { silent = false, customTitle = null, customArtist = null, isDurationRetry = false } = {}) {
  if (!song) return;
  const myReq = ++lyricsReqId;
  const songVid = song.videoId;
  const durationSec = songDurationForLyrics(song);
  Player._lyricsDur = durationSec;
  const artist = customArtist !== null ? customArtist : extractLyricsArtist(song);
  const title = customTitle !== null ? customTitle : (displayTitle(song.title) || song.title);
  const isManual = customTitle !== null || customArtist !== null;
  const isOff = isOfflineSong(song);
  const validBrowseId = (!isManual && !isOff && Player.lyricsBrowseFor === songVid) ? (Player.lyricsBrowseId || '') : '';
  if (!silent && (isManual || (!Player.lyrics.synced && !Player.lyrics.plain))) {
    $('#lyrics-container').innerHTML = `<div class="lyrics-empty">${esc(t('looking_lyrics'))}</div>`;
  }
  // Check IndexedDB lyrics cache first (works completely offline & speeds up replay)
  if (!isManual && !isDurationRetry && songVid && typeof OfflineDB !== 'undefined' && OfflineDB.getLyrics) {
    const cached = await OfflineDB.getLyrics(songVid);
    if (myReq !== lyricsReqId) return;
    if (songVid && Player.current && Player.current.videoId !== songVid) return;
    if (cached && (cached.synced || cached.plain)) {
      Player.lyrics = {
        synced: cached.synced || null,
        plain: cached.plain || null,
        source: cached.source || 'Cache',
        lines: cached.synced ? parseLRC(cached.synced) : [],
        translatedLines: null,
        translatedPlain: null,
        translatedLang: '',
        romanizedLines: cached.romanizedLines || null,
        romanizedPlain: cached.romanizedPlain || null,
      };
      renderLyrics();
      if (Player.lyricsRoman) romanizeActiveLyrics();
      if (Player.lyricsLang) translateActiveLyrics();
      return;
    }
  }
  try {
    const qs = `title=${encodeURIComponent(title)}&artist=${encodeURIComponent(artist)}&duration=${durationSec}` +
      (isManual || isOff ? '' : `&browseId=${encodeURIComponent(validBrowseId)}&videoId=${encodeURIComponent(songVid || '')}`);
    const d = await api(`/api/lyrics?${qs}`);
    if (myReq !== lyricsReqId) return; // a newer request superseded us
    if (songVid && Player.current && Player.current.videoId !== songVid) return; // song changed while loading
    // On automatic non-duration retry, don't downgrade synced lyrics to plain/empty
    if (!isManual && !isDurationRetry && Player.lyrics.synced && !d.synced) return;
    // On duration retry, only replace if the new query actually found lyrics (or if previous was empty)
    if (isDurationRetry && !d.synced && !d.plain && (Player.lyrics.synced || Player.lyrics.plain)) return;
    Player.lyrics = Object.assign({}, d, { lines: d.synced ? parseLRC(d.synced) : [], translatedLines: null, translatedPlain: null, translatedLang: '', romanizedLines: null, romanizedPlain: null });
    if (songVid && (d.synced || d.plain) && typeof OfflineDB !== 'undefined' && OfflineDB.putLyrics) {
      OfflineDB.putLyrics({ id: songVid, synced: d.synced || null, plain: d.plain || null, source: d.source || null });
    }
  } catch (_e) {
    if (myReq !== lyricsReqId) return;
    if (songVid && Player.current && Player.current.videoId !== songVid) return;
    if (isManual || (!Player.lyrics.synced && !Player.lyrics.plain)) {
      Player.lyrics = { synced: null, plain: null, source: null, lines: [], translatedLines: null, translatedPlain: null, translatedLang: '', romanizedLines: null, romanizedPlain: null };
    }
  }
  renderLyrics();
  if (Player.lyricsRoman && (Player.lyrics.lines.length || Player.lyrics.plain)) {
    romanizeActiveLyrics();
  }
  if (Player.lyricsLang && (Player.lyrics.lines.length || Player.lyrics.plain)) {
    translateActiveLyrics();
  }
}
/* retry once the real duration is known (player loaded after first attempt),
   or when the first attempt found nothing */
function maybeRetryLyrics() {
  const s = Player.current;
  if (!s || s.podcast) return;
  const dur = songDurationForLyrics(s);
  if (!dur) return;
  const noLyrics = !Player.lyrics.synced && !Player.lyrics.plain;
  const prevDur = Player._lyricsDur || 0;
  const durChanged = Math.abs(dur - prevDur) > 3;
  // Retry when no lyrics were found, or when the real duration just became known / differed significantly
  if ((noLyrics || (durChanged && (!Player.lyrics.synced || prevDur === 0))) && !Player._lyricsRetried) {
    Player._lyricsRetried = true;
    loadLyrics(s, { silent: true, isDurationRetry: durChanged });
  }
}
function parseLRC(lrc) {
  const lines = [];
  let offsetSec = 0;
  for (const raw of String(lrc || '').split(/\r?\n/)) {
    const om = raw.match(/^\s*\[offset:\s*([+-]?\d+)\s*\]\s*$/i);
    if (om) {
      offsetSec = (parseInt(om[1], 10) || 0) / 1000;
      continue;
    }
    const tsRe = /\[(\d+):(\d+)(?:[.:](\d+))?\]/g;
    const times = [];
    let m;
    while ((m = tsRe.exec(raw)) !== null) {
      const frac = m[3] ? Number(`0.${m[3]}`) : 0;
      times.push(parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + frac);
    }
    if (!times.length) continue;
    const text = raw
      .replace(/\[\d+:\d+(?:[.:]\d+)?\]/g, '')
      .replace(/<\d+:\d+(?:[.:]\d+)?>/g, '')
      .trim();
    for (const t of times) {
      lines.push({ t: Math.max(0, t - offsetSec), text });
    }
  }
  return lines.sort((a, b) => a.t - b.t);
}
function openManualLyricsModal() {
  const cur = Player.current;
  if (!cur) { toast(t('play_song_first')); return; }
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  if (actions) actions.classList.add('hidden');
  $('#modal-title').textContent = t('search_lyrics_manual');
  const curTitle = displayTitle(cur.title) || cur.title || '';
  const curArtist = extractLyricsArtist(cur) || '';
  body.innerHTML = `<form class="pl-form" id="lrc-edit-form" autocomplete="off">
      <div class="pl-form-hint">${esc(t('lyrics_manual_hint'))}</div>
      <label class="pl-form-label" for="lrc-edit-title">${esc(t('song_title'))}</label>
      <input id="lrc-edit-title" class="pl-form-input" type="text" value="${esc(curTitle)}" placeholder="${esc(t('song_title'))}…" />
      <label class="pl-form-label" for="lrc-edit-artist">${esc(t('artist'))}</label>
      <input id="lrc-edit-artist" class="pl-form-input" type="text" value="${esc(curArtist)}" placeholder="${esc(t('artist_optional'))}" />
      <div class="pl-form-actions">
        <button type="button" class="pill-btn" id="lrc-edit-cancel">${esc(t('close'))}</button>
        <button type="button" class="pill-btn" id="lrc-edit-auto">${icon('i-repeat')}<span>${esc(t('auto'))}</span></button>
        <button type="submit" class="pill-btn primary">${icon('i-search')}<span>${esc(t('nav_search'))}</span></button>
      </div>
    </form>`;
  const titleInp = $('#lrc-edit-title', body);
  const artistInp = $('#lrc-edit-artist', body);
  $('#lrc-edit-cancel', body).addEventListener('click', closeModal);
  $('#lrc-edit-auto', body).addEventListener('click', () => {
    closeModal();
    Player._lyricsRetried = false;
    loadLyrics(Player.current);
  });
  $('#lrc-edit-form', body).addEventListener('submit', (e) => {
    e.preventDefault();
    const ct = (titleInp.value || '').trim();
    const ca = (artistInp.value || '').trim();
    if (!ct) { titleInp.focus(); titleInp.classList.add('shake'); setTimeout(() => titleInp.classList.remove('shake'), 400); return; }
    closeModal();
    loadLyrics(Player.current, { customTitle: ct, customArtist: ca });
  });
  modal.classList.remove('hidden');
  setTimeout(() => { if (titleInp) { titleInp.focus(); titleInp.select(); } }, 50);
}
function renderLyrics() {
  const c = $('#lyrics-container');
  const src = $('#lyrics-source');
  const L = Player.lyrics;
  const hasTr = !!(Player.lyricsLang && L.translatedLang === Player.lyricsLang);
  const hasRm = !!(Player.lyricsRoman && (L.romanizedLines || L.romanizedPlain));
  updateLyricsRomanButton();
  if (L.lines.length) {
    c.innerHTML = L.lines.map((l, i) => {
      const orig = String(l.text || '').trim();
      const rm = hasRm && L.romanizedLines && L.romanizedLines[i] ? String(L.romanizedLines[i]).trim() : '';
      const showRm = rm && rm.toLowerCase() !== orig.toLowerCase();
      const tr = hasTr && L.translatedLines && L.translatedLines[i] ? String(L.translatedLines[i]).trim() : '';
      const showTr = tr && tr.toLowerCase() !== orig.toLowerCase();
      return `<div class="lyric-line" data-i="${i}" data-t="${l.t}"><span class="lyric-orig">${esc(l.text) || '♪'}</span>${showRm ? `<span class="lyric-rm">${esc(rm)}</span>` : ''}${showTr ? `<span class="lyric-tr">${esc(tr)}</span>` : ''}</div>`;
    }).join('');
    $$('.lyric-line', c).forEach((el) => el.addEventListener('click', () => {
      activeSeekTo(Math.max(0, parseFloat(el.dataset.t) - getLyricsOffset()));
      userPlay();
    }));
  } else if (L.plain) {
    if ((hasTr && Array.isArray(L.translatedPlain)) || (hasRm && Array.isArray(L.romanizedPlain))) {
      const origLines = String(L.plain).split('\n');
      c.innerHTML = `<div class="lyric-plain">${origLines.map((orig, i) => {
        const clean = orig.trim();
        if (!clean) return '<div class="lyric-plain-gap"></div>';
        const rm = hasRm && Array.isArray(L.romanizedPlain) ? String(L.romanizedPlain[i] || '').trim() : '';
        const showRm = rm && rm.toLowerCase() !== clean.toLowerCase();
        const tr = hasTr && Array.isArray(L.translatedPlain) ? String(L.translatedPlain[i] || '').trim() : '';
        const showTr = tr && tr.toLowerCase() !== clean.toLowerCase();
        return `<div class="lyric-plain-row"><span class="lyric-plain-orig">${esc(clean)}</span>${showRm ? `<span class="lyric-plain-rm">${esc(rm)}</span>` : ''}${showTr ? `<span class="lyric-plain-tr">${esc(tr)}</span>` : ''}</div>`;
      }).join('')}</div>`;
    } else {
      c.innerHTML = `<div class="lyric-plain">${esc(L.plain)}</div>`;
    }
  } else {
    const cur = Player.current;
    if (!cur) {
      c.innerHTML = `<div class="lyrics-empty">${esc(t('no_lyrics_yet'))}</div>`;
    } else if (cur.podcast) {
      c.innerHTML = `<div class="lyrics-empty">${esc(t('podcast_no_lyrics'))}</div>`;
    } else {
      const defTitle = displayTitle(cur.title) || cur.title || '';
      const defArtist = extractLyricsArtist(cur);
      const defQ = defTitle && defArtist ? `${defTitle} - ${defArtist}` : (defTitle || defArtist);
      c.innerHTML = `<div class="lyrics-empty">${esc(t('no_lyrics_found'))}<br><br>
        <form id="lyrics-manual-form" class="lyrics-manual-form" action="javascript:void(0)">
          <input id="lyrics-manual-inp" type="search" enterkeyhint="search" value="${esc(defQ)}" placeholder="${esc(t('lyrics_manual_ph'))}" autocomplete="off" />
          <button type="submit" class="pill-btn">${icon('i-search')}<span>${esc(t('nav_search'))}</span></button>
        </form>
        <div style="margin-top:12px"><button class="pill-btn" id="lyrics-retry">${icon('i-repeat')}<span>${esc(t('try_again'))}</span></button></div></div>`;
      const rb = $('#lyrics-retry', c);
      if (rb) rb.addEventListener('click', () => {
        Player._lyricsRetried = false;
        loadLyrics(Player.current);
      });
      const mf = $('#lyrics-manual-form', c);
      if (mf) mf.addEventListener('submit', (e) => {
        e.preventDefault();
        const inp = $('#lyrics-manual-inp', c);
        const val = ((inp && inp.value) || '').trim();
        if (!val || !Player.current) return;
        const parts = val.split(/\s+[-–—]\s+/);
        const customTitle = (parts[0] || val).trim();
        const customArtist = parts.length > 1 ? parts.slice(1).join(' - ').trim() : '';
        loadLyrics(Player.current, { customTitle, customArtist });
      });
    }
  }
  const trNote = hasTr ? ` · ${t('lyrics_translating_note')} ${langInfo(Player.lyricsLang).name}` : '';
  src.textContent = L.source ? `${t('lyrics_by')} ${L.source}${trNote}` : (hasTr ? `${t('lyrics_translating_note')} ${langInfo(Player.lyricsLang).name}` : '');
  syncLyricsOffsetUI();
  lastLyricIdx = -1;
  if (c) c.scrollTop = 0;
  if (L.lines.length) {
    $('#np-lyric-preview').textContent = '';
    syncFloatLyric('');
  } else if (L.plain) {
    const first = String(L.plain).split('\n').map((x) => x.trim()).find(Boolean) || '';
    $('#np-lyric-preview').textContent = first;
    syncFloatLyric(first);
  } else {
    $('#np-lyric-preview').textContent = '';
    syncFloatLyric('');
  }
  if (typeof syncDrivingLyrics === 'function') syncDrivingLyrics(true);
}
let lastLyricIdx = -1;
function updateLyricHighlight(cur) {
  const L = Player.lyrics;
  if (!L.lines.length) return;
  const adj = cur + getLyricsOffset();
  let idx = -1;
  for (let i = 0; i < L.lines.length; i++) { if (adj >= L.lines[i].t - 0.2) idx = i; else break; }
  if (idx === lastLyricIdx) return;
  lastLyricIdx = idx;
  const c = $('#lyrics-container');
  $$('.lyric-line', c).forEach((el, i) => {
    el.classList.toggle('active', i === idx);
    el.classList.toggle('past', i < idx);
  });
  const active = c.querySelector('.lyric-line.active');
  if (active && c && $('#np-lyrics').classList.contains('active')) {
    const target = active.offsetTop - (c.clientHeight / 2) + (active.offsetHeight / 2);
    c.scrollTo({ top: Math.max(0, target), behavior: 'smooth' });
  }
  const line = idx >= 0 ? L.lines[idx].text : '';
  const tr = idx >= 0 && Player.lyricsLang && L.translatedLang === Player.lyricsLang && L.translatedLines ? (L.translatedLines[idx] || '') : '';
  const preview = tr && tr.toLowerCase() !== line.toLowerCase() ? `${line} — ${tr}` : line;
  $('#np-lyric-preview').textContent = preview;
  syncFloatLyric(preview);
  if (typeof syncWidgetExtra === 'function') syncWidgetExtra(line);
  if (typeof syncDrivingLyrics === 'function') syncDrivingLyrics();
}

/* ---- karaoke (big lyrics) mode ---- */
function applyKaraoke() {
  const on = !!store.get('karaoke', false);
  const pane = $('#np-lyrics');
  if (pane) pane.classList.toggle('karaoke', on);
  const btn = $('#lyrics-karaoke');
  if (btn) {
    btn.classList.toggle('on', on);
    btn.title = on ? 'Karaoke mode on — tap for normal lyrics' : 'Karaoke mode — bigger lyrics';
  }
}
function toggleKaraoke() {
  store.set('karaoke', !store.get('karaoke', false));
  applyKaraoke();
  lastLyricIdx = -2; // force re-highlight/scroll with the new sizing
  toast(store.get('karaoke', false) ? t('karaoke_on') : t('karaoke_off'));
}

/* ================= Lyrics Offset, Lyrics Card, Bre Wrapped, Crossfade, A-B Loop, Driving Mode, Visualizer & ID3 ================= */
function getLyricsOffset(vid = Player.current && Player.current.videoId) {
  if (!vid) return 0;
  const map = store.get('lrc_off', {}) || {};
  return Number(map[vid]) || 0;
}
function setLyricsOffset(delta, reset = false) {
  const vid = Player.current && Player.current.videoId;
  if (!vid) return;
  const map = store.get('lrc_off', {}) || {};
  const next = reset ? 0 : Math.max(-15, Math.min(15, Math.round(((Number(map[vid]) || 0) + delta) * 10) / 10));
  if (next === 0) delete map[vid];
  else {
    map[vid] = next;
    const keys = Object.keys(map);
    if (keys.length > 200) delete map[keys[0]];
  }
  store.set('lrc_off', map);
  syncLyricsOffsetUI();
  lastLyricIdx = -2;
  toast(`Timing lirik: ${next >= 0 ? '+' : ''}${next.toFixed(1)}s`);
}
function syncLyricsOffsetUI() {
  const wrap = $('#lyrics-offset-wrap');
  const valEl = $('#lrc-off-val');
  if (!wrap || !valEl) return;
  const hasSynced = !!(Player.lyrics && Player.lyrics.lines && Player.lyrics.lines.length);
  wrap.classList.toggle('hidden', !hasSynced);
  const off = getLyricsOffset();
  valEl.textContent = `${off > 0 ? '+' : ''}${off.toFixed(1)}s`;
  valEl.classList.toggle('changed', off !== 0);
}
