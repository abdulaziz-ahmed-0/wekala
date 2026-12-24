const asyncHandler = require('../utils/asyncHandler');
const Product = require('../models/Product');
const ApiError = require('../utils/ApiError');

const list = asyncHandler(async (req, res) => {
  await req.user.populate('wishlist');
  res.json({ items: req.user.wishlist.filter(Boolean) });
});

const add = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.productId);
  if (!product) throw ApiError.notFound('Product not found');
  const ids = new Set(req.user.wishlist.map(String));
  if (!ids.has(String(product._id))) {
    req.user.wishlist.push(product._id);
    await req.user.save();
  }
  res.status(201).json({ items: req.user.wishlist.map(String) });
});

const remove = asyncHandler(async (req, res) => {
  req.user.wishlist = req.user.wishlist.filter((id) => String(id) !== String(req.params.productId));
  await req.user.save();
  res.json({ items: req.user.wishlist.map(String) });
});

module.exports = { list, add, remove };
