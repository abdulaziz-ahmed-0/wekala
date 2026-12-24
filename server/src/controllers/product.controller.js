const asyncHandler = require('../utils/asyncHandler');
const Review = require('../models/Review');
const ApiError = require('../utils/ApiError');
const productService = require('../services/product.service');

const list = asyncHandler(async (req, res) => {
  const result = await productService.listProducts(req.query);
  res.json(result);
});

const detail = asyncHandler(async (req, res) => {
  const product = await productService.getProductBySlug(req.params.slug);
  const [reviews, related] = await Promise.all([
    productService.getProductReviews(product._id),
    productService.getRelated(product),
  ]);
  res.json({ product, reviews, related });
});

const reviews = asyncHandler(async (req, res) => {
  const product = await productService.getProductBySlug(req.params.slug);
  const items = await productService.getProductReviews(product._id);
  res.json({ items });
});

const createReview = asyncHandler(async (req, res) => {
  const product = await productService.getProductBySlug(req.params.slug);

  const existing = await Review.findOne({ product: product._id, user: req.user._id });
  if (existing) throw ApiError.conflict('You have already reviewed this product');

  const review = await Review.create({
    product: product._id,
    user: req.user._id,
    authorName: req.user.name,
    rating: req.body.rating,
    body: req.body.body,
  });
  await Review.syncProductRating(product._id);

  res.status(201).json({ review });
});

const shops = asyncHandler(async (req, res) => {
  const items = await productService.shopSummary();
  res.json({ items });
});

module.exports = { list, detail, reviews, createReview, shops };
