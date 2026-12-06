const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');

const config = require('./config');
const { getDbStatus, getSetupStatus } = require('./config/supabase');
const { notFound, errorHandler } = require('./utils/http');
const { maintenanceGuard } = require('./middleware/maintenance');

const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');
const trackingRoutes = require('./routes/tracking');
const ratesRoutes = require('./routes/rates');
const shipmentRoutes = require('./routes/shipments');
const contactRoutes = require('./routes/contact');

const app = express();

app.locals.config = config;

app.set('trust proxy', 1);

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", 'https://cdn.tailwindcss.com', 'https://cdn.jsdelivr.net', 'https://unpkg.com', 'https://cdnjs.cloudflare.com'],
      scriptSrcAttr: ["'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://unpkg.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      imgSrc: ["'self'", 'data:', 'https:'],
      connectSrc: ["'self'"],
      frameAncestors: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      ...(config.isProduction ? { upgradeInsecureRequests: [] } : {}),
    },
  },
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

app.use(cors({ origin: config.clientUrl, credentials: true }));
app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(morgan(config.isProduction ? 'combined' : 'dev'));

app.use('/api', rateLimit({
  windowMs: 60_000, max: 240,
  standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: 'Too many requests.' },
}));

app.get('/api/health', (req, res) => {
  const db = getDbStatus();
  const setup = getSetupStatus();
  const storage = !db.configured ? 'memory' : (db.ok ? 'supabase' : 'supabase-unavailable');
  res.json({
    success: true,
    data: {
      status: 'healthy',
      service: config.appName,
      time: new Date().toISOString(),
      storage,
      database: db,
      schemaSetup: {
        attempted: setup.attempted,
        ok: setup.ok,
        message: setup.message,
        tokenPresent: setup.tokenPresent,
        detailCount: setup.details.length,
      },
    },
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/shipments', shipmentRoutes);
app.use('/api/track', trackingRoutes);
app.use('/api/rates', ratesRoutes);
app.use('/api/contact', contactRoutes);

app.use(maintenanceGuard());

const publicDir = path.join(__dirname, '..');
app.use(express.static(publicDir, {
  maxAge: '1d',
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html')) res.set('Cache-Control', 'no-cache');
  },
}));

app.get(/^\/(?!api).*/, (req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.sendFile(path.join(publicDir, 'index.html'));
});

app.use('/api', notFound);
app.use(errorHandler);

module.exports = app;
