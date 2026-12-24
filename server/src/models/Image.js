const mongoose = require('mongoose');

/**
 * One product photo, kept in the database.
 *
 * A serverless host gives the API no disk that survives a request, so the bytes of an
 * uploaded photo live here and are served back by GET /uploads/:name. The document id is
 * the stored file name, which is random and never taken from the client, so a product
 * document keeps the same `/uploads/<name>` path it has always had: nothing that reads a
 * product has to know where the photo is really stored.
 *
 * The bytes are `select: false`: nothing needs them except the route that serves them,
 * and a product listing must never drag a few megabytes of JPEG along with it.
 */
const imageSchema = new mongoose.Schema({
  // The file name, for example "m9x2k1-4f3ab9c1d2e3.jpg".
  _id: { type: String },
  contentType: { type: String, required: true },
  size: { type: Number, required: true },
  data: { type: Buffer, required: true, select: false },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('Image', imageSchema);
