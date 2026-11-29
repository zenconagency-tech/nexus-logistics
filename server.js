const app = require('./src/app');
const config = require('./src/config');
const { checkDatabase, getSetupStatus, setSetupStatus } = require('./src/config/supabase');
const { seedAll } = require('./scripts/seed');
const { applySchema } = require('./scripts/setup-db');

const ensureDatabase = async () => {
  let status = await checkDatabase();
  if (status.ok) return status;

  console.warn(`[db] ${status.message}`);
  if (status.configured) {
    console.log('[db] Attempting to create the Supabase schema...');
    if (await applySchema({ quiet: true })) status = await checkDatabase();
  } else {
    setSetupStatus({
      attempted: true,
      ok: false,
      message: 'Supabase is not configured. Set SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY.',
      tokenPresent: false,
      projectRef: null,
      details: [],
    });
  }

  if (!status.ok) {
    const setup = getSetupStatus();
    for (const detail of setup.details) console.warn(`[db] setup detail: ${detail}`);
    console.warn('[db] Data is stored in memory and will be lost on restart.');
    console.warn('[db] Run `npm run db:setup` or paste the SQL from src/config/schema.js into the Supabase SQL Editor.');
  }
  return status;
};

const start = async () => {
  await ensureDatabase();
  await seedAll();

  const server = app.listen(config.port, () => {
    console.log(`[nexus] ${config.appName} listening on http://localhost:${config.port}  (${config.env})`);
  });

  const shutdown = (signal) => {
    console.log(`\n[nexus] ${signal} received, shutting down...`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('unhandledRejection', (err) => console.error('[nexus] unhandledRejection:', err));
  process.on('uncaughtException', (err) => console.error('[nexus] uncaughtException:', err));
};

start();
