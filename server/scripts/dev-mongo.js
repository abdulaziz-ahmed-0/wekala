/**
 * Runs a throwaway MongoDB in memory on port 27017, for people who do not have
 * MongoDB installed. Data lives only while this process runs: re-run `npm run seed`
 * after restarting it.
 */
const { MongoMemoryServer } = require('mongodb-memory-server');

(async () => {
  const server = await MongoMemoryServer.create({
    instance: { port: 27017, dbName: 'wekala' },
  });
  console.log('[dev-db] mongodb://127.0.0.1:27017/wekala');
  console.log('[dev-db] keep this running in its own terminal');
  const stop = async () => {
    await server.stop();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
})();
