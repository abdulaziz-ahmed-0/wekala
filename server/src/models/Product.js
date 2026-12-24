const mongoose = require('mongoose');
const { SHOP_SLUGS, ALL_TYPES } = require('../config/shops');

const localized = (extra = {}) => ({
  en: { type: String, required: true, trim: true, ...extra },
  ar: { type: String, required: true, trim: true, ...extra },
});

const productSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, index: true },
    name: localized({ maxlength: 120 }),
    description: localized({ maxlength: 1200 }),
    details: {
      en: { type: [String], default: [] },
      ar: { type: [String], default: [] },
    },
    shop: { type: String, required: true, enum: SHOP_SLUGS, index: true },
    type: { type: String, required: true, enum: ALL_TYPES, index: true },
    brand: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    compareAtPrice: { type: Number, min: 0 },
    currency: { type: String, default: 'EGP' },
    stock: { type: Number, required: true, min: 0, default: 0 },
    // Gallery, in the order the shop wants them shown. `image` is always the cover
    // (images[0]) and is kept for the cart, orders and list views.
    images: { type: [String], default: [] },
    image: { type: String },
    ratingAvg: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0 },
    sold: { type: Number, default: 0 },
    featured: { type: Boolean, default: false, index: true },
    isActive: { type: Boolean, default: true, index: true },
    createdAt: { type: Date, default: Date.now },
  },
  { toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

// Keep the cover in step with the gallery: a product always has at least one photo,
// and `image` always points at the first one.
productSchema.pre('validate', function normaliseGallery(next) {
  const list = (Array.isArray(this.images) ? this.images : []).map((entry) => String(entry || '').trim()).filter(Boolean);
  if (!list.length && this.image) list.push(String(this.image).trim());
  this.images = list;
  this.image = list[0] || undefined;
  if (!this.images.length) {
    this.invalidate('images', 'A product needs at least one photo');
  }
  next();
});

productSchema.virtual('inStock').get(function inStock() {
  return this.stock > 0;
});

productSchema.index({ shop: 1, type: 1, price: 1 });
productSchema.index({ shop: 1, createdAt: -1 });

module.exports = mongoose.model('Product', productSchema);
module.exports.SHOP_SLUGS = SHOP_SLUGS;
module.exports.ALL_TYPES = ALL_TYPES;
