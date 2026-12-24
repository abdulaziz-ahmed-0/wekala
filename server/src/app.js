const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const env = require('./config/env');
const routes = require('./routes');
const uploadsRoutes = require('./routes/uploads.routes');
const sanitize = require('./middleware/sanitize');
const { notFound, errorHandler } = require('./middleware/error');

function limiter({ windowMs, max, message, keyGenerator, skipSuccessfulRequests = false }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests,
    // Keys are built by hand below, so the library's own IPv6 check is off.
    validate: false,
    ...(keyGenerator ? { keyGenerator } : {}),
    message: { error: { message } },
  });
}

function createApp() {
  const app = express();

  // Only trust X-Forwarded-For when the API really sits behind that many proxies.
  // Trusting it unconditionally lets a client send its own IP and reset every limit.
  app.set('trust proxy', env.trustProxy);
  app.disable('x-powered-by');

  app.use(
    helmet({
      // Uploaded photos are shown by the storefront, which may sit on another port or host.
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  // helmet does not send this one by default, and the API needs none of these.
  app.use((req, res, next) => {
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    next();
  });
  app.use(compression());
  app.use(cors({ origin: env.clientOrigin, credentials: false }));

  // On a serverless host the request body may already have been read and parsed before the
  // app runs. body-parser would then read an empty stream and replace the parsed body with
  // {}, so it is told to stand down. A multipart body arrives as raw bytes and is left
  // alone: multer (or the fallback in middleware/upload.js) still needs it.
  app.use((req, res, next) => {
    if (!req._body && req.body && !Buffer.isBuffer(req.body)) {
      const type = req.headers['content-type'] || '';
      if (/^application\/json\b|^application\/x-www-form-urlencoded\b/i.test(type)) req._body = true;
    }
    next();
  });
  app.use(express.json({ limit: '200kb' }));
  if (env.nodeEnv !== 'test') app.use(morgan('dev'));

  // Product photos uploaded from the admin panel. Names are random, so they can be cached hard.
  // Where the host has a writable disk the files are served from it here; on Vercel nothing
  // is on disk and the same paths are answered from the database by the route below.
  app.use(
    env.uploadsPath,
    express.static(env.uploadsDir, {
      maxAge: '30d',
      immutable: true,
      fallthrough: true,
      index: false,
      dotfiles: 'deny',
      setHeaders: (res) => {
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    })
  );
  app.use(env.uploadsPath, uploadsRoutes);

  // A blanket limit on the API, then tighter ones on the endpoints that cost the
  // most (a bcrypt check, a stock update, a file write).
  app.use(
    '/api',
    limiter({ windowMs: 15 * 60 * 1000, max: 600, message: 'Too many requests, slow down' })
  );

  // Never let a browser or a proxy keep a copy of an API response: most of them
  // carry the signed in user's own data.
  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Signed in or not, every auth call is rate limited by address; the login limiter
  // below also counts per email so one address cannot walk a password list.
  app.use('/api/auth', limiter({ windowMs: 10 * 60 * 1000, max: 100, message: 'Too many attempts, try again in a few minutes' }));
  app.use(
    '/api/auth/login',
    limiter({
      windowMs: 15 * 60 * 1000,
      max: 10,
      skipSuccessfulRequests: true,
      // The email is taken as plain text: an object here would otherwise collapse every
      // such attempt onto one shared key.
      keyGenerator: (req) => {
        const raw = req.body && req.body.email;
        const email = typeof raw === 'string' ? raw.trim().toLowerCase() : 'invalid-email';
        return `${req.ip}|${email}`;
      },
      message: 'Too many sign in attempts for this account, try again in a few minutes',
    })
  );
  app.use(
    '/api/auth/register',
    limiter({ windowMs: 60 * 60 * 1000, max: 10, message: 'Too many accounts created from this address, try again later' })
  );

  app.use('/api/orders', limiter({ windowMs: 15 * 60 * 1000, max: 40, message: 'Too many orders from this address, try again shortly' }));
  app.use('/api/products', limiter({ windowMs: 15 * 60 * 1000, max: 200, message: 'Too many requests, slow down' }));
  app.use('/api/admin/uploads', limiter({ windowMs: 60 * 60 * 1000, max: 120, message: 'Too many uploads, try again later' }));

  // Strips Mongo operators and dotted keys out of anything the client sent, so a
  // body like {"email":{"$gt":""}} or ?price[$gt]=0 reaches the routes as plain data.
  app.use(sanitize);

  app.use('/api', routes);
  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
