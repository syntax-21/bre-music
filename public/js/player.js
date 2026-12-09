/* Bre Music — Modals, stats, floating widget, toast & desktop Now Playing rail */

/* modal */
#modal { position: fixed; inset: 0; z-index: 80; background: rgba(0, 0, 0, 0.65); display: flex; align-items: center; justify-content: center; backdrop-filter: blur(6px); animation: modalFade 0.2s ease both; }
#modal.hidden { display: none; }
@keyframes modalFade { from { opacity: 0; } to { opacity: 1; } }
.modal-card {
  background: var(--card-hover); border-radius: 16px; padding: 24px;
  width: min(92vw, 420px); max-height: 80vh; overflow-y: auto;
  box-shadow: 0 16px 60px rgba(0, 0, 0, 0.45);
  animation: popIn 0.26s var(--ease) both;
}
.modal-card h3 { margin-bottom: 16px; font-weight: 800; letter-spacing: -0.02em; }
.modal-card input {
  width: 100%; padding: 12px 14px; border-radius: 8px;
  background: var(--hover-strong); border: none; color: var(--text); font-size: 14px;
  margin-bottom: 10px; outline: none; font-weight: 500;
}
.modal-row { display: flex; align-items: center; justify-content: flex-start; gap: 10px; padding: 11px 12px; border-radius: 8px; cursor: pointer; font-size: 14.5px; font-weight: 500; width: 100%; text-align: left; background: transparent; color: var(--text); border: 0; }
.modal-row:hover { background: var(--hover-strong); }
.modal-row.on { color: var(--accent-bright); font-weight: 700; }
html[data-theme="light"] .modal-row.on { color: var(--accent); }
.modal-row .ic { width: 18px; height: 18px; flex-shrink: 0; color: var(--muted); }
.modal-row.on .ic { color: inherit; }
.modal-row > span + span { margin-left: auto; }
.pl-list-label {
  font-size: 11.5px; font-weight: 800; color: var(--muted);
  letter-spacing: 0.08em; text-transform: uppercase;
  padding: 6px 4px 8px;
}
.pl-pick {
  gap: 12px; padding: 10px 10px;
  background: var(--elevated);
  margin-bottom: 6px;
}
.pl-pick:hover { background: var(--card); }
.pl-pick-art, .pl-pick-ph {
  width: 44px; height: 44px; border-radius: 6px;
  object-fit: cover; background: var(--card); flex-shrink: 0;
}
.pl-pick-ph {
  display: flex; align-items: center; justify-content: center;
  background: linear-gradient(135deg, #450af5 0%, #1db954 70%);
  color: #fff;
}
.pl-pick-ph .ic { width: 20px; height: 20px; color: #fff; }
.pl-pick-meta { min-width: 0; flex: 1; text-align: left; }
.pl-pick-name {
  display: block; font-size: 15px; font-weight: 800; color: var(--text);
  letter-spacing: -0.02em; line-height: 1.25;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.pl-pick-count { display: block; font-size: 12.5px; font-weight: 600; color: var(--muted); margin-top: 3px; }
/* add-to-playlist: membership indicator + find box */
.pl-check { margin-left: auto; flex-shrink: 0; width: 20px; display: flex; align-items: center; justify-content: center; color: var(--accent-bright); }
.pl-check .ic { width: 17px; height: 17px; }
.pl-pick.in .pl-pick-name { color: var(--accent-bright); }
.pl-pick-ph.liked { background: linear-gradient(135deg, #450af5 0%, #8d67ab 48%, #1db954 100%); }
.pl-filter {
  width: 100%; padding: 10px 14px; border-radius: 8px; margin-bottom: 10px;
  background: var(--hover-strong); border: none; color: var(--text); font-size: 14px; outline: none; font-weight: 500;
}
.pl-filter::placeholder { color: var(--muted); }
html[data-theme="light"] .pl-pick { background: #f4f4f4; }
html[data-theme="light"] .pl-pick:hover { background: #ececec; }
html[data-theme="light"] .pl-pick-name { color: #121212; }
.modal-row.disabled, .modal-row[disabled] { opacity: 0.35; pointer-events: none; }
.sm-head { display: flex; gap: 12px; align-items: center; margin-bottom: 14px; }
.sm-head img { width: 56px; height: 56px; border-radius: 8px; object-fit: cover; background: var(--elevated); flex-shrink: 0; }
.sm-meta { min-width: 0; }
.sm-t { font-size: 15px; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sm-s { font-size: 13px; color: var(--muted); margin-top: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.modal-actions { margin-top: 14px; display: flex; justify-content: flex-end; gap: 8px; }
.modal-actions.hidden { display: none; }

.pl-form { display: flex; flex-direction: column; align-items: stretch; gap: 0; }
.pl-form-cover {
  width: 120px; height: 120px; border-radius: 12px; margin: 4px auto 18px;
  display: flex; align-items: center; justify-content: center;
  background: linear-gradient(135deg, #450af5 0%, #1db954 55%, #c4efd9 100%);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
}
.pl-form-cover .ic { width: 42px; height: 42px; color: #fff; fill: currentColor; }
.pl-form-cover.im { background: linear-gradient(135deg, #e13300 0%, #ff8a00 50%, #ffd36b 100%); }
.pl-form-label {
  font-size: 12px; font-weight: 800; color: var(--muted);
  letter-spacing: 0.06em; text-transform: uppercase; margin-bottom: 8px;
}
.modal-card .pl-form-input {
  width: 100%; padding: 14px 16px; border-radius: 10px;
  background: var(--elevated); border: none; color: var(--text);
  font-size: 16px; font-weight: 600; outline: none;
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--text) 12%, transparent);
  margin-bottom: 8px; transition: box-shadow 0.15s, background 0.15s;
}
.pl-form-input::placeholder { color: var(--subdued); font-weight: 500; }
.pl-form-input:focus {
  background: var(--card);
  box-shadow: inset 0 0 0 2px var(--accent-bright);
}
.pl-form-input.shake { animation: plShake 0.38s ease; }
@keyframes plShake {
  0%, 100% { transform: none; }
  25% { transform: translateX(-6px); }
  75% { transform: translateX(6px); }
}
.pl-form-hint { font-size: 13px; color: var(--muted); font-weight: 500; margin-bottom: 18px; line-height: 1.4; }
.pl-form-actions { display: flex; justify-content: flex-end; align-items: center; gap: 10px; }
.pl-form-actions .pill-btn.primary { padding: 12px 22px; font-size: 14px; }
.pl-presets { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
.pl-presets .chip { margin: 0; }
.pl-presets .chip.active { background: var(--accent-bright); color: #000; }
@media (max-width: 860px) {
  .pl-form-cover { width: 100px; height: 100px; }
  .pl-form-actions { flex-direction: column-reverse; }
  .pl-form-actions .pill-btn { width: 100%; justify-content: center; }
}

/* stats */
.stats-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 14px; margin-bottom: 30px; }
.stat-card {
  background: var(--card); border-radius: var(--radius-lg); padding: 20px; text-align: center;
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--text) 6%, transparent);
}
.stat-num { font-size: 32px; font-weight: 900; letter-spacing: -0.04em; color: var(--accent-bright); }
.stat-lbl { font-size: 12.5px; color: var(--muted); font-weight: 600; margin-top: 4px; }
.stat-bar-row { display: flex; align-items: center; gap: 12px; padding: 6px 0; }
.sb-rank {
  width: 22px; flex-shrink: 0; font-size: 13px; font-weight: 800;
  color: var(--muted); font-variant-numeric: tabular-nums; text-align: center;
}
.sb-name { width: 160px; font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sb-bar { flex: 1; height: 10px; background: var(--hover-strong); border-radius: 5px; overflow: hidden; }
.sb-bar div { height: 100%; background: var(--accent-bright); border-radius: 5px; }
.sb-n { width: 40px; text-align: right; font-size: 12.5px; color: var(--muted); font-variant-numeric: tabular-nums; }

#np-sb.on { border-color: var(--accent-bright); color: var(--accent-bright); }

/* ---------- floating widget ---------- */
#float-widget {
  position: fixed;
  z-index: 70;
  width: min(400px, calc(100vw - 24px));
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px;
  border-radius: 16px;
  background: color-mix(in srgb, var(--card-hover) 88%, var(--accent) 6%);
  backdrop-filter: blur(22px);
  -webkit-backdrop-filter: blur(22px);
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.45), 0 0 0 1px color-mix(in srgb, var(--text) 8%, transparent);
  cursor: grab;
  user-select: none;
  touch-action: none;
  animation: popIn 0.22s ease;
}
#float-widget.hidden { display: none; }
#float-widget.dragging { cursor: grabbing; animation: none; }
#fw-art {
  width: 64px; height: 64px; border-radius: 8px; object-fit: cover;
  background: var(--elevated); flex-shrink: 0;
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.35);
}
.fw-meta { min-width: 0; flex: 1; }
#fw-title {
  font-size: 13.5px; font-weight: 700; white-space: nowrap;
  overflow: hidden; text-overflow: ellipsis; letter-spacing: -0.02em;
}
#fw-artist {
  font-size: 11.5px; color: var(--muted); margin-top: 2px;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
#fw-lyric {
  margin-top: 5px;
  font-size: 12px; font-weight: 700; letter-spacing: -0.02em;
  color: var(--accent-bright);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  cursor: pointer; min-height: 0; line-height: 1.3;
}
#fw-lyric:empty { display: none; }
#fw-lyric:hover { color: var(--text); }
.fw-bar {
  margin-top: 8px; height: 4px; background: var(--bar-bg);
  border-radius: 99px; cursor: pointer; overflow: hidden;
}
#fw-fill { height: 100%; width: 0; background: var(--accent-bright); border-radius: 99px; }
.fw-controls { display: flex; align-items: center; gap: 2px; flex-shrink: 0; }
.fw-btn {
  width: 32px; height: 32px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  color: var(--text); cursor: pointer;
}
.fw-btn:hover { background: var(--hover-strong); }
.fw-btn .ic { width: 16px; height: 16px; }
.fw-play {
  width: 36px; height: 36px;
  background: var(--play-bg); color: var(--play-fg);
}
.fw-play:hover { transform: scale(1.06); background: var(--play-bg); }
.fw-play .ic { width: 16px; height: 16px; }
body.float-mode #miniplayer { opacity: 0; pointer-events: none; }
body.float-mode.has-player #main,
body.float-mode.has-player #sidebar,
body.float-mode.has-player #nowplaying { margin-bottom: 0; }
#mini-float.on, #np-float.on { color: var(--accent-bright); }
#np-float.on { border-color: var(--accent-bright); }

#toast {
  position: fixed; bottom: calc(var(--player-h) + 18px); left: 50%;
  transform: translateX(-50%) translateY(0);
  /* Spotify-style: dark pill with a thin accent edge + white text */
  background: #2a2a2a; color: #fff;
  padding: 13px 22px; max-width: min(460px, calc(100vw - 32px));
  border-radius: 10px; font-size: 14px; font-weight: 600; letter-spacing: -0.01em;
  line-height: 1.35; text-align: center; z-index: 90;
  display: inline-flex; align-items: center; gap: 10px;
  box-shadow: 0 10px 34px rgba(0, 0, 0, 0.5), inset 0 0 0 1px hsla(0, 0%, 100%, 0.07);
  transition: opacity 0.28s var(--ease), transform 0.28s var(--ease);
}
/* a green accent bar on the left, like Spotify's confirmation toasts */
#toast::before {
  content: ""; width: 4px; align-self: stretch; border-radius: 99px;
  background: var(--accent-bright); flex-shrink: 0;
}
#toast.toast-error::before { background: #e13300; } /* red bar for failures */
html[data-theme="light"] #toast {
  background: #2a2a2a; color: #fff;
  box-shadow: 0 10px 34px rgba(0, 0, 0, 0.28), inset 0 0 0 1px hsla(0, 0%, 100%, 0.07);
}
#toast.hidden { opacity: 0; pointer-events: none; transform: translateX(-50%) translateY(12px); }

/* Hidden player. Default 720² = YouTube Music audio (hd720). .hq-audio = YouTube max. */
#yt-holder {
  position: fixed;
  width: 720px;
  height: 720px;
  left: 0;
  top: 0;
  opacity: 0.001;
  pointer-events: none;
  z-index: -1;
  overflow: hidden;
}
#yt-holder iframe,
#yt-player {
  width: 720px !important;
  height: 720px !important;
}
#pip-canvas, #pip-video {
  position: fixed;
  width: 90px;
  height: 160px;
  left: 0;
  bottom: 0;
  opacity: 0.01;
  pointer-events: none;
  z-index: -1;
}
body.hq-audio #yt-holder {
  width: 1920px;
  height: 1080px;
}
body.hq-audio #yt-holder iframe,
body.hq-audio #yt-player {
  width: 1920px !important;
  height: 1080px !important;
}

.skeleton {
  background: linear-gradient(90deg, var(--card) 25%, var(--card-hover) 50%, var(--card) 75%);
  background-size: 200% 100%; animation: sk 1.4s infinite; border-radius: var(--radius);
}
@keyframes sk { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }
@keyframes fadeUp { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
/* smoother, snappier page transition (Spotify-like easing) */
@keyframes viewEnter { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
@keyframes popIn { from { opacity: 0; transform: scale(0.97) translateY(6px); } to { opacity: 1; transform: none; } }
@keyframes slideInRight { from { opacity: 0; transform: translateX(16px); } to { opacity: 1; transform: none; } }

/* Narrow laptop/landscape overlay (sidebar on, NP still fullscreen): don't leave a tiny floating cover */
@media (min-width: 861px) and (max-width: 899px) {
  .np-art-wrap { width: min(38vw, 400px); }
  #np-player.active { justify-content: flex-start; gap: 16px; overflow: hidden; }
  .np-volume { display: none; }
  .np-tabs { flex-wrap: nowrap; }
}

/* Now Playing as a right side panel (Spotify 2024). Lowered from 1100px to
   900px so it also appears on phones in desktop/landscape mode. 900-1099px
   uses a slimmer panel so the centre content isn't squeezed. */
@media (min-width: 900px) and (max-width: 1099px) {
  #nowplaying:not(.hidden) { width: 300px; }
  #sidebar { width: 220px; }
}
@media (min-width: 900px) {
  #nowplaying:not(.hidden) {
    position: relative; inset: auto; width: 340px; flex-shrink: 0;
    height: auto; align-self: stretch; border-radius: var(--radius);
    transform: none; opacity: 1; pointer-events: auto; z-index: 5;
    overflow: hidden; overflow: clip; order: 3;
    animation: slideInRight 0.32s var(--ease) both;
  }
  #nowplaying.hidden { display: none; transform: none; }
  #nowplaying .np-inner {
    max-width: none;
    padding: 10px 14px 12px;
    height: 100%;
  }
  #nowplaying .np-handle { display: none; }
  #nowplaying .np-caption { font-size: 10px; letter-spacing: 1.6px; }
  #nowplaying .np-tabs {
    flex-wrap: nowrap;
    gap: 4px;
    margin: 8px 0 4px;
    justify-content: flex-start;
  }
  #nowplaying .np-tab { padding: 5px 9px; font-size: 11.5px; }
  #nowplaying .np-tab .ic { display: none; }
  #nowplaying .np-body { min-height: 0; }
  #nowplaying .np-pane { padding: 6px 0 0; overflow-x: hidden; }
  #nowplaying #np-lyrics.active { padding: 0; overflow: hidden; }
  #nowplaying .lyrics-tools {
    position: static;
    left: auto;
    right: auto;
    top: auto;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 6px;
    padding: 8px 8px 6px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.07);
    flex-shrink: 0;
  }
  html[data-theme="light"] #nowplaying .lyrics-tools { border-bottom-color: rgba(0, 0, 0, 0.08); }
  #nowplaying .lyrics-trans-btn { max-width: 140px; height: 30px; padding: 0 10px; font-size: 11.5px; }
  #nowplaying .lyrics-karaoke { width: 30px; height: 30px; }
  #nowplaying #lyrics-container { padding: 14px 12px 24vh; }
  #nowplaying #queue-list,
  #nowplaying #related-list { padding: 2px 0; }
  #nowplaying .track { gap: 10px; padding: 6px 6px; width: 100%; }
  #nowplaying .track img,
  #nowplaying .track .art-ph-track { width: 38px; height: 38px; flex-shrink: 0; }
  #nowplaying .track .tmeta { min-width: 0; flex: 1; overflow: hidden; }
  #nowplaying .track .tt { font-size: 13.5px; }
  #nowplaying .track .ts { font-size: 12px; margin-top: 2px; }
  #nowplaying .track .tdur { min-width: 0; font-size: 11.5px; flex-shrink: 0; }
  #nowplaying .track .tdur:empty { display: none; }
  #nowplaying .track .tbtn { display: none; }
  #nowplaying .track .btn-more { display: inline-flex !important; opacity: 0.72; flex-shrink: 0; padding: 5px; }
  #nowplaying .track:hover .btn-more,
  #nowplaying .track.playing .btn-more { opacity: 1; }
  #nowplaying #np-player.active {
    justify-content: flex-start;
    align-items: stretch;
    gap: clamp(6px, 1.1vh, 10px);
    overflow-y: auto;
    overflow-x: hidden;
    scrollbar-width: none;
    padding-bottom: 6px;
  }
  #nowplaying #np-player.active::-webkit-scrollbar { display: none; }
  #nowplaying .np-art-wrap {
    width: min(100%, 312px, max(136px, calc(100vh - 495px)));
    max-width: 100%;
    flex-shrink: 0;
    align-self: center;
  }
  #nowplaying .np-meta { text-align: left; flex-shrink: 0; }
  #nowplaying #np-title {
    font-size: 15.5px;
    line-height: 1.25;
    text-align: left;
    padding: 0;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  #nowplaying #np-artist { text-align: left; padding: 0; font-size: 13.5px; }
  #nowplaying .np-seek { max-width: none; flex-shrink: 0; }
  #nowplaying .np-controls { gap: 12px; justify-content: center; flex-shrink: 0; }
  #nowplaying .play-big { width: 48px; height: 48px; }
  #nowplaying .np-actions {
    gap: 8px;
    flex-wrap: nowrap;
    justify-content: flex-start;
    flex-shrink: 0;
  }
  #nowplaying .np-actions .pill-btn {
    padding: 8px;
    border-color: transparent;
    background: hsla(0, 0%, 100%, 0.08);
  }
  #nowplaying .np-actions .pill-btn span { display: none; }
  #nowplaying .np-actions .pill-btn .ic { width: 16px; height: 16px; }
  #nowplaying #np-speed span,
  #nowplaying #np-quality span { display: inline; font-size: 11px; font-weight: 800; }
  #nowplaying .np-volume { display: none; }
  #nowplaying .np-vol-pill { display: none; }
  #nowplaying #np-lyric-preview { max-width: none; text-align: left; font-size: 12px; flex-shrink: 0; }
  #nowplaying #np-lyric-preview:empty { display: none; }
  body.np-open.has-player #nowplaying { margin-bottom: var(--player-h); }
}

/* Volume modal & Android volume button */
.vol-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}
.vol-modal-pct {
  font-size: 28px;
  font-weight: 900;
  letter-spacing: -0.04em;
  color: var(--accent-bright);
  font-variant-numeric: tabular-nums;
}
html[data-theme="light"] .vol-modal-pct { color: var(--accent); }
.vol-slider-row {
  margin-bottom: 14px;
}
.vol-slider-row input[type="range"] {
  width: 100%;
  accent-color: var(--accent-bright);
  cursor: pointer;
  margin: 0;
  padding: 0;
  background: transparent;
}
.vol-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}
.vol-presets .chip { margin: 0; }
.vol-presets .chip.active { background: var(--accent-bright); color: #000; }
#vol-modal-mute.on,
#np-vol-btn.on,
#tb-vol-btn.on,
#home-vol-btn.on { color: var(--accent-bright); }
html[data-theme="light"] #vol-modal-mute.on,
html[data-theme="light"] #np-vol-btn.on,
html[data-theme="light"] #tb-vol-btn.on,
html[data-theme="light"] #home-vol-btn.on { color: var(--accent); }
