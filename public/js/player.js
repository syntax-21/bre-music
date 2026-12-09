/* Bre Music — Miniplayer, mobile nav, fullscreen Now Playing & lyrics */

/* ---------- player bar ---------- */
#miniplayer {
  position: fixed; left: 0; right: 0; bottom: 0; height: var(--player-h);
  /* subtle accent from the current cover (set as "r, g, b" on :root), fading
     to the base colour — like Spotify. Falls back to flat --bg when unset. */
  background: var(--bg);
  background-image: linear-gradient(0deg, rgba(var(--player-accent, 128, 128, 128), 0) 0%, rgba(var(--player-accent, 128, 128, 128), 0.20) 100%);
  display: grid; grid-template-columns: 1fr 2fr 1fr; align-items: center;
  padding: 0 16px; z-index: 40; gap: 16px;
  border-top: 1px solid color-mix(in srgb, var(--text) 6%, transparent);
  transition: background-image 0.5s ease;
  animation: slideUpBar 0.34s var(--ease) both;
}
#miniplayer.hidden { display: none; animation: none; }
@keyframes slideUpBar { from { opacity: 0; transform: translateY(100%); } to { opacity: 1; transform: none; } }
body.has-player #main, body.has-player #sidebar { margin-bottom: var(--player-h); }
body.np-open.has-player #nowplaying { margin-bottom: var(--player-h); }

.pb-left { display: flex; align-items: center; gap: 13px; min-width: 0; }
#mini-art {
  width: 56px; height: 56px; border-radius: 6px; object-fit: cover;
  background: var(--elevated); cursor: pointer;
  transition: transform 0.2s, box-shadow 0.2s;
}
#mini-art:hover { transform: scale(1.04); }
.mini-meta { min-width: 0; cursor: pointer; }
#mini-title {
  font-size: 13.5px; font-weight: 600;
  overflow: hidden; text-overflow: ellipsis;
  white-space: nowrap;
}
@media (min-width: 861px) {
  #mini-title {
    white-space: normal;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    line-height: 1.25;
  }
}
#mini-title:hover { text-decoration: underline; }
#mini-artist { font-size: 11.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 3px; }
#mini-artist.linkish { cursor: pointer; }
#mini-artist.linkish:hover { color: var(--text); text-decoration: underline; }
#mini-like { font-size: 16px; }

.pb-center {
  display: flex; flex-direction: column; align-items: center; gap: 8px;
  max-width: 720px; width: 100%; justify-self: center;
}
.pb-buttons { display: flex; align-items: center; gap: 18px; }
.icon-btn {
  padding: 5px; border-radius: 50%; color: var(--muted); line-height: 0;
  transition: color 0.15s, transform 0.12s, background 0.12s;
}
.icon-btn .ic { width: 18px; height: 18px; }
.icon-btn.sm .ic { width: 16px; height: 16px; }
/* Podcast mode: -15s / +30s skip buttons replace shuffle / repeat */
.pod-only { display: none; }
body.podcast-mode .pod-only { display: inline-flex; }
body.podcast-mode #np-shuffle, body.podcast-mode #np-repeat { display: none; }
.pod-only .ic { width: 28px; height: 28px; }
.icon-btn:hover { color: var(--text); transform: scale(1.08); }
.icon-btn.liked { color: var(--accent-bright); }
#mini-shuffle.on, #mini-repeat.on, #np-shuffle.on, #np-repeat.on, #np-sleep.on { color: var(--accent-bright); }
.play-circle {
  width: 36px; height: 36px; border-radius: 50%;
  background: var(--play-bg); color: var(--play-fg);
  display: flex; align-items: center; justify-content: center;
  transition: transform 0.12s;
}
.play-circle .ic { width: 17px; height: 17px; }
.play-circle:hover { transform: scale(1.08); }
.pb-seek {
  display: flex; align-items: center; gap: 10px; width: 100%;
  font-size: 11.5px; color: var(--muted); font-variant-numeric: tabular-nums;
}
.pb-bar { flex: 1; height: 4px; background: var(--bar-bg); border-radius: 2px; position: relative; cursor: pointer; }
#mini-progress-fill { height: 100%; width: 0%; background: var(--bar-fill); border-radius: 2px; }
.pb-bar:hover { height: 6px; }
.pb-bar:hover #mini-progress-fill { background: var(--accent-bright); }
.pb-knob {
  position: absolute; top: 50%; width: 12px; height: 12px; border-radius: 50%;
  background: var(--play-bg); transform: translate(-50%, -50%); left: 0%;
  opacity: 0; transition: opacity 0.15s; pointer-events: none;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
}
.pb-bar:hover .pb-knob { opacity: 1; }

.pb-right { display: flex; align-items: center; gap: 9px; justify-self: end; }
.pb-vol-ic { color: var(--muted); line-height: 0; }
.pb-vol-ic .ic { width: 16px; height: 16px; }
.vol-ic { width: 16px; height: 16px; color: var(--muted); }
#mini-mute.on .ic, #np-mute.on .ic { color: var(--accent-bright); }
#mini-volume, #np-volume { accent-color: var(--bar-fill); height: 4px; cursor: pointer; }
#mini-volume { width: 93px; }
#mini-volume:hover, #np-volume:hover { accent-color: var(--accent-bright); }

/* ---------- bottom nav mobile ---------- */
#nav-mobile { display: none; }

/* ---------- now playing ---------- */
#nowplaying {
  position: fixed; inset: 0; z-index: 60;
  overflow: hidden;
  overflow: clip;
  /* base tinted with the current cover's accent colour, fading to dark —
     so the whole Now Playing screen takes on the song's colour (Spotify) */
  background:
    linear-gradient(180deg, rgba(var(--np-accent, 30, 30, 30), 0.55) 0%, rgba(18, 18, 18, 0.9) 55%, #121212 100%),
    #121212;
  color: #fff;
  transition: transform 0.42s var(--ease), opacity 0.32s var(--ease), background 0.6s ease;
}
#nowplaying.hidden { transform: translateY(100%); pointer-events: none; opacity: 0; }
#np-bg {
  position: absolute; inset: 0; background-size: cover; background-position: center;
  filter: blur(80px) brightness(0.3) saturate(1.3); transform: scale(1.45);
  opacity: 0.55; /* let the accent base show through */
  transition: background-image 0.6s ease;
}
#np-bg::after {
  content: ""; position: absolute; inset: 0;
  background:
    linear-gradient(180deg, rgba(0, 0, 0, 0.3) 0%, rgba(0, 0, 0, 0.45) 40%, rgba(0, 0, 0, 0.7) 100%);
}
.np-handle {
  display: none; width: 42px; height: 5px; border-radius: 99px;
  background: hsla(0, 0%, 100%, 0.35); margin: 6px auto 0;
}
.np-inner { position: relative; height: 100%; display: flex; flex-direction: column; max-width: 820px; margin: 0 auto; padding: 12px 24px 26px; }
.np-topbar { display: flex; align-items: center; justify-content: space-between; }
.np-caption { font-size: 11px; letter-spacing: 2.5px; text-transform: uppercase; color: rgba(255,255,255,.7); font-weight: 700; }
.np-topbar .icon-btn {
  color: #fff;
  background: rgba(0, 0, 0, 0.4);
  width: 36px; height: 36px;
  display: flex; align-items: center; justify-content: center;
}
.np-topbar .icon-btn:hover { color: #fff; background: rgba(0, 0, 0, 0.55); }
.np-tabs { display: flex; gap: 8px; justify-content: center; margin: 12px 0 6px; flex-wrap: wrap; }
.np-tab {
  display: inline-flex; align-items: center; gap: 7px;
  padding: 7px 16px; border-radius: 999px; font-size: 13px;
  color: rgba(255,255,255,.78); background: hsla(0, 0%, 100%, 0.14); font-weight: 700;
  transition: background 0.15s, color 0.15s, transform 0.15s;
}
.np-tab .ic { width: 14px; height: 14px; }
.np-tab:hover { color: #fff; transform: scale(1.04); }
.np-tab.active { background: #fff; color: #111; }
.np-body { flex: 1; overflow: hidden; position: relative; }
.np-pane { display: none; height: 100%; overflow-y: auto; padding: 12px 4px; }
.np-pane.active { display: flex; flex-direction: column; }
#np-player.active { align-items: center; justify-content: center; gap: 18px; }
.np-art-wrap {
  width: min(56vw, 360px); aspect-ratio: 1;
  filter: drop-shadow(0 28px 50px rgba(0, 0, 0, 0.55));
  transition: transform 0.45s ease;
}
body:not(.paused) .np-art-wrap { transform: scale(1.01); }
#np-art { width: 100%; height: 100%; border-radius: 12px; object-fit: cover; background: var(--elevated); }
.np-meta { text-align: center; width: 100%; }
#np-title { font-size: 24px; font-weight: 800; letter-spacing: -0.03em; color: #fff; }
#np-artist { font-size: 15px; color: rgba(255,255,255,.72); margin-top: 5px; font-weight: 500; }
#np-artist.linkish { cursor: pointer; }
#np-artist.linkish:hover { color: #fff; text-decoration: underline; }
.np-seek { display: flex; align-items: center; gap: 10px; width: 100%; max-width: 520px; font-size: 11.5px; color: rgba(255,255,255,.65); font-variant-numeric: tabular-nums; }
#nowplaying .icon-btn { color: rgba(255,255,255,.82); }
#nowplaying .icon-btn:hover { color: #fff; }
#nowplaying .play-big { background: #fff !important; color: #111 !important; }
#nowplaying .pill-btn { color: #fff; border-color: hsla(0,0%,100%,.34); background: hsla(0,0%,100%,.10); }
#nowplaying .pill-btn:hover { border-color: #fff; }
#nowplaying .track .tt, #nowplaying .q-head, #nowplaying .q-empty-title { color: #fff; }
#nowplaying .track .ts, #nowplaying .track .tdur, #nowplaying .q-note, #nowplaying .q-hint, #nowplaying .loading-note, #nowplaying .q-empty-s { color: rgba(255,255,255,.65); }
#nowplaying .track .tbtn { color: rgba(255,255,255,.7); }
#nowplaying .q-clear { color: #1ed760; }
#nowplaying .empty-title { color: #fff; }
#nowplaying .empty-s { color: rgba(255,255,255,.65); }
#nowplaying .empty-ic { background: rgba(255,255,255,.1); color: rgba(255,255,255,.7); }
.np-seek input { flex: 1; accent-color: var(--accent-bright); height: 4px; }
.np-controls { display: flex; align-items: center; gap: 22px; }
.play-big {
  width: 64px; height: 64px; background: var(--play-bg); color: var(--play-fg) !important;
  border-radius: 50%; display: flex; align-items: center; justify-content: center;
  transition: transform 0.12s;
}
.play-big .ic { width: 26px; height: 26px; }
.play-big:hover { transform: scale(1.07); }
.np-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; justify-content: center; }
.np-actions .np-extra { display: none !important; }
#np-more.has-on { color: #1ed760; border-color: rgba(30, 215, 96, 0.55); }
.np-volume { display: flex; align-items: center; gap: 6px; }
.np-volume input { width: 100px; }
#np-lyric-preview {
  font-size: 13.5px; color: rgba(255,255,255,.78); text-align: center; min-height: 18px;
  cursor: pointer; max-width: 520px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 600;
  text-shadow: 0 1px 8px rgba(0,0,0,.55);
}
#np-lyric-preview:hover { color: #fff; }

/* lyrics — always light-on-dark so album art never washes out the text */
#np-lyrics {
  background: linear-gradient(180deg, rgba(0,0,0,.15), rgba(0,0,0,.42));
  border-radius: 12px;
  overflow: hidden;
}
#lyrics-container { position: relative; min-height: 0; flex: 1; overflow-y: auto; padding: 28vh 16px; scroll-behavior: smooth; }
.lyric-line {
  font-size: clamp(20px, 3.2vw, 28px); font-weight: 800;
  color: rgba(255, 255, 255, 0.42); padding: 9px 4px; cursor: pointer;
  transition: color 0.22s, transform 0.22s, text-shadow 0.22s; line-height: 1.35; letter-spacing: -0.02em;
  text-shadow: 0 1px 10px rgba(0,0,0,.35);
}
.lyric-line:hover { color: rgba(255,255,255,.92); }
.lyric-line.active {
  color: #ffffff;
  transform: translateX(4px);
  text-shadow: 0 2px 18px rgba(0,0,0,.65), 0 0 24px rgba(30,215,96,.25);
}
.lyric-line.past { color: rgba(255, 255, 255, 0.62); }
.lyric-plain {
  font-size: 17px; line-height: 1.9; color: rgba(255,255,255,.92);
  white-space: pre-wrap; font-weight: 500;
  text-shadow: 0 1px 10px rgba(0,0,0,.55);
}
.lyrics-empty { color: rgba(255,255,255,.65); text-align: center; padding-top: 22vh; font-weight: 600; text-shadow: 0 1px 8px rgba(0,0,0,.5); }
.lyrics-manual-form {
  display: flex; align-items: center; gap: 8px; max-width: 380px; margin: 0 auto;
}
.lyrics-manual-form input {
  flex: 1; min-width: 0; padding: 9px 14px; border-radius: 999px;
  border: 1px solid rgba(255,255,255,.28); background: rgba(0,0,0,.42);
  color: #fff; font-size: 14px; font-weight: 500; outline: none;
}
.lyrics-manual-form input:focus { border-color: var(--accent-bright); }
.lyrics-manual-form input::placeholder { color: rgba(255,255,255,.5); }
#lyrics-source { font-size: 11px; color: rgba(255,255,255,.4); text-align: center; padding: 6px 8px 8px; flex-shrink: 0; }

/* karaoke (big lyrics) + translation toolbar */
#np-lyrics { position: relative; }
.lyrics-tools {
  position: absolute; top: 8px; left: 8px; right: 8px; z-index: 4;
  display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 6px;
}
.lyrics-trans-btn {
  height: 34px; padding: 0 12px; border-radius: 999px;
  background: rgba(0,0,0,.52); color: rgba(255,255,255,.9);
  backdrop-filter: blur(10px);
  display: inline-flex; align-items: center; gap: 6px;
  font-size: 12px; font-weight: 700; max-width: 165px;
  transition: background 0.15s, color 0.15s, transform 0.12s;
}
.lyrics-trans-btn span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.lyrics-trans-btn .ic { width: 15px; height: 15px; flex-shrink: 0; }
.lyrics-trans-btn:hover { color: #fff; background: rgba(0,0,0,.7); transform: scale(1.03); }
.lyrics-trans-btn.on { background: var(--accent-bright); color: #000; }
.lyrics-karaoke {
  width: 34px; height: 34px; border-radius: 50%;
  background: rgba(0,0,0,.52); color: rgba(255,255,255,.85);
  backdrop-filter: blur(10px);
  display: flex; align-items: center; justify-content: center;
  transition: background 0.15s, color 0.15s, transform 0.12s;
}
.lyrics-karaoke:hover { color: #fff; transform: scale(1.08); }
.lyrics-karaoke .ic { width: 16px; height: 16px; }
.lyrics-karaoke.on { background: var(--accent-bright); color: #000; }
#np-lyrics:not(.active) .lyrics-tools { display: none; }
.lyric-tr {
  display: block; margin-top: 4px;
  font-size: 0.58em; font-weight: 600; line-height: 1.38;
  color: rgba(255, 255, 255, 0.52); letter-spacing: 0;
}
.lyric-line.active .lyric-tr { color: rgba(30, 215, 96, 0.94); }
.lyric-line.past .lyric-tr { color: rgba(255, 255, 255, 0.42); }
.lyric-plain-row { margin-bottom: 10px; }
.lyric-plain-orig { display: block; }
.lyric-plain-tr { display: block; font-size: 0.84em; color: rgba(30, 215, 96, 0.88); font-weight: 500; margin-top: 2px; }
.lyric-plain-gap { height: 14px; }
#np-lyrics.karaoke .lyric-line {
  font-size: clamp(28px, 5vw, 44px);
  font-weight: 900; padding: 14px 4px; letter-spacing: -0.03em;
  color: rgba(255, 255, 255, 0.28);
}
#np-lyrics.karaoke .lyric-line.active {
  color: #fff; transform: translateX(6px) scale(1.02);
}
#np-lyrics.karaoke .lyric-line.past { color: rgba(255, 255, 255, 0.5); }
#np-lyrics.karaoke .lyric-plain { font-size: 22px; line-height: 2.1; }

#queue-list, #related-list { padding: 4px; }
.q-head {
  font-size: 12px; font-weight: 800; color: var(--muted);
  padding: 18px 8px 8px; letter-spacing: 0.06em; text-transform: uppercase;
}
.q-head-row { display: flex; align-items: center; justify-content: space-between; }
.q-clear { font-size: 12px; font-weight: 700; color: var(--accent-bright); text-transform: none; letter-spacing: 0; }
.q-clear:hover { color: var(--text); }
.q-context {
  font-size: 13px; color: var(--text); font-weight: 600; line-height: 1.4;
  padding: 6px 8px 0;
}
.q-context b { font-weight: 800; }
#nowplaying .q-context { color: #fff; }
#nowplaying .q-context b { color: #fff; }
.q-note {
  font-size: 12.5px; color: var(--muted); font-weight: 600; line-height: 1.45;
  padding: 4px 8px 2px;
}
.q-hint {
  font-size: 13px; color: var(--muted); font-weight: 500; line-height: 1.5;
  padding: 4px 8px 10px; display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
}
.q-hint .ic { width: 16px; height: 16px; flex-shrink: 0; }
.q-empty { text-align: center; padding: 48px 16px; }
.q-empty-title { font-size: 16px; font-weight: 800; margin-bottom: 8px; }
.q-empty-s { font-size: 13.5px; color: var(--muted); font-weight: 500; line-height: 1.5; }
.q-num {
  width: 18px; text-align: center; font-size: 12px; font-weight: 800;
  color: var(--accent-bright); flex-shrink: 0; font-variant-numeric: tabular-nums;
}
.track.q-user { background: color-mix(in srgb, var(--accent) 8%, transparent); }
.track.q-radio { opacity: 0.88; }
.track.q-radio .tt { font-weight: 500; }
#mini-queue.has-q, #mini-queue-m.has-q { color: var(--accent-bright); }
#np-playnext.hidden, #np-queueadd.hidden { display: none !important; }
.q-modal-row { display: flex; gap: 8px; margin-bottom: 14px; flex-wrap: wrap; }
.song-sheet { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px; }
.ss-art {
  width: min(220px, 70vw); height: min(220px, 70vw); border-radius: 12px;
  object-fit: cover; background: var(--elevated);
  box-shadow: 0 16px 40px rgba(0,0,0,.45); margin-bottom: 6px;
}
.ss-title { font-size: 20px; font-weight: 800; letter-spacing: -.03em; line-height: 1.25; max-width: 100%; }
.ss-artist { font-size: 14px; color: var(--muted); font-weight: 500; margin-bottom: 8px; }
.ss-play { width: 100%; justify-content: center; padding: 14px 28px; font-size: 16px; }
.ss-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; width: 100%; }
@media (max-width: 980px){
  #mini-queue { display: none; }

}
@media (min-width: 981px) {
  #mini-queue-m { display: none; }
}
.loading-note { color: var(--muted); text-align: center; padding: 40px 0; font-weight: 500; }
