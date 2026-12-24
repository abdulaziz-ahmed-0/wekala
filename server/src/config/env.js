const crypto = require('crypto');
const path = require('path');
require('dotenv').config();

// Values that have been published in the repo or the docs. A token signed with one
// of these is a token anyone can mint, so they are never used to sign a real session.
const PUBLIC_SECRETS = new Set([
  'replace-this-with-a-long-random-string',
  'wekala-dev-secret-change-me',
  'test-secret',
  'secret',
  'changeme',
]);

const nodeEnv = process.env.NODE_ENV || 'development';

// Vercel sets VERCEL on every run, including `vercel dev` on a laptop. VERCEL_ENV says
// which one it is: production, preview, or development for that local run.
const onVercel = Boolean(process.env.VERCEL);
const onVercelDeployment = onVercel && process.env.VERCEL_ENV !== 'development';

// A hosted deployment that forgets NODE_ENV=production would run with the development
// defaults: card orders marked paid with no money, stack traces in 500s, a temporary
// signing key that changes on every restart. These variables are set by the platform
// itself, so their presence is a reliable sign that this is a real deployment.
const HOSTING_PLATFORM =
  process.env.RENDER || process.env.FLY_APP_NAME || process.env.RAILWAY_ENVIRONMENT || onVercelDeployment;
if (HOSTING_PLATFORM && nodeEnv !== 'production') {
  throw new Error(
    `NODE_ENV is "${nodeEnv}" but this process is running on a hosting platform. ` +
      'Set NODE_ENV=production so the production guards (JWT_SECRET, card payments, error messages) apply.'
  );
}

function resolveJwtSecret() {
  const configured = (process.env.JWT_SECRET || '').trim();

  if (nodeEnv === 'production') {
    if (!configured || configured.length < 32 || PUBLIC_SECRETS.has(configured)) {
      throw new Error(
        'JWT_SECRET must be set to a random string of at least 32 characters in production. ' +
          'Generate one with: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"'
      );
    }
    return configured;
  }

  if (configured.length >= 32 && !PUBLIC_SECRETS.has(configured)) return configured;

  // Development and tests: a fresh secret each boot, so a known default can never
  // sign a token that a deployed copy of this app would accept.
  if (nodeEnv !== 'test') {
    console.warn('[api] JWT_SECRET is not set to a private value, using a temporary secret for this run');
  }
  return crypto.randomBytes(48).toString('hex');
}

// One proxy sits in front of the API on Vercel (and on Render, Railway and Fly). Trusting
// the forwarded address there is what makes the rate limits per visitor instead of one
// shared bucket; trusting it where the API is reachable directly would let a client pick
// its own address, so the default stays 0 everywhere else.
const defaultTrustProxy = onVercel ? 1 : 0;
const trustProxy = process.env.TRUST_PROXY === undefined ? defaultTrustProxy : Number(process.env.TRUST_PROXY);

if (nodeEnv === 'production' && !(trustProxy > 0)) {
  console.warn(
    '[api] TRUST_PROXY is 0: behind a proxy every visitor looks like the proxy, so the ' +
      'rate limits become one shared bucket. Set TRUST_PROXY=1 when one proxy sits in front.'
  );
}

// Reads a yes/no environment variable. Anything other than an explicit yes is a no,
// so a typo or an empty value leaves the safe state on.
function readFlag(name) {
  const raw = (process.env[name] || '').trim().toLowerCase();
  return ['1', 'true', 'yes', 'on'].includes(raw);
}

const paymentsProvider = (process.env.PAYMENTS_PROVIDER || (nodeEnv === 'production' ? '' : 'mock')).trim();

// The launch switch for online card payments. Off unless it is set, in every
// environment: cash on delivery is the only method the shop offers until a provider
// account exists. The card code stays in the tree, so turning this on brings the
// option back without touching anything else.
const cardPaymentsEnabled = readFlag('CARD_PAYMENTS_ENABLED');

if (nodeEnv === 'production' && cardPaymentsEnabled && paymentsProvider === 'mock') {
  throw new Error(
    'CARD_PAYMENTS_ENABLED is on with PAYMENTS_PROVIDER=mock in production: that marks orders paid without money moving. ' +
      'Configure a real provider, or leave CARD_PAYMENTS_ENABLED off and take cash on delivery.'
  );
}

if (nodeEnv === 'production' && cardPaymentsEnabled && !paymentsProvider) {
  console.warn(
    '[api] CARD_PAYMENTS_ENABLED is on but PAYMENTS_PROVIDER is empty: the card option stays hidden and card orders are refused.'
  );
}

// Vercel refuses a function request whose body is over 4.5 MB, and a multipart body
// carries the photo plus its part headers, so on the platform the photo itself is
// capped below that. Locally there is no such limit and the configured value stands.
const VERCEL_BODY_LIMIT_BYTES = 4.5 * 1024 * 1024;
const VERCEL_IMAGE_MAX_BYTES = 4 * 1024 * 1024;
const configuredUploadMax = Number(process.env.UPLOAD_MAX_BYTES || 5 * 1024 * 1024);
const uploadMaxBytes = onVercel ? Math.min(configuredUploadMax, VERCEL_IMAGE_MAX_BYTES) : configuredUploadMax;

// Where an uploaded product photo is kept. A serverless function has no disk that
// survives, so on Vercel the bytes go into MongoDB and come back out of
// GET /uploads/:name. Locally they are written to server/uploads and served from there.
// IMAGE_STORAGE=db|disk picks one explicitly, which is also how the deployed path is
// tested on a laptop.
const IMAGE_STORAGE_MODES = ['db', 'disk'];
function resolveImageStorage() {
  const chosen = (process.env.IMAGE_STORAGE || '').trim().toLowerCase();
  if (!chosen) return onVercel ? 'db' : 'disk';
  if (!IMAGE_STORAGE_MODES.includes(chosen)) {
    throw new Error(`IMAGE_STORAGE must be "db" or "disk", not "${chosen}".`);
  }
  return chosen;
}

// The storefront's address for CORS. A deployment that leaves this at the development
// default refuses every request from the real storefront, and the browser reports it as a
// CORS error that says nothing about the cause, so it is worth a line in the log.
const clientOrigin = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

if (nodeEnv === 'production' && clientOrigin.includes('http://localhost:5173')) {
  console.warn(
    '[api] CLIENT_ORIGIN is still the development default: set it to the deployed storefront\'s ' +
      'address, or the browser will refuse the storefront\'s requests to this API.'
  );
}

const env = {
  nodeEnv,
  isProduction: nodeEnv === 'production',
  // True on Vercel, including `vercel dev`. Code that must behave differently without a
  // long-lived process (the Mongo connection, the photo store) reads this.
  isServerless: onVercel,
  port: Number(process.env.PORT || 4000),
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/wekala',
  jwtSecret: resolveJwtSecret(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigin,
  // How many proxies sit in front of the API. 0 means "do not trust X-Forwarded-For",
  // which is what you want when the API is reachable directly: trusting the header
  // lets anyone pick their own IP and walk around the rate limits.
  trustProxy: Number.isFinite(trustProxy) ? trustProxy : 0,
  // Card payments need a real gateway. Until one is configured the mock below
  // marks orders paid without money moving, so it is refused in production.
  paymentsProvider,
  // The one setting that decides whether the card option exists at all. Read here,
  // enforced in services/payments.js, exposed by GET /api/config.
  cardPaymentsEnabled,
  // Product photos uploaded from the admin: where the bytes live, and how big one may be.
  imageStorage: resolveImageStorage(),
  uploadsDir: process.env.UPLOADS_DIR || path.resolve(__dirname, '../../uploads'),
  uploadsPath: '/uploads',
  uploadMaxBytes,
  // The hard ceiling the host puts on a request body, when there is one. The photo limit
  // above is derived from it; it is exposed so the storefront can say what will be refused.
  requestBodyLimitBytes: onVercel ? VERCEL_BODY_LIMIT_BYTES : null,
};

module.exports = env;
