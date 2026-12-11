/* Bre Music — Android device tracking (Turso HTTP API + Telegram Bot + Admin dashboard) */
const crypto = require('crypto');
const { fetchTimeout, cleanField, cleanInt, htmlEsc } = require('./utils');

const deviceDedup = new Map();
let _tursoSchemaUrl = '';

function formatDeviceLabel(manufacturer, brand, model) {
  const mfg = cleanField(manufacturer || brand, 40);
  const mdl = cleanField(model, 64);
  if (!mfg) return mdl || 'Unknown Android';
  if (!mdl) return mfg;
  const capMfg = mfg.charAt(0).toUpperCase() + mfg.slice(1);
  if (mdl.toLowerCase().startsWith(mfg.toLowerCase())) return mdl;
  return `${capMfg} ${mdl}`;
}

function formatWibTime(iso) {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
    return wib.toISOString().replace('T', ' ').slice(0, 19) + ' WIB';
  } catch {
    return String(iso || '');
  }
}

function tursoConfig() {
  const rawUrl = String(process.env.TURSO_DATABASE_URL || '').trim();
  const token = String(process.env.TURSO_AUTH_TOKEN || '').trim();
  if (!rawUrl || !token) return null;
  const httpUrl = rawUrl.replace(/^libsql:\/\//i, 'https://').replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(httpUrl)) return null;
  return { httpUrl, token };
}

function tursoArg(v) {
  if (v === null || v === undefined) return { type: 'null' };
  if (typeof v === 'number') {
    if (Number.isInteger(v)) return { type: 'integer', value: String(v) };
    return { type: 'float', value: v };
  }
  return { type: 'text', value: String(v) };
}

function tursoParseRows(execRes) {
  const res = execRes && execRes.result;
  if (!res || !Array.isArray(res.cols) || !Array.isArray(res.rows)) return [];
  const cols = res.cols.map((c) => c.name);
  return res.rows.map((row) => {
    const obj = {};
    for (let i = 0; i < cols.length; i++) {
      const cell = row[i];
      if (!cell || cell.type === 'null') obj[cols[i]] = null;
      else if (cell.type === 'integer') obj[cols[i]] = Number(cell.value);
      else if (cell.type === 'float') obj[cols[i]] = Number(cell.value);
      else obj[cols[i]] = cell.value ?? '';
    }
    return obj;
  });
}

async function tursoPipeline(statements) {
  const cfg = tursoConfig();
  if (!cfg) throw new Error('Turso not configured');
  const requests = statements.map((s) => ({
    type: 'execute',
    stmt: {
      sql: s.sql,
      args: (s.args || []).map(tursoArg),
    },
  }));
  requests.push({ type: 'close' });
  const r = await fetchTimeout(`${cfg.httpUrl}/v2/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ requests }),
  }, 6000);
  if (!r.ok) throw new Error(`Turso HTTP ${r.status}`);
  const j = await r.json();
  if (!j || !Array.isArray(j.results)) throw new Error('Turso bad response');
  const out = [];
  for (let i = 0; i < statements.length; i++) {
    const item = j.results[i];
    if (!item || item.type === 'error') {
      throw new Error((item && item.error && item.error.message) || 'Turso SQL error');
    }
    out.push(tursoParseRows(item.response));
  }
  return out;
}

function extractClientIp(req) {
  const hdr = (req && req.headers) || {};
  const xff = String(hdr['x-forwarded-for'] || '').split(',')[0].trim();
  const raw = xff || String(hdr['x-real-ip'] || hdr['cf-connecting-ip'] || (req && req.socket && req.socket.remoteAddress) || '').trim();
  const cleaned = raw.replace(/^::ffff:/i, '').trim();
  return /^[0-9a-fA-F:.]{3,45}$/.test(cleaned) ? cleaned : '';
}

function extractClientCity(req) {
  const hdr = (req && req.headers) || {};
  const raw = String(hdr['x-vercel-ip-city'] || '').trim();
  if (!raw) return '';
  try { return cleanField(decodeURIComponent(raw), 48); }
  catch { return cleanField(raw, 48); }
}

async function ensureTursoDeviceSchema() {
  const cfg = tursoConfig();
  if (!cfg) return false;
  if (_tursoSchemaUrl === cfg.httpUrl) return true;
  const [, , colRows] = await tursoPipeline([
    {
      sql: `CREATE TABLE IF NOT EXISTS android_devices (
        install_id TEXT PRIMARY KEY,
        manufacturer TEXT NOT NULL DEFAULT '',
        brand TEXT NOT NULL DEFAULT '',
        model TEXT NOT NULL DEFAULT '',
        device TEXT NOT NULL DEFAULT '',
        android_version TEXT NOT NULL DEFAULT '',
        sdk_int INTEGER NOT NULL DEFAULT 0,
        app_version TEXT NOT NULL DEFAULT '',
        version_code INTEGER NOT NULL DEFAULT 0,
        locale TEXT NOT NULL DEFAULT '',
        screen TEXT NOT NULL DEFAULT '',
        country TEXT NOT NULL DEFAULT '',
        city TEXT NOT NULL DEFAULT '',
        ip TEXT NOT NULL DEFAULT '',
        first_seen TEXT NOT NULL,
        last_seen TEXT NOT NULL,
        launches INTEGER NOT NULL DEFAULT 1
      )`,
    },
    { sql: 'CREATE INDEX IF NOT EXISTS idx_android_devices_last_seen ON android_devices(last_seen DESC)' },
    { sql: 'PRAGMA table_info(android_devices)' },
  ]);
  const cols = new Set((colRows || []).map((r) => String(r.name || '').toLowerCase()));
  const alters = [];
  if (cols.size && !cols.has('city')) alters.push({ sql: "ALTER TABLE android_devices ADD COLUMN city TEXT NOT NULL DEFAULT ''" });
  if (cols.size && !cols.has('ip')) alters.push({ sql: "ALTER TABLE android_devices ADD COLUMN ip TEXT NOT NULL DEFAULT ''" });
  if (alters.length) await tursoPipeline(alters);
  _tursoSchemaUrl = cfg.httpUrl;
  return true;
}

async function sendTelegramMessage(htmlText) {
  const token = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(process.env.TELEGRAM_CHAT_ID || '').trim();
  if (!token || !chatId) return false;
  const threadId = String(process.env.TELEGRAM_THREAD_ID || '').trim();
  const body = {
    chat_id: chatId,
    text: htmlText,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
  };
  if (/^\d+$/.test(threadId)) body.message_thread_id = Number(threadId);
  const r = await fetchTimeout(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }, 5500);
  if (!r.ok) throw new Error(`Telegram HTTP ${r.status}`);
  return true;
}

function timingSafeEqualStr(a, b) {
  const ba = Buffer.from(String(a || ''), 'utf8');
  const bb = Buffer.from(String(b || ''), 'utf8');
  if (ba.length !== bb.length || !ba.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function registerDeviceRoutes(app) {
  app.post('/api/device-register', async (req, res) => {
    try {
      const b = req.body && typeof req.body === 'object' ? req.body : {};
      const installId = cleanField(b.installId, 64);
      if (!/^[a-zA-Z0-9_-]{8,64}$/.test(installId)) {
        return res.status(400).json({ error: 'Invalid installId' });
      }
      const rawLegacy = cleanField(b.legacyInstallId, 64);
      const legacyInstallId = (/^[a-zA-Z0-9_-]{8,64}$/.test(rawLegacy) && rawLegacy !== installId) ? rawLegacy : '';

      const manufacturer = cleanField(b.manufacturer, 48);
      const brand = cleanField(b.brand, 48);
      const model = cleanField(b.model, 64);
      const device = cleanField(b.device, 64);
      const androidVersion = cleanField(b.androidVersion, 24);
      const sdkInt = cleanInt(b.sdkInt, 0, 200);
      const appVersion = cleanField(b.appVersion, 24);
      const versionCode = cleanInt(b.versionCode, 0, 9999999);
      const locale = cleanField(b.locale, 24);
      const screen = cleanField(b.screen, 24);
      const rawCountry = (req.headers && (req.headers['x-vercel-ip-country'] || req.headers['cf-ipcountry'])) || b.country || '';
      const country = cleanField(rawCountry, 8).toUpperCase();
      const city = extractClientCity(req);
      const ip = extractClientIp(req);
      const hintRaw = cleanField(b.event, 16).toLowerCase();
      const clientHint = (hintRaw === 'install' || hintRaw === 'update' || hintRaw === 'heartbeat') ? hintRaw : 'install';

      const dedupKey = `${installId}:${appVersion}:${versionCode}`;
      const lastHit = deviceDedup.get(dedupKey);
      const nowMs = Date.now();
      if (lastHit && nowMs - lastHit < 30 * 1000) {
        return res.json({ ok: true, deduped: true });
      }

      const nowIso = new Date(nowMs).toISOString();
      let event = clientHint;
      let prevAppVersion = '';
      let stored = false;
      let totalDevices = null;
      let tursoError = null;

      if (tursoConfig()) {
        try {
          await ensureTursoDeviceSchema();
          const lookupStmts = [
            { sql: 'SELECT install_id, app_version, version_code, launches FROM android_devices WHERE install_id = ? LIMIT 1', args: [installId] },
          ];
          if (legacyInstallId) {
            lookupStmts.push({
              sql: 'SELECT install_id, app_version, version_code, launches FROM android_devices WHERE install_id = ? LIMIT 1',
              args: [legacyInstallId],
            });
          }
          const lookupRes = await tursoPipeline(lookupStmts);
          const existingByNew = (lookupRes[0] && lookupRes[0][0]) || null;
          const existingByLegacy = (lookupRes[1] && lookupRes[1][0]) || null;
          const existing = existingByNew || existingByLegacy;
          if (!existing) {
            event = 'install';
            const [, countRows] = await tursoPipeline([
              {
                sql: `INSERT INTO android_devices (
                  install_id, manufacturer, brand, model, device,
                  android_version, sdk_int, app_version, version_code,
                  locale, screen, country, city, ip, first_seen, last_seen, launches
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
                args: [
                  installId, manufacturer, brand, model, device,
                  androidVersion, sdkInt, appVersion, versionCode,
                  locale, screen, country, city, ip, nowIso, nowIso,
                ],
              },
              { sql: 'SELECT COUNT(*) AS total FROM android_devices' },
            ]);
            totalDevices = countRows[0] ? Number(countRows[0].total) : null;
          } else {
            prevAppVersion = String(existing.app_version || '');
            const prevCode = Number(existing.version_code || 0);
            const versionChanged = (appVersion && appVersion !== prevAppVersion) || (versionCode && versionCode !== prevCode);
            event = versionChanged ? 'update' : 'heartbeat';
            const updateStmts = [];
            if (!existingByNew && existingByLegacy) {
              updateStmts.push({
                sql: `UPDATE android_devices SET
                  install_id = ?,
                  manufacturer = ?, brand = ?, model = ?, device = ?,
                  android_version = ?, sdk_int = ?, app_version = ?, version_code = ?,
                  locale = ?, screen = ?,
                  country = CASE WHEN ? != '' THEN ? ELSE country END,
                  city = CASE WHEN ? != '' THEN ? ELSE city END,
                  ip = CASE WHEN ? != '' THEN ? ELSE ip END,
                  last_seen = ?, launches = launches + 1
                WHERE install_id = ?`,
                args: [
                  installId,
                  manufacturer, brand, model, device,
                  androidVersion, sdkInt, appVersion, versionCode,
                  locale, screen,
                  country, country,
                  city, city,
                  ip, ip,
                  nowIso, legacyInstallId,
                ],
              });
            } else {
              updateStmts.push({
                sql: `UPDATE android_devices SET
                  manufacturer = ?, brand = ?, model = ?, device = ?,
                  android_version = ?, sdk_int = ?, app_version = ?, version_code = ?,
                  locale = ?, screen = ?,
                  country = CASE WHEN ? != '' THEN ? ELSE country END,
                  city = CASE WHEN ? != '' THEN ? ELSE city END,
                  ip = CASE WHEN ? != '' THEN ? ELSE ip END,
                  last_seen = ?, launches = launches + 1
                WHERE install_id = ?`,
                args: [
                  manufacturer, brand, model, device,
                  androidVersion, sdkInt, appVersion, versionCode,
                  locale, screen,
                  country, country,
                  city, city,
                  ip, ip,
                  nowIso, installId,
                ],
              });
              if (existingByLegacy) {
                updateStmts.push({ sql: 'DELETE FROM android_devices WHERE install_id = ?', args: [legacyInstallId] });
              }
            }
            updateStmts.push({ sql: 'SELECT COUNT(*) AS total FROM android_devices' });
            const updateRes = await tursoPipeline(updateStmts);
            const countRows = updateRes[updateRes.length - 1] || [];
            totalDevices = countRows[0] ? Number(countRows[0].total) : null;
          }
          stored = true;
        } catch (e) {
          tursoError = e.message || 'Turso error';
        }
      }

      let notified = false;
      if (event === 'install' || event === 'update') {
        const label = formatDeviceLabel(manufacturer, brand, model);
        const shortId = installId.slice(0, 12);
        const totalLine = totalDevices !== null ? ` (#${totalDevices})` : '';
        const locStr = [city, country].filter(Boolean).join(', ') || '-';
        let msg = '';
        if (event === 'install') {
          msg = [
            `📱 <b>Install Baru Bre Music</b>${htmlEsc(totalLine)}`,
            `• Perangkat: <b>${htmlEsc(label)}</b>${device ? ` (${htmlEsc(device)})` : ''}`,
            `• Android: ${htmlEsc(androidVersion || '?')}${sdkInt ? ` (SDK ${sdkInt})` : ''}`,
            `• Aplikasi: v${htmlEsc(appVersion || '?')}${versionCode ? ` (${versionCode})` : ''}`,
            `• IP: <code>${htmlEsc(ip || '-')}</code>`,
            `• Lokasi / Bahasa: ${htmlEsc(locStr)} / ${htmlEsc(locale || '-')}`,
            screen ? `• Layar: ${htmlEsc(screen)}` : '',
            `• ID: <code>${htmlEsc(shortId)}</code> · ${htmlEsc(formatWibTime(nowIso))}`,
          ].filter(Boolean).join('\n');
        } else {
          msg = [
            `🔄 <b>Update APK Bre Music</b>`,
            `• Perangkat: <b>${htmlEsc(label)}</b>`,
            `• Versi: ${prevAppVersion ? `v${htmlEsc(prevAppVersion)} → ` : ''}<b>v${htmlEsc(appVersion || '?')}</b>${versionCode ? ` (${versionCode})` : ''}`,
            `• Android: ${htmlEsc(androidVersion || '?')}${sdkInt ? ` (SDK ${sdkInt})` : ''}`,
            `• IP: <code>${htmlEsc(ip || '-')}</code> · ${htmlEsc(locStr)}${totalDevices !== null ? ` · Total: ${totalDevices}` : ''}`,
            `• ID: <code>${htmlEsc(shortId)}</code> · ${htmlEsc(formatWibTime(nowIso))}`,
          ].join('\n');
        }
        try {
          notified = await sendTelegramMessage(msg);
        } catch {}
      }

      if (tursoError && !notified) {
        return res.status(503).json({ ok: false, error: tursoError });
      }
      if (!tursoError) {
        if (deviceDedup.size > 1000) {
          const firstKey = deviceDedup.keys().next().value;
          if (firstKey !== undefined) deviceDedup.delete(firstKey);
        }
        deviceDedup.set(dedupKey, nowMs);
      }

      res.json({
        ok: true,
        event,
        stored,
        notified,
        totalDevices,
        ...(tursoError ? { warning: tursoError } : {}),
      });
    } catch (e) {
      res.status(500).json({ error: e.message || 'device register failed' });
    }
  });

  app.get('/api/admin/devices', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const secret = String(process.env.ADMIN_SECRET || '').trim();
      if (!secret) return res.status(503).json({ error: 'ADMIN_SECRET is not configured' });
      const hdr = req.headers || {};
      const bearer = String(hdr.authorization || '').replace(/^Bearer\s+/i, '').trim();
      const provided = String(hdr['x-admin-secret'] || bearer || (req.query && req.query.key) || '').trim();
      if (!timingSafeEqualStr(provided, secret)) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      if (!tursoConfig()) {
        return res.status(503).json({ error: 'Turso is not configured' });
      }

      await ensureTursoDeviceSchema();
      const rawLimit = req.query && req.query.limit;
      const limit = rawLimit !== undefined && rawLimit !== '' ? cleanInt(rawLimit, 1, 200) : 50;
      const cutoff24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const cutoff7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

      const [summaryRows, brandRows, androidRows, appRows, devices] = await tursoPipeline([
        {
          sql: `SELECT
            COUNT(*) AS total,
            SUM(CASE WHEN last_seen >= ? THEN 1 ELSE 0 END) AS active_24h,
            SUM(CASE WHEN last_seen >= ? THEN 1 ELSE 0 END) AS active_7d,
            COALESCE(SUM(launches), 0) AS total_launches
          FROM android_devices`,
          args: [cutoff24h, cutoff7d],
        },
        {
          sql: `SELECT COALESCE(NULLIF(manufacturer, ''), NULLIF(brand, ''), 'Unknown') AS name, COUNT(*) AS count
          FROM android_devices GROUP BY name ORDER BY count DESC LIMIT 15`,
        },
        {
          sql: `SELECT COALESCE(NULLIF(android_version, ''), 'Unknown') AS version, COUNT(*) AS count
          FROM android_devices GROUP BY version ORDER BY count DESC LIMIT 15`,
        },
        {
          sql: `SELECT COALESCE(NULLIF(app_version, ''), 'Unknown') AS version, COUNT(*) AS count
          FROM android_devices GROUP BY version ORDER BY count DESC LIMIT 15`,
        },
        {
          sql: `SELECT install_id, manufacturer, brand, model, device, android_version, sdk_int,
            app_version, version_code, locale, screen, country, city, ip, first_seen, last_seen, launches
          FROM android_devices ORDER BY last_seen DESC LIMIT ?`,
          args: [limit],
        },
      ]);

      const s = summaryRows[0] || {};
      const payload = {
        summary: {
          totalDevices: Number(s.total || 0),
          active24h: Number(s.active_24h || 0),
          active7d: Number(s.active_7d || 0),
          totalLaunches: Number(s.total_launches || 0),
        },
        byBrand: brandRows,
        byAndroid: androidRows,
        byAppVersion: appRows,
        devices,
      };

      if (String((req.query && req.query.view) || '').toLowerCase() === 'html') {
        const rowsHtml = devices.map((d, i) => {
          const loc = [d.city, d.country].filter(Boolean).join(', ') || '-';
          return `<tr>
          <td>${i + 1}</td>
          <td><b>${htmlEsc(formatDeviceLabel(d.manufacturer, d.brand, d.model))}</b><div class="sub">${htmlEsc(String(d.install_id || '').slice(0, 12))} · ${htmlEsc(d.device || '-')}</div></td>
          <td>Android ${htmlEsc(d.android_version || '?')} <span class="sub">(SDK ${Number(d.sdk_int || 0)})</span></td>
          <td>v${htmlEsc(d.app_version || '?')} <span class="sub">(${Number(d.version_code || 0)})</span></td>
          <td><code>${htmlEsc(d.ip || '-')}</code><div class="sub">${htmlEsc(loc)} · ${htmlEsc(d.locale || '-')}</div></td>
          <td>${Number(d.launches || 1)}×</td>
          <td>${htmlEsc(formatWibTime(d.first_seen))}</td>
          <td>${htmlEsc(formatWibTime(d.last_seen))}</td>
        </tr>`;
        }).join('');
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
        return res.send(`<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bre Music · Android Devices</title>
<style>body{margin:0;padding:20px;background:#0e0e0e;color:#f3f3f3;font-family:system-ui,-apple-system,Segoe UI,sans-serif}h1{margin:0 0 16px;font-size:22px}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;margin-bottom:20px}.card{background:#181818;border:1px solid #2a2a2a;border-radius:12px;padding:14px}.card b{display:block;font-size:24px;color:#1ed760}.card span{font-size:12px;color:#aaa}.wrap{overflow-x:auto;background:#161616;border:1px solid #2a2a2a;border-radius:12px}table{width:100%;border-collapse:collapse;font-size:13px}th,td{padding:10px 12px;text-align:left;border-bottom:1px solid #242424}th{color:#aaa;font-weight:600;background:#1b1b1b}.sub{font-size:11px;color:#999}code{font-family:ui-monospace,Consolas,monospace;font-size:12px;color:#9be7b5}</style>
</head><body><h1>Bre Music · Perangkat Android</h1>
<div class="cards">
  <div class="card"><b>${payload.summary.totalDevices}</b><span>Total Device Unik</span></div>
  <div class="card"><b>${payload.summary.active24h}</b><span>Aktif 24 Jam</span></div>
  <div class="card"><b>${payload.summary.active7d}</b><span>Aktif 7 Hari</span></div>
  <div class="card"><b>${payload.summary.totalLaunches}</b><span>Total Kunjungan</span></div>
</div>
<div class="wrap"><table><thead><tr><th>#</th><th>Perangkat</th><th>Android</th><th>Versi APK</th><th>IP &amp; Lokasi</th><th>Buka</th><th>Install</th><th>Terakhir Aktif</th></tr></thead><tbody>${rowsHtml || '<tr><td colspan="8">Belum ada perangkat tercatat.</td></tr>'}</tbody></table></div></body></html>`);
      }

      res.json(payload);
    } catch (e) {
      res.status(500).json({ error: e.message || 'failed to query devices' });
    }
  });
}

module.exports = { registerDeviceRoutes, tursoConfig, tursoPipeline };
