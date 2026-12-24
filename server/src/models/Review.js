const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  authorName: { type: String, required: true, trim: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  body: { type: String, required: true, trim: true, maxlength: 1200 },
  createdAt: { type: Date, default: Date.now },
});

reviewSchema.index({ product: 1, user: 1 }, { unique: true });

// Keeps the denormalised rating on the product in sync with its reviews.
reviewSchema.statics.syncProductRating = async function syncProductRating(productId) {
  const _id = new mongoose.Types.ObjectId(String(productId));
  const [agg] = await this.aggregate([
    { $match: { product: _id } },
    { $group: { _id: '$product', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  await mongoose.model('Product').findByIdAndUpdate(productId, {
    ratingAvg: agg ? Math.round(agg.avg * 10) / 10 : 0,
    ratingCount: agg ? agg.count : 0,
  });
};

module.exports = mongoose.model('Review', reviewSchema);
