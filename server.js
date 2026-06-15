const app = require('./src/app');
const config = require('./src/config');
const { seedAll } = require('./scripts/seed');

const start = async () => {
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
