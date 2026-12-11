/* Bre Music — Express backend entry point (mounts modular API routers under lib/) */
const express = require('express');
const fs = require('fs');
const path = require('path');

const { registerYtmRoutes } = require('./lib/ytm');
const { registerMediaRoutes } = require('./lib/media');
const { registerLyricsRoutes } = require('./lib/lyrics');
const { registerTranslateRoutes } = require('./lib/translate');
const { registerDeviceRoutes, tursoConfig } = require('./lib/devices');
const { registerSocialRoutes } = require('./lib/social');
const pkg = require('./package.json');

const STARTED_AT = Date.now();
const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Permissions-Policy', 'microphone=(self), geolocation=(), camera=()');
  next();
});
app.use(express.json({ limit: '512kb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ok: true,
    version: pkg.version || '1.2.0',
    uptimeSec: Math.floor((Date.now() - STARTED_AT) / 1000),
    turso: !!tursoConfig(),
    timestamp: new Date().toISOString(),
  });
});

let _cachedChangelog = null;
app.get('/api/changelog', (req, res) => {
  try {
    if (_cachedChangelog === null) {
      const p = path.join(__dirname, 'CHANGELOG.md');
      _cachedChangelog = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
    }
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json({ version: pkg.version || '1.2.0', markdown: _cachedChangelog });
  } catch {
    res.status(500).json({ error: 'Could not read changelog' });
  }
});

registerYtmRoutes(app);
registerMediaRoutes(app);
registerLyricsRoutes(app);
registerTranslateRoutes(app);
registerDeviceRoutes(app);
registerSocialRoutes(app);

app.use((req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => console.log(`Bre Music running on :${PORT}`));
}
module.exports = app;
