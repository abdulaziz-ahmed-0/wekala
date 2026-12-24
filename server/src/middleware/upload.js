const fs = require('fs');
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

fs.mkdirSync(env.uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, env.uploadsDir),
  // The stored name never comes from the client, so a filename cannot carry a path
  // or a second extension.
  filename: (req, file, cb) => {
    const stamp = Date.now().toString(36);
    const random = crypto.randomBytes(6).toString('hex');
    cb(null, `${stamp}-${random}${EXTENSIONS[file.mimetype] || '.bin'}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: env.uploadMaxBytes, files: 1, fields: 6 },
  fileFilter: (req, file, cb) => {
    if (!EXTENSIONS[file.mimetype]) {
      return cb(ApiError.unprocessable('Upload a JPG, PNG, WebP, AVIF or GIF image', [{ field: 'image', message: 'Unsupported image type' }]));
    }
    return cb(null, true);
  },
});

// A file that carries a document or a script is not a photo, however it starts.
const SCRIPT_MARKERS = [/<script/i, /<html/i, /<svg/i, /<\?php/i, /<%/];

/** Reads the first bytes of a file to confirm it really is the image it claims to be. */
function looksLikeImage(buffer) {
  if (!buffer || buffer.length < 12) return false;
  const hex = buffer.toString('hex');
  if (hex.startsWith('ffd8ff')) return true; // JPEG
  if (hex.startsWith('89504e47')) return true; // PNG
  if (hex.startsWith('47494638')) return true; // GIF
  if (hex.startsWith('52494646') && buffer.toString('ascii', 8, 12) === 'WEBP') return true; // WebP
  if (buffer.toString('ascii', 4, 8) === 'ftyp') return true; // AVIF/HEIF
  return false;
}

function readHead(filePath, bytes = 16) {
  const handle = fs.openSync(filePath, 'r');
  const buffer = Buffer.alloc(bytes);
  try {
    fs.readSync(handle, buffer, 0, bytes, 0);
  } finally {
    fs.closeSync(handle);
  }
  return buffer;
}

function readTail(filePath, bytes = 2) {
  const { size } = fs.statSync(filePath);
  const length = Math.min(bytes, size);
  const handle = fs.openSync(filePath, 'r');
  const buffer = Buffer.alloc(length);
  try {
    fs.readSync(handle, buffer, 0, length, size - length);
  } finally {
    fs.closeSync(handle);
  }
  return buffer;
}

/**
 * Walks the whole file looking for document or script markup.
 *
 * Checking only the first kilobyte let a GIF carry its payload after the header, so
 * every chunk is read and neighbouring chunks overlap by enough bytes that a marker
 * split across a chunk boundary is still seen.
 */
function carriesMarkup(filePath) {
  const OVERLAP = 32;
  const CHUNK = 64 * 1024;
  const { size } = fs.statSync(filePath);
  const handle = fs.openSync(filePath, 'r');
  let carry = '';
  try {
    for (let offset = 0; offset < size; offset += CHUNK) {
      const length = Math.min(CHUNK, size - offset);
      const buffer = Buffer.alloc(length);
      fs.readSync(handle, buffer, 0, length, offset);
      const text = carry + buffer.toString('latin1');
      if (SCRIPT_MARKERS.some((marker) => marker.test(text))) return true;
      carry = text.slice(-OVERLAP);
    }
  } finally {
    fs.closeSync(handle);
  }
  return false;
}

/**
 * Checks the file itself, not the browser's content type: the signature of the format
 * it claims to be, the end marker where the format has one, and no document or script
 * markup in the first kilobyte. Re-encoding would be stronger still, but that needs an
 * image library; this stops every file that is not actually a photo.
 */
function verifyImageFile(filePath) {
  const head = readHead(filePath, 1024);
  if (!looksLikeImage(head)) return false;

  const { size } = fs.statSync(filePath);
  if (size < 64) return false;

  if (carriesMarkup(filePath)) return false;

  const tail = readTail(filePath, 2);
  const hex = head.toString('hex');
  if (hex.startsWith('ffd8ff')) return tail.toString('hex') === 'ffd9';
  if (hex.startsWith('89504e47')) return head.toString('ascii', 12, 16) === 'IHDR' && tail.toString('hex') === 'ae426082';
  // A real GIF ends on its trailer byte, so anything appended after the image is refused.
  if (hex.startsWith('47494638')) return readTail(filePath, 1)[0] === 0x3b;
  if (hex.startsWith('52494646')) return head.toString('ascii', 8, 12) === 'WEBP';
  if (head.toString('ascii', 4, 8) === 'ftyp') {
    const brand = head.toString('ascii', 8, 12);
    return ['avif', 'avis', 'mif1', 'msf1', 'heic', 'heix'].includes(brand);
  }
  return false;
}

function removeFile(filePath) {
  try {
    fs.unlinkSync(filePath);
  } catch (err) {
    // already gone, nothing to clean up
  }
}

module.exports = { upload, looksLikeImage, verifyImageFile, carriesMarkup, readHead, readTail, removeFile, EXTENSIONS, imageDir: env.uploadsDir, publicPath: env.uploadsPath };
