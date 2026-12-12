/* Bre Music — Application entry point (control bindings, keyboard shortcuts, service worker & boot) */

$('#modal-cancel').addEventListener('click', closeModal);
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });

/* ================= wire up controls ================= */
$('#mini-play').addEventListener('click', (e) => { e.stopPropagation(); togglePlay(); });
$('#mini-next').addEventListener('click', (e) => { e.stopPropagation(); nextTrack(false); });
$('#mini-prev').addEventListener('click', (e) => { e.stopPropagation(); prevTrack(); });
$('#mini-like').addEventListener('click', (e) => { e.stopPropagation(); if (Player.current) Library.toggleFav(Player.current); });
/* open Now Playing from art / title / expand button (Spotify behaviour) */
const openNP = (e) => {
  e.stopPropagation();
  Player.pending = null;
  renderNowPlaying();
  renderPlayButtons();
  updateLikeButtons();
  openNowPlaying();
};
$('#mini-art').addEventListener('click', openNP);
$('.mini-meta').addEventListener('click', openNP);
$('#mini-open').addEventListener('click', openNP);
const openQueue = (e) => { e.stopPropagation(); openNowPlaying(); switchNPTab('queue'); };
$('#mini-queue').addEventListener('click', openQueue);
$('#mini-queue-m').addEventListener('click', openQueue);
const miniLyricsBtn = $('#mini-lyrics');
if (miniLyricsBtn) miniLyricsBtn.addEventListener('click', (e) => { e.stopPropagation(); openNowPlaying(); switchNPTab('lyrics'); });
/* shuffle / repeat on the bar (synced with Now Playing buttons) */
$('#mini-shuffle').addEventListener('click', (e) => {
  e.stopPropagation();
  Player.shuffle = !Player.shuffle;
  $('#mini-shuffle').classList.toggle('on', Player.shuffle);
  $('#np-shuffle').classList.toggle('on', Player.shuffle);
  persistQueue();
  toast(Player.shuffle ? t('shuffle_on') : t('shuffle_off'));
});
$('#mini-repeat').addEventListener('click', (e) => {
  e.stopPropagation();
  Player.repeat = (Player.repeat + 1) % 3;
  const on = Player.repeat > 0;
  const ic = icon(Player.repeat === 2 ? 'i-repeat-1' : 'i-repeat');
  $('#mini-repeat').classList.toggle('on', on); $('#mini-repeat').innerHTML = ic;
  $('#np-repeat').classList.toggle('on', on); $('#np-repeat').innerHTML = ic;
  persistQueue();
  toast([t('repeat_off'), t('repeat_all'), t('repeat_one')][Player.repeat]);
});

/* volume on the bar */
$('#mini-volume').addEventListener('input', (e) => onVolumeInput(e.target.value));
$('#mini-mute').addEventListener('click', (e) => { e.stopPropagation(); toggleMute(); });
/* click-to-seek on the bar */
$('#mini-bar').addEventListener('click', (e) => {
  if (Player.cued) return;
  const r = e.currentTarget.getBoundingClientRect();
  const frac = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  const dur = activeDuration();
  if (dur) activeSeekTo(frac * dur);
});
$('#np-close').addEventListener('click', closeNowPlaying);
$('#np-play').addEventListener('click', toggleNowPlayingPlay);
$('#np-next').addEventListener('click', () => nextTrack(false));
$('#np-prev').addEventListener('click', prevTrack);
$('#np-back15').addEventListener('click', () => seekBy(-15));
$('#np-fwd30').addEventListener('click', () => seekBy(30));
$('#np-like').addEventListener('click', () => focusedSong() && Library.toggleFav(focusedSong()));
$('#np-playnext').addEventListener('click', () => {
  const s = focusedSong();
  if (!s) return;
  queueSong(s, true);
  Player.pending = null;
  renderNowPlaying();
  renderPlayButtons();
  updateLikeButtons();
  switchNPTab('queue');
});
$('#np-queueadd').addEventListener('click', () => {
  const s = focusedSong();
  if (!s) return;
  queueSong(s, false);
  Player.pending = null;
  renderNowPlaying();
  renderPlayButtons();
  updateLikeButtons();
  switchNPTab('queue');
});
$('#np-addpl').addEventListener('click', () => focusedSong() && openAddToPlaylist(focusedSong()));
$('#np-download').addEventListener('click', () => focusedSong() && downloadSong(focusedSong()));
$('#np-shuffle').addEventListener('click', function () {
  Player.shuffle = !Player.shuffle;
  this.classList.toggle('on', Player.shuffle);
  $('#mini-shuffle').classList.toggle('on', Player.shuffle);
  persistQueue();
  toast(Player.shuffle ? t('shuffle_on') : t('shuffle_off'));
});
$('#np-repeat').addEventListener('click', function () {
  Player.repeat = (Player.repeat + 1) % 3;
  const on = Player.repeat > 0;
  const ic = icon(Player.repeat === 2 ? 'i-repeat-1' : 'i-repeat');
  this.classList.toggle('on', on); this.innerHTML = ic;
  $('#mini-repeat').classList.toggle('on', on); $('#mini-repeat').innerHTML = ic;
  persistQueue();
  toast([t('repeat_off'), t('repeat_all'), t('repeat_one')][Player.repeat]);
});
$('#np-speed').addEventListener('click', cycleSpeed);
$('#np-float').addEventListener('click', toggleFloatWidget);
$('#mini-float').addEventListener('click', (e) => { e.stopPropagation(); toggleFloatWidget(); });
$('#np-quality').addEventListener('click', toggleQuality);
$('#np-sb').addEventListener('click', toggleSB);
$('#np-volume').addEventListener('input', (e) => onVolumeInput(e.target.value));
$('#np-mute').addEventListener('click', (e) => { e.stopPropagation(); toggleMute(); });
$('#np-lyric-preview').addEventListener('click', () => switchNPTab('lyrics'));
$('#np-sleep').addEventListener('click', openSleepTimer);
const npShare = $('#np-share');
if (npShare) npShare.addEventListener('click', () => shareSong(focusedSong()));
const npMore = $('#np-more');
if (npMore) npMore.addEventListener('click', openNowPlayingMore);
$('#np-artist').addEventListener('click', (e) => { e.stopPropagation(); goToArtist(focusedSong()); });

let seekDragging = false;
const range = $('#np-range');
range.addEventListener('input', () => { seekDragging = true; });
range.addEventListener('change', () => {
  seekDragging = false;
  if (isPreviewing()) return;
  const dur = activeDuration();
  if (dur) activeSeekTo((range.value / 1000) * dur);
});

$$('.np-tab').forEach((t) => t.addEventListener('click', () => switchNPTab(t.dataset.nptab)));

const karaokeBtn = $('#lyrics-karaoke');
if (karaokeBtn) karaokeBtn.addEventListener('click', toggleKaraoke);
const lyricsTransBtn = $('#lyrics-trans-btn');
if (lyricsTransBtn) lyricsTransBtn.addEventListener('click', () => openLanguageModal('lyrics'));
const lyricsRomanBtn = $('#lyrics-roman-btn');
if (lyricsRomanBtn) lyricsRomanBtn.addEventListener('click', toggleLyricsRoman);
const lyricsLrcBtn = $('#lyrics-lrc-btn');
if (lyricsLrcBtn) lyricsLrcBtn.addEventListener('click', importLocalLrcFile);
const npVideoBtn = $('#np-video-btn');
if (npVideoBtn) npVideoBtn.addEventListener('click', toggleVideoMode);
const langToggleBtn = $('#lang-toggle');
if (langToggleBtn) langToggleBtn.addEventListener('click', () => openLanguageModal('app'));
const tbSetBtn = $('#tb-settings-btn');
if (tbSetBtn) tbSetBtn.addEventListener('click', () => go('#/settings'));
const tbRoomBtn = $('#tb-room-btn');
if (tbRoomBtn) tbRoomBtn.addEventListener('click', openRoomModal);
const roomOpenBtn = $('#room-banner-open');
if (roomOpenBtn) roomOpenBtn.addEventListener('click', openRoomModal);
const offGoBtn = $('#offline-go-btn');
if (offGoBtn) offGoBtn.addEventListener('click', () => go('#/library/offline'));

document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
  if (e.code === 'ArrowRight' && e.shiftKey) nextTrack(false);
  if (e.code === 'ArrowLeft' && e.shiftKey) prevTrack();
  if (e.code === 'Escape') {
    if ($('#driving-mode') && !$('#driving-mode').classList.contains('hidden')) closeDrivingMode();
    else if ($('#modal') && !$('#modal').classList.contains('hidden')) closeModal();
    else closeNowPlaying();
  }
  if (e.code === 'KeyL') toggleTheme();
  if (e.code === 'KeyM') toggleMute();
  if (e.code === 'KeyP') { e.preventDefault(); toggleFloatWidget(); }
});

/* topbar back / forward (Spotify chrome) */
$('#nav-back').addEventListener('click', () => history.back());
$('#nav-fwd').addEventListener('click', () => history.forward());

const libCollapseBtn = $('#lib-collapse');
if (libCollapseBtn) libCollapseBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  setSidebarCollapsed(!document.body.classList.contains('lib-collapsed'));
});
$('#lib-title-btn').addEventListener('click', () => {
  // while collapsed, the library icon is the only control — use it to expand;
  // otherwise it opens the library page
  if (document.body.classList.contains('lib-collapsed')) setSidebarCollapsed(false);
  else go('#/library');
});
if (store.get('lib_collapsed', false)) setSidebarCollapsed(true);
const sideQBtn = $('#side-queue-btn');
if (sideQBtn) sideQBtn.addEventListener('click', () => { openNowPlaying(); switchNPTab('queue'); });
const sideQClr = $('#side-q-clear');
if (sideQClr) sideQClr.addEventListener('click', (e) => { e.stopPropagation(); clearUserQueue(); });
$('#miniplayer').addEventListener('click', (e) => {
  if (e.target.closest('button, input, .pb-bar, .pb-seek')) return;
  Player.pending = null;
  renderNowPlaying();
  renderPlayButtons();
  updateLikeButtons();
  openNowPlaying();
});

/* PWA: register a minimal (no-cache) service worker so the app is installable.
   Also clear any legacy 'smw-' caches left by the old service worker. */
if ('serviceWorker' in navigator) {
  if (window.caches) caches.keys().then((ks) => ks.forEach((k) => k.startsWith('smw-') && caches.delete(k))).catch(() => {});
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

/* ---- local offline <audio> events ---- */
(() => {
  const a = localAudio();
  if (!a) return;
  a.addEventListener('ended', () => { if (isOfflineSong()) nextTrack(true); });
  a.addEventListener('loadedmetadata', () => { if (isOfflineSong()) { maybeRetryLyrics(); syncAndroidPlayback(true); } });
  a.addEventListener('play', () => { if (isOfflineSong()) { document.body.classList.remove('paused'); renderPlayButtons(); syncAndroidMedia(); syncAndroidPlayback(true); } });
  a.addEventListener('pause', () => { if (isOfflineSong()) { document.body.classList.add('paused'); renderPlayButtons(); syncAndroidMedia(); syncAndroidPlayback(true); } });
})();

/* boot */
(() => {
  const splash = $('#splash');
  if (!splash) return;
  const hide = () => {
    if (splash.classList.contains('gone')) return;
    splash.classList.add('gone');
    setTimeout(() => splash.remove(), 700);
  };
  window.addEventListener('load', () => setTimeout(hide, 1500));
  setTimeout(hide, 2800);
})();
applyStaticI18n();
ensureActiveLanguage();
renderNav();
renderSideQueue();
applyAccent();
updateThemeIcon();
updateOfflineBanner();
if (window.BreAndroid && typeof window.BreAndroid.isExternalAudioConnected === 'function') {
  try { Player._eqProfile = window.BreAndroid.isExternalAudioConnected() ? 'headset' : 'speaker'; } catch (_e) {}
}
applyEqualizer();
syncVisualizerState();
if (typeof updateLyricsRomanButton === 'function') updateLyricsRomanButton();
if (typeof RoomSync !== 'undefined') RoomSync.updateUI();
initMobileGestures();
const pwaBtn = $('#pwa-install-btn');
if (pwaBtn) pwaBtn.addEventListener('click', triggerPwaInstall);
const lrcMinus = $('#lrc-off-minus');
if (lrcMinus) lrcMinus.addEventListener('click', () => setLyricsOffset(-0.5));
const lrcPlus = $('#lrc-off-plus');
if (lrcPlus) lrcPlus.addEventListener('click', () => setLyricsOffset(0.5));
const lrcVal = $('#lrc-off-val');
if (lrcVal) lrcVal.addEventListener('click', () => setLyricsOffset(0, true));
const lrcSearchBtn = $('#lyrics-search-btn');
if (lrcSearchBtn) lrcSearchBtn.addEventListener('click', openManualLyricsModal);
const lrcCardBtn = $('#lyrics-card-btn');
if (lrcCardBtn) lrcCardBtn.addEventListener('click', openLyricsCardModal);
const abPill = $('#np-ab-pill');
if (abPill) abPill.addEventListener('click', openAbLoopModal);
const dmClose = $('#dm-close');
if (dmClose) dmClose.addEventListener('click', closeDrivingMode);
const dmPrev = $('#dm-prev');
if (dmPrev) dmPrev.addEventListener('click', prevTrack);
const dmPlay = $('#dm-play');
if (dmPlay) dmPlay.addEventListener('click', togglePlay);
const dmNext = $('#dm-next');
if (dmNext) dmNext.addEventListener('click', () => nextTrack(false));
const dmLike = $('#dm-like');
if (dmLike) dmLike.addEventListener('click', () => Player.current && Library.toggleFav(Player.current));
$('#theme-toggle').addEventListener('click', toggleTheme);
const tbVolBtn = $('#tb-vol-btn');
if (tbVolBtn) {
  if (hasNativeVolume()) tbVolBtn.classList.remove('hidden');
  tbVolBtn.addEventListener('click', openVolumeModal);
}
const npVolBtn = $('#np-vol-btn');
if (npVolBtn) npVolBtn.addEventListener('click', openVolumeModal);
$('#tb-search').addEventListener('click', openSearchWithFocus);
$('#np-sb').classList.toggle('on', Player.sbEnabled);
updateQualityButton();
syncNpMore();
bindFloatWidget(document);
enableDrag($('#float-widget'));
if (window.BreAndroid && typeof window.BreAndroid.getMediaVolume === 'function') {
  try {
    const sysVol = Number(window.BreAndroid.getMediaVolume());
    if (Number.isFinite(sysVol) && sysVol >= 0 && sysVol <= 100) {
      store.set('vol', sysVol);
      Player.muted = sysVol <= 0;
      store.set('muted', Player.muted);
      if (sysVol > 0) Player.preMuteVol = sysVol;
    }
  } catch (_e) {}
}
const savedVol = store.get('vol', 100);
$('#mini-volume').value = savedVol;
$('#np-volume').value = savedVol;
applyVolumeUI({ syncNative: false }); // reflect saved/device volume + mute state on the controls at boot without changing system volume
applyKaraoke(); // restore karaoke (big lyrics) preference
document.addEventListener('error', (e) => {
  const el = e.target;
  if (!el || el.tagName !== 'IMG') return;
  if (el.classList.contains('logo-img') || el.closest('#splash')) return;
  if (el.id === 'mini-art' || el.id === 'np-art' || el.id === 'fw-art') {
    if (el.src && !el.src.startsWith('data:')) el.src = coverPlaceholder();
    return;
  }
  if (el.dataset.fb) return;
  el.dataset.fb = '1';
  const ph = document.createElement('div');
  ph.className = 'art-ph';
  if (el.classList.contains('pl-pick-art')) ph.classList.add('pl-pick-ph');
  if (el.closest('.track')) ph.classList.add('art-ph-track');
  else if (el.closest('.sq-row')) ph.classList.add('art-ph-sq');
  else if (el.closest('.quick-card')) ph.classList.add('art-ph-quick');
  else if (el.closest('.sr-top')) ph.classList.add('art-ph-sr');
  else if (el.closest('.lib-row')) ph.classList.add('art-ph-lib');
  else if (el.closest('.sm-head')) ph.classList.add('art-ph-sm');
  else if (el.closest('.detail-head')) ph.classList.add('detail-ph');
  ph.innerHTML = icon('i-note');
  if (el.parentNode) el.parentNode.replaceChild(ph, el);
}, true);
window.addEventListener('pagehide', persistQueue);
document.addEventListener('visibilitychange', () => { if (document.hidden) persistQueue(); });
try { restoreQueue(); } catch (e) { console.error('restoreQueue failed:', e); }
route();
