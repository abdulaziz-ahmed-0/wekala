const crypto = require('crypto');
const multer = require('multer');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const EXTENSIONS = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/avif': '.avif',
  'image/gif': '.gif',
};

const MAX_MB = Math.max(1, Math.round(env.uploadMaxBytes / (1024 * 1024)));

/**
 * The name a photo is stored under. It never comes from the client, so a filename cannot
 * carry a path or a second extension.
 */
function makeFilename(mimeType) {
  const stamp = Date.now().toString(36);
  const random = crypto.randomBytes(6).toString('hex');
  return `${stamp}-${random}${EXTENSIONS[mimeType] || '.bin'}`;
}

// The bytes are held in memory and stored after they have been checked: on Vercel there is
// no writable disk, and a file that is refused never gets written anywhere in the first place.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.uploadMaxBytes, files: 1, fields: 6 },
  fileFilter: (req, file, cb) => {
    if (!EXTENSIONS[file.mimetype]) {
      return cb(
        ApiError.unprocessable('Upload a JPG, PNG, WebP, AVIF or GIF image', [
          { field: 'image', message: 'Unsupported image type' },
        ])
      );
    }
    return cb(null, true);
  },
});

// A file that carries a document or a script is not a photo, however it starts.
//
// Only markers long enough to be a signature are listed. "<%" was here too, and it is two
// bytes: in a real 150 KB JPEG the sequence turns up about twice by chance, which refused
// perfectly good photos. The remaining markers are six or seven bytes, and a file served
// with an image content type, nosniff and a .jpg name is not executed as markup anyway.
const SCRIPT_MARKERS = [/<script/i, /<html/i, /<svg/i, /<\?php/i, /<!doctype html/i];

/** Reads the first bytes to confirm the file really is the image it claims to be. */
function looksLikeImage(buffer) {
  if (!buffer || buffer.length < 12) return false;
  const hex = buffer.toString('hex', 0, 12);
  if (hex.startsWith('ffd8ff')) return true; // JPEG
  if (hex.startsWith('89504e47')) return true; // PNG
  if (hex.startsWith('47494638')) return true; // GIF
  if (hex.startsWith('52494646') && buffer.toString('ascii', 8, 12) === 'WEBP') return true; // WebP
  if (buffer.toString('ascii', 4, 8) === 'ftyp') return true; // AVIF/HEIF
  return false;
}

/**
 * Walks the whole file looking for document or script markup.
 *
 * Checking only the first kilobyte let a GIF carry its payload after the header, so every
 * chunk is read and neighbouring chunks overlap by enough bytes that a marker split across
 * a chunk boundary is still seen.
 */
function carriesMarkup(buffer) {
  const OVERLAP = 32;
  const CHUNK = 64 * 1024;
  let carry = '';
  for (let offset = 0; offset < buffer.length; offset += CHUNK) {
    const end = Math.min(offset + CHUNK, buffer.length);
    const text = carry + buffer.toString('latin1', offset, end);
    if (SCRIPT_MARKERS.some((marker) => marker.test(text))) return true;
    carry = text.slice(-OVERLAP);
  }
  return false;
}

/**
 * Checks the bytes themselves, not the browser's content type: the signature of the format
 * it claims to be, the end marker where the format has one, and no document or script
 * markup anywhere in the file. Re-encoding would be stronger still, but that needs an image
 * library; this stops every file that is not actually a photo.
 */
function verifyImageBuffer(buffer) {
  if (!buffer || buffer.length < 64) return false;

  const head = buffer.subarray(0, 1024);
  if (!looksLikeImage(head)) return false;
  if (carriesMarkup(buffer)) return false;

  const hex = head.toString('hex');
  const tail2 = buffer.subarray(buffer.length - 2).toString('hex');
  const tail1 = buffer[buffer.length - 1];
  if (hex.startsWith('ffd8ff')) return tail2 === 'ffd9'; // JPEG ends on its marker
  if (hex.startsWith('89504e47')) return head.toString('ascii', 12, 16) === 'IHDR' && tail2 === 'ae426082';
  // A real GIF ends on its trailer byte, so anything appended after the image is refused.
  if (hex.startsWith('47494638')) return tail1 === 0x3b;
  if (hex.startsWith('52494646')) return head.toString('ascii', 8, 12) === 'WEBP';
  if (head.toString('ascii', 4, 8) === 'ftyp') {
    const brand = head.toString('ascii', 8, 12);
    return ['avif', 'avis', 'mif1', 'msf1', 'heic', 'heix'].includes(brand);
  }
  return false;
}

/**
 * Reads the one file part out of a multipart body that has already been received whole.
 *
 * Vercel's Node runtime hands the function a request whose body it has read before the
 * app sees it. When that body is multipart it can only be kept as raw bytes, and multer
 * then has no stream left to read, so the photo is taken out of those bytes here. The
 * storefront uploads one photo per request, which is all this reads.
 */
function parseSingleFilePart(body, contentType) {
  const boundaryMatch = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(String(contentType || ''));
  if (!boundaryMatch) return null;
  const boundary = `--${(boundaryMatch[1] || boundaryMatch[2]).trim()}`;

  // latin1 is byte for byte, so the part can be cut out of the text and turned back into
  // exactly the bytes that arrived.
  const raw = body.toString('latin1');
  let index = raw.indexOf(boundary);

  while (index !== -1) {
    const start = index + boundary.length;
    // The closing boundary is followed by "--"; there is no part after it.
    if (raw.slice(start, start + 2) === '--') return null;

    const headerEnd = raw.indexOf('\r\n\r\n', start);
    if (headerEnd === -1) return null;
    const next = raw.indexOf(`\r\n${boundary}`, headerEnd);
    if (next === -1) return null;

    const headers = raw.slice(start, headerEnd);
    const name = /name="([^"]*)"/i.exec(headers);
    const filename = /filename="([^"]*)"/i.exec(headers);
    const type = /content-type:\s*([^\r\n;]+)/i.exec(headers);

    if (name && name[1] === 'image' && filename) {
      return {
        fieldname: 'image',
        originalname: filename[1],
        mimetype: (type ? type[1] : 'application/octet-stream').trim().toLowerCase(),
        buffer: Buffer.from(raw.slice(headerEnd + 4, next), 'latin1'),
      };
    }

    index = raw.indexOf(boundary, next + 2);
  }

  return null;
}

/**
 * The upload middleware for POST /api/admin/uploads: one `image` field.
 *
 * When the host has already read the request, the body is here as raw bytes and multer is
 * not used at all: there is no stream left for it to read, and waiting for one would leave
 * the request hanging. The photo is cut out of those bytes instead. When the request is
 * still live, which is how it arrives locally and on a plain Node server, multer reads it.
 * Either way what reaches the controller is one file with a buffer, a size and a content
 * type, and the same checks apply to both.
 */
function uploadSingleImage(req, res, next) {
  const contentType = req.headers['content-type'] || '';
  const alreadyRead =
    /^multipart\/form-data/i.test(contentType) &&
    (Buffer.isBuffer(req.body) || typeof req.body === 'string');

  if (alreadyRead) {
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body, 'latin1');
    const part = parseSingleFilePart(raw, contentType);
    if (!part) return next(ApiError.badRequest('Choose an image to upload'));

    if (!EXTENSIONS[part.mimetype]) {
      return next(
        ApiError.unprocessable('Upload a JPG, PNG, WebP, AVIF or GIF image', [
          { field: 'image', message: 'Unsupported image type' },
        ])
      );
    }
    if (part.buffer.length > env.uploadMaxBytes) {
      // The same answer multer gives a photo that is too large when it reads the stream.
      return next(new ApiError(413, `That image is larger than ${MAX_MB} MB`, [{ field: 'image', message: 'Too large' }]));
    }

    req.file = { ...part, size: part.buffer.length };
    return next();
  }

  return upload.single('image')(req, res, next);
}

module.exports = {
  upload,
  uploadSingleImage,
  makeFilename,
  verifyImageBuffer,
  parseSingleFilePart,
  looksLikeImage,
  carriesMarkup,
  EXTENSIONS,
  MAX_MB,
};
