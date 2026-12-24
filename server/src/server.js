const createApp = require('./app');
const { connect } = require('./config/db');
const env = require('./config/env');

async function start() {
  try {
    await connect();
    console.log('[api] connected to MongoDB');
  } catch (err) {
    console.error('[api] could not reach MongoDB:', err.message);
    console.error('[api] is mongod running? see README step 2');
    process.exit(1);
  }

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`[api] listening on http://localhost:${env.port}`);
  });

  const shutdown = (signal) => {
    console.log(`[api] ${signal} received, closing`);
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start();
