/* Bre Music — Centralized Settings view (#/settings) */

function formatBytes(bytes) {
  const b = Number(bytes) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

async function viewSettings(view, isStale = () => false) {
  const th = currentTheme();
  const ac = currentAccent();
  const reg = currentRegion();
  const bl = Library.blacklist;
  const apkVer = (window.BreAndroid && typeof window.BreAndroid.getAppVersion === 'function')
    ? (() => { try { return window.BreAndroid.getAppVersion(); } catch { return ''; } })()
    : '';
  const hasApkUpdate = !!(window.BreAndroid && typeof window.BreAndroid.checkForUpdate === 'function');

  const swatches = [
    ['green', '#1db954', 'Green'],
    ['blue', '#3da5ff', 'Blue'],
    ['purple', '#a78bfa', 'Purple'],
    ['rose', '#fb7185', 'Rose'],
    ['amber', '#fbbf24', 'Amber'],
    ['dynamic', '', t('accent_dynamic')],
  ];

  view.innerHTML = `
    <div class="hello-row">
      <div>
        <div class="greeting">Bre Music ${apkVer ? `APK v${esc(apkVer)}` : 'v1.2.0'}</div>
        <h1 class="page-title">${esc(t('settings'))}</h1>
      </div>
    </div>
    <div class="settings-page">
      <section class="settings-group">
        <div class="settings-group-title">Tampilan & Personalisasi</div>
        <div class="settings-row">
          <div class="settings-meta">
            <div class="settings-lbl">${esc(t('toggle_theme'))}</div>
            <div class="settings-sub">Pilih Gelap, AMOLED Hitam murni (hemat layar OLED), atau Terang</div>
          </div>
          <div class="settings-ctrl">
            <button type="button" class="chip${th === 'dark' ? ' active' : ''}" data-set-theme="dark">${esc(t('theme_dark'))}</button>
            <button type="button" class="chip${th === 'amoled' ? ' active' : ''}" data-set-theme="amoled">${esc(t('theme_amoled'))}</button>
            <button type="button" class="chip${th === 'light' ? ' active' : ''}" data-set-theme="light">${esc(t('theme_light'))}</button>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-meta">
            <div class="settings-lbl">${esc(t('accent_color'))}</div>
            <div class="settings-sub">Aksen tombol & sorotan, termasuk mode Dinamis mengikuti sampul lagu</div>
          </div>
          <div class="swatch-row">
            ${swatches.map(([id, hex, lbl]) => `<button type="button" class="swatch-btn${id === 'dynamic' ? ' dyn' : ''}${ac === id ? ' active' : ''}" data-set-accent="${id}" title="${esc(lbl)}"${hex ? ` style="background:${hex}"` : ''}></button>`).join('')}
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-meta">
            <div class="settings-lbl">${esc(t('choose_language'))}</div>
            <div class="settings-sub">${esc(langInfo(currentLang()).name)}</div>
          </div>
          <div class="settings-ctrl">
            <button type="button" class="pill-btn" id="set-lang-btn">${icon('i-globe')}<span>${esc(langInfo(currentLang()).name)}</span></button>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-meta">
            <div class="settings-lbl">${esc(t('region_label'))}</div>
            <div class="settings-sub">Mengubah tangga lagu (Charts) dan rekomendasi beranda berdasarkan negara</div>
          </div>
          <div class="settings-ctrl">
            <select id="set-region" class="region-sel" aria-label="${esc(t('region_label'))}">
              ${REGIONS.map((r) => `<option value="${r.code}"${r.code === reg ? ' selected' : ''}>${esc(r.name)}</option>`).join('')}
            </select>
          </div>
        </div>
      </section>

      <section class="settings-group">
        <div class="settings-group-title">Pemutaran & Audio</div>
        <div class="settings-row">
          <div class="settings-meta">
            <div class="settings-lbl">${esc(t('equalizer'))}</div>
            <div class="settings-sub">5-Band Custom EQ, Bass Boost, 3D Virtualizer & profil Speaker/Headset</div>
          </div>
          <div class="settings-ctrl">
            <button type="button" class="pill-btn" id="set-eq-btn">${icon('i-eq')}<span>${esc(t('open'))}</span></button>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-meta">
            <div class="settings-lbl">${esc(t('data_saver'))}</div>
            <div class="settings-sub">${esc(t('data_saver_sub'))}</div>
          </div>
          <div class="settings-ctrl">
            <button type="button" class="chip${Player.dataSaver ? ' active' : ''}" id="set-datasaver">${esc(Player.dataSaver ? t('on') : t('off'))}</button>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-meta">
            <div class="settings-lbl">${esc(t('hq_wifi_only'))}</div>
            <div class="settings-sub">${esc(t('hq_wifi_only_sub'))}</div>
          </div>
          <div class="settings-ctrl">
            <button type="button" class="chip${Player.hqWifiOnly ? ' active' : ''}" id="set-hqwifi">${esc(Player.hqWifiOnly ? t('on') : t('off'))}</button>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-meta">
            <div class="settings-lbl">${esc(t('sponsorblock'))}</div>
            <div class="settings-sub">Lewati intro/outro non-musik secara otomatis</div>
          </div>
          <div class="settings-ctrl">
            <button type="button" class="chip${Player.sbEnabled ? ' active' : ''}" id="set-sb">${esc(Player.sbEnabled ? t('on') : t('off'))}</button>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-meta">
            <div class="settings-lbl">${esc(t('radio_blacklist'))} (${bl.songs.length + bl.artists.length})</div>
            <div class="settings-sub">${esc(t('radio_blacklist_sub'))}</div>
          </div>
          <div class="settings-ctrl">
            <button type="button" class="pill-btn" id="set-bl-btn">${icon('i-block')}<span>Kelola</span></button>
          </div>
        </div>
      </section>

      <section class="settings-group">
        <div class="settings-group-title">Sinkronisasi & Sosial (Tanpa Akun)</div>
        <div class="settings-row">
          <div class="settings-meta">
            <div class="settings-lbl">${esc(t('device_sync'))}</div>
            <div class="settings-sub">${esc(t('device_sync_sub'))}</div>
          </div>
          <div class="settings-ctrl">
            <button type="button" class="pill-btn primary" id="set-sync-btn">${icon('i-qr')}<span>${esc(t('open'))}</span></button>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-meta">
            <div class="settings-lbl">${esc(t('listening_room'))}</div>
            <div class="settings-sub">${esc(t('listening_room_sub'))}</div>
          </div>
          <div class="settings-ctrl">
            <button type="button" class="pill-btn" id="set-room-btn">${icon('i-users')}<span>${RoomSync.active ? RoomSync.code : esc(t('open'))}</span></button>
          </div>
        </div>
      </section>

      <section class="settings-group">
        <div class="settings-group-title">${esc(t('storage_data'))}</div>
        <div class="settings-row">
          <div class="settings-meta">
            <div class="settings-lbl">Penyimpanan Lokal (IndexedDB)</div>
            <div class="settings-sub" id="set-storage-info">Menghitung…</div>
          </div>
          <div class="settings-ctrl">
            <button type="button" class="pill-btn" id="set-clear-lrc">${esc(t('clear_lyrics_cache'))}</button>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-meta">
            <div class="settings-lbl">Backup & Restore JSON</div>
            <div class="settings-sub">Cadangkan seluruh playlist, favorit, progres podcast & pengaturan</div>
          </div>
          <div class="settings-ctrl">
            <button type="button" class="pill-btn" id="set-bk-btn">${icon('i-download')}<span>${esc(t('backup'))}</span></button>
            <button type="button" class="pill-btn" id="set-rs-btn">${icon('i-upload')}<span>${esc(t('restore'))}</span></button>
          </div>
        </div>
      </section>

      <section class="settings-group">
        <div class="settings-group-title">${esc(t('whats_new'))} & Status</div>
        <div class="settings-row">
          <div class="settings-meta">
            <div class="settings-lbl">${esc(t('backend_status'))}</div>
            <div class="settings-sub" id="set-health-info">Memeriksa server…</div>
          </div>
          <div class="settings-ctrl">
            ${hasApkUpdate ? `<button type="button" class="pill-btn primary" id="set-upd-btn">${icon('i-repeat')}<span>${esc(t('update_app'))}</span></button>` : ''}
          </div>
        </div>
        <div class="changelog-box" id="set-changelog">Memuat catatan rilis…</div>
      </section>
    </div>`;

  $$('[data-set-theme]', view).forEach((b) => b.addEventListener('click', () => {
    setTheme(b.dataset.setTheme);
    viewSettings(view, isStale);
  }));
  $$('[data-set-accent]', view).forEach((b) => b.addEventListener('click', () => {
    applyAccent(b.dataset.setAccent);
    $$('[data-set-accent]', view).forEach((x) => x.classList.toggle('active', x === b));
    toast(`${t('accent_color')}: ${b.title}`);
  }));
  $('#set-lang-btn', view).addEventListener('click', () => openLanguageModal('app'));
  $('#set-region', view).addEventListener('change', (e) => {
    setRegion(e.target.value);
    toast(`${t('region_label')}: ${e.target.options[e.target.selectedIndex].text}`);
  });
  $('#set-eq-btn', view).addEventListener('click', openEqualizerModal);
  $('#set-datasaver', view).addEventListener('click', () => {
    Player.dataSaver = !Player.dataSaver;
    store.set('data_saver', Player.dataSaver);
    applyPlaybackQuality();
    syncVisualizerState();
    viewSettings(view, isStale);
    toast(`${t('data_saver')}: ${Player.dataSaver ? t('on') : t('off')}`);
  });
  $('#set-hqwifi', view).addEventListener('click', () => {
    Player.hqWifiOnly = !Player.hqWifiOnly;
    store.set('hq_wifi_only', Player.hqWifiOnly);
    applyPlaybackQuality();
    viewSettings(view, isStale);
    toast(`${t('hq_wifi_only')}: ${Player.hqWifiOnly ? t('on') : t('off')}`);
  });
  $('#set-sb', view).addEventListener('click', () => { toggleSB(); viewSettings(view, isStale); });
  $('#set-bl-btn', view).addEventListener('click', openBlacklistModal);
  $('#set-sync-btn', view).addEventListener('click', () => openDeviceSyncModal('send'));
  $('#set-room-btn', view).addEventListener('click', openRoomModal);
  $('#set-bk-btn', view).addEventListener('click', openBackupForm);
  $('#set-rs-btn', view).addEventListener('click', openRestoreForm);
  $('#set-clear-lrc', view).addEventListener('click', async () => {
    await OfflineDB.clearLyricsCache();
    toast('Cache lirik dibersihkan');
    viewSettings(view, isStale);
  });
  const updBtn = $('#set-upd-btn', view);
  if (updBtn) updBtn.addEventListener('click', () => { try { window.BreAndroid.checkForUpdate(); } catch {} });

  // Async storage stats, health check & changelog
  OfflineDB.storageStats().then((st) => {
    if (isStale()) return;
    const el = $('#set-storage-info', view);
    if (el) el.textContent = `${st.trackCount} lagu offline (${formatBytes(st.totalBytes)}) · ${st.lyricsCount} lirik tersimpan`;
  });
  fetch('/api/health').then((r) => r.json()).then((h) => {
    if (isStale()) return;
    const el = $('#set-health-info', view);
    if (el) el.innerHTML = `<span class="health-dot"></span>Online · Backend v${esc(h.version || '1.2.0')} · Turso Sync: ${h.turso ? 'Aktif' : 'Memori Lokal'}`;
  }).catch(() => {
    if (isStale()) return;
    const el = $('#set-health-info', view);
    if (el) el.innerHTML = `<span class="health-dot off"></span>Offline — Mode lokal aktif`;
  });
  fetch('/api/changelog').then((r) => r.json()).then((d) => {
    if (isStale()) return;
    const el = $('#set-changelog', view);
    if (el) el.textContent = (d && d.markdown) ? d.markdown : 'Belum ada catatan rilis.';
  }).catch(() => {
    if (isStale()) return;
    const el = $('#set-changelog', view);
    if (el) el.textContent = 'Catatan rilis membutuhkan koneksi internet.';
  });
}

function openBlacklistModal() {
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  if (actions) actions.classList.remove('hidden');
  $('#modal-title').textContent = t('radio_blacklist');
  const render = () => {
    const bl = Library.blacklist;
    if (!bl.songs.length && !bl.artists.length) {
      body.innerHTML = `<div class="pl-form-hint">Belum ada lagu atau artis yang diblokir dari radio autoplay.</div>`;
      return;
    }
    body.innerHTML = `
      ${bl.artists.length ? `<div class="pl-list-label">${esc(t('artists'))}</div>` + bl.artists.map((a) => `
        <div class="blacklist-item"><span>${esc(a)}</span><button type="button" class="pill-btn" data-uba="${esc(a)}" style="padding:4px 10px;font-size:12px">Buka Blokir</button></div>`).join('') : ''}
      ${bl.songs.length ? `<div class="pl-list-label" style="margin-top:10px">${esc(t('songs'))}</div>` + bl.songs.map((s) => `
        <div class="blacklist-item"><span>${esc(s.title)}${s.artist ? ` — ${esc(s.artist)}` : ''}</span><button type="button" class="pill-btn" data-ubs="${esc(s.videoId)}" style="padding:4px 10px;font-size:12px">Hapus</button></div>`).join('') : ''}`;
    $$('[data-uba]', body).forEach((b) => b.addEventListener('click', () => { Library.unblockArtist(b.dataset.uba); render(); }));
    $$('[data-ubs]', body).forEach((b) => b.addEventListener('click', () => { Library.unblockSong(b.dataset.ubs); render(); }));
  };
  render();
  modal.classList.remove('hidden');
}
