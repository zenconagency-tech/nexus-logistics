const app = require('./src/app');
const config = require('./src/config');
const { checkDatabase } = require('./src/config/supabase');
const { seedAll } = require('./scripts/seed');
const { applySchema } = require('./scripts/setup-db');

const ensureDatabase = async () => {
  let status = await checkDatabase();
  if (status.ok) return status;

  console.warn(`[db] ${status.message}`);
  if (status.configured && process.env.SUPABASE_ACCESS_TOKEN) {
    console.log('[db] SUPABASE_ACCESS_TOKEN detected, attempting to create the schema...');
    if (await applySchema()) status = await checkDatabase();
  }

  if (!status.ok) {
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
