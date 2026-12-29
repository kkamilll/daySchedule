const { PORT, HOST, MONGO_URI, DB_PATH } = require('./src/config');
const { createStore } = require('./src/store');
const { createServer } = require('./src/app');
const { closeStreams } = require('./src/live');
const { purgeRateLimits } = require('./src/security');

async function main() {
  const store = await createStore({ mongoUri: MONGO_URI, dbPath: DB_PATH }).catch((err) => {
    console.error('Database connection error:', err.message);
    process.exit(1);
  });
  const server = createServer(store);

  setInterval(() => {
    const now = Date.now();
    purgeRateLimits(now);
    store.purgeExpiredSessions(now).catch(() => {});
  }, 15 * 60 * 1000).unref();

  server.on('error', (err) => {
    console.error(err.code === 'EADDRINUSE' ? `Port ${PORT} is already in use.` : err);
    process.exit(1);
  });

  const shutdown = () => {
    closeStreams(() => true);
    server.close(async () => {
      await store.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 1500).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);

  server.listen(PORT, HOST, () => {
    console.log(`daySchedule: http://localhost:${PORT} [DB: ${store.kind}]`);
  });
}

main();
