/**
 * Drops Mongo query operators and dotted paths out of everything the client sent.
 *
 * Express parses `?shop[$ne]=x` into an object, and a JSON body can carry keys like
 * `$gt` or `__proto__`. Routes that pass those straight into a Mongoose filter end up
 * running the attacker's operator instead of a comparison, so they never get that far:
 * any key that starts with `$` or contains a dot is removed here.
 */
const INVALID = '__invalid__';

function clean(value, depth = 0) {  if (depth > 8) return undefined;
  if (Array.isArray(value)) return value.map((entry) => clean(entry, depth + 1)).filter((entry) => entry !== undefined);
  if (value && typeof value === 'object') {
    const out = {};
    Object.keys(value).forEach((key) => {
      if (key.startsWith('$') || key.includes('.')) return;
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') return;
      const cleaned = clean(value[key], depth + 1);
      if (cleaned !== undefined) out[key] = cleaned;
    });
    return out;
  }
  return value;
}

/** Query values arrive as strings, arrays of strings or nested objects; keep only the scalars. */
function cleanQuery(query) {
  const out = {};
  Object.keys(query || {}).forEach((key) => {
    if (key.startsWith('$') || key.includes('.')) return;
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') return;
    const value = query[key];
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') out[key] = String(value);
    // ?shop[$ne]=x arrives as an object. Keep a marker the route validators reject,
    // so the request is answered with a clear 400 instead of silently ignored.
    else out[key] = INVALID;
  });
  return out;
}

module.exports = function sanitize(req, res, next) {
  // A multipart body that the host already read arrives as a Buffer, not an object:
  // cleaning it would turn the photo into a map of byte numbers.
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) req.body = clean(req.body);
  if (req.query && typeof req.query === 'object') req.query = cleanQuery(req.query);
  next();
};
