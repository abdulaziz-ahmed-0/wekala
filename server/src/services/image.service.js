const fs = require('fs');
const path = require('path');
const Image = require('../models/Image');
const env = require('../config/env');

/**
 * Where a product photo is kept, and how it is read back.
 *
 * Two stores, one contract: a photo is saved under a random name and is reachable at
 * `/uploads/<name>`. Locally the bytes go to `server/uploads` and `express.static` serves
 * them; on Vercel there is no such disk, so they go into MongoDB and the route in
 * controllers/image.controller.js serves them. Product documents do not record which
 * store was used, so a database moved between the two keeps working as long as its photos
 * came with it.
 */

// Names are generated, never taken from the client: a timestamp, a random tail, and an
// extension chosen from the content type. Matching that shape is what keeps a request
// from reading anything else out of the store.
const STORED_NAME = /^[a-z0-9]{1,16}-[a-f0-9]{12}\.(jpg|png|webp|avif|gif)$/;

function storageMode() {
  return env.imageStorage === 'db' ? 'db' : 'disk';
}

function isStoredName(name) {
  return typeof name === 'string' && STORED_NAME.test(name);
}

/**
 * Saves one photo and answers the path to keep on the product.
 * `filename` comes from makeFilename() in middleware/upload.js.
 */
async function saveImage({ buffer, filename, contentType }) {
  if (!buffer || !buffer.length) throw new Error('saveImage needs the photo bytes');

  if (storageMode() === 'db') {
    await Image.create({ _id: filename, contentType, size: buffer.length, data: buffer });
    return `${env.uploadsPath}/${filename}`;
  }

  fs.mkdirSync(env.uploadsDir, { recursive: true });
  fs.writeFileSync(path.join(env.uploadsDir, filename), buffer);
  return `${env.uploadsPath}/${filename}`;
}

/**
 * The stored photo, or null when this name is not one of ours. A name that does not
 * match the generated shape is refused before it reaches the database.
 */
async function loadImage(name) {
  if (!isStoredName(name)) return null;
  const stored = await Image.findById(name).select('+data').lean();
  if (!stored || !stored.data) return null;
  return { contentType: stored.contentType, size: stored.size, data: toBuffer(stored.data) };
}

/**
 * A lean read hands binary fields back as the driver's Binary wrapper rather than a Node
 * Buffer, and Express will not send that. `buffer` on a Binary is the bytes themselves.
 */
function toBuffer(value) {
  if (Buffer.isBuffer(value)) return value;
  if (value && Buffer.isBuffer(value.buffer)) return value.buffer;
  return Buffer.from(value.buffer || value);
}

module.exports = { saveImage, loadImage, isStoredName, storageMode, toBuffer };
