/* Bre Music — Express backend entry point (mounts modular API routers under lib/) */
const express = require('express');
const path = require('path');

const { registerYtmRoutes } = require('./lib/ytm');
const { registerMediaRoutes } = require('./lib/media');
const { registerLyricsRoutes } = require('./lib/lyrics');
const { registerTranslateRoutes } = require('./lib/translate');
const { registerDeviceRoutes } = require('./lib/devices');
const { registerSocialRoutes } = require('./lib/social');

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
    timestamp: new Date().toISOString(),
  });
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
