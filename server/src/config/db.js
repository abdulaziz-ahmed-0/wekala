const mongoose = require('mongoose');
const env = require('./env');

/**
 * One MongoDB connection, reused for as long as the process lives.
 *
 * A serverless function is frozen between requests and woken for the next one, and the
 * module registry may be rebuilt while the instance stays warm. So the connection and the
 * promise that is creating it are kept on `globalThis`, which survives both, instead of in
 * a module variable that a fresh require would empty. Without this, every request would
 * open its own connection and a busy minute would exhaust the database's connection limit.
 *
 * Locally there is one long-lived process, so this is simply the connection made at boot.
 */
const CACHE_KEY = '__wekalaMongo';
const cache = globalThis[CACHE_KEY] || (globalThis[CACHE_KEY] = { uri: null, connection: null, promise: null });

async function connect(uri = env.mongoUri) {
  // A live connection to the same database is the whole point of the cache.
  if (cache.uri === uri && mongoose.connection.readyState === 1) return mongoose.connection;
  // A connection that is still being opened is awaited rather than started again.
  if (cache.uri === uri && cache.promise) return cache.promise;

  mongoose.set('strictQuery', true);
  cache.uri = uri;
  cache.connection = null;
  cache.promise = mongoose
    .connect(uri, {
      serverSelectionTimeoutMS: 10000,
      // A function instance handles one request at a time, so it needs a small pool.
      // Atlas counts every connection, and the free tier is easy to exhaust otherwise.
      maxPoolSize: env.isServerless ? 5 : 100,
      minPoolSize: 0,
    })
    .then(() => {
      const connection = mongoose.connection;
      // If the socket drops while the instance is frozen, the cache must not keep
      // handing out a dead connection.
      connection.once('disconnected', () => {
        if (cache.connection === connection) {
          cache.connection = null;
          cache.promise = null;
          cache.uri = null;
        }
      });
      return connection;
    })
    .catch((err) => {
      // A failed attempt must not be cached: the next request tries again.
      cache.promise = null;
      cache.connection = null;
      cache.uri = null;
      throw err;
    });

  cache.connection = await cache.promise;
  return cache.connection;
}

/**
 * The entry point every request uses. Returns the connection when it is already up, and
 * otherwise opens one, so a request after a cold start or a dropped socket still works.
 */
async function ensureConnected(uri = env.mongoUri) {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  return connect(uri);
}

async function disconnect() {
  cache.uri = null;
  cache.connection = null;
  cache.promise = null;
  await mongoose.disconnect();
}

module.exports = { connect, ensureConnected, disconnect };
