/**
 * The API as a Vercel function.
 *
 * `vercel.json` sends every path of this project here, so one function answers the whole
 * API and the Express app does the routing exactly as it does on a laptop. There is no
 * `app.listen`: the platform calls this export with one request at a time.
 *
 * Two things have to happen before Express sees the request:
 *   - the database connection has to be up, reusing the one a warm instance already has;
 *   - the URL has to be the one the client asked for, because a host may hand the function
 *     its own path instead.
 */
const createApp = require('../src/app');
const { ensureConnected } = require('../src/config/db');

const app = createApp();

/**
 * A rewrite can arrive as the function's own path. `destination: "/api"` keeps the original
 * path in `req.url`, but a deployment that lands on "/api/index/..." is normalised here so
 * the app still sees "/api/products".
 */
function normaliseRequestUrl(req) {
  const url = req.url || '/';
  const queryAt = url.indexOf('?');
  const path = queryAt === -1 ? url : url.slice(0, queryAt);
  const query = queryAt === -1 ? '' : url.slice(queryAt);

  const stripped = path.replace(/^\/api\/index(?:\.js)?(?=\/|$)/, '');
  if (stripped === path) return;

  req.url = (stripped || '/') + query;
}

module.exports = async (req, res) => {
  normaliseRequestUrl(req);

  try {
    await ensureConnected();
  } catch (err) {
    // A cold start that cannot reach the database is not a crash: answer like any other
    // outage, in the shape the storefront already knows how to read.
    console.error('[api] could not reach MongoDB:', err.message);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify({ error: { message: 'The shop cannot reach its database right now, try again in a moment' } }));
    return;
  }

  app(req, res);
};

module.exports.normaliseRequestUrl = normaliseRequestUrl;
