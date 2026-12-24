const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { loadImage } = require('../services/image.service');

// Names are random and a photo never changes once it is stored, so it can be cached hard.
// s-maxage lets a CDN in front of the API keep its own copy, which is what stops every
// storefront visit from reaching the database for a JPEG.
const MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

/**
 * Serves a product photo that is kept in the database.
 *
 * Locally photos are files in server/uploads and express.static answers first; this route
 * is what answers on a host with no disk. The path is the same either way, so a product's
 * `image` and `images` keep pointing at /uploads/<name> and the storefront needs no change.
 */
const show = asyncHandler(async (req, res) => {
  const stored = await loadImage(String(req.params.name || ''));
  if (!stored) throw ApiError.notFound('That photo is not here');

  res.setHeader('Content-Type', stored.contentType);
  res.setHeader('Content-Length', stored.data.length);
  res.setHeader('Cache-Control', `public, max-age=${MAX_AGE_SECONDS}, s-maxage=${MAX_AGE_SECONDS}, immutable`);
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(stored.data);
});

module.exports = { show };
