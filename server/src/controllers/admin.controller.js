const asyncHandler = require('../utils/asyncHandler');
const Product = require('../models/Product');
const Order = require('../models/Order');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const slugify = require('../utils/slugify');
const { SHOP_SLUGS, ALL_TYPES, typeBelongsToShop } = require('../config/shops');
const orderService = require('../services/order.service');
const { round } = require('../utils/money');
const { verifyImageBuffer, makeFilename } = require('../middleware/upload');
const { saveImage } = require('../services/image.service');

const listProducts = asyncHandler(async (req, res) => {
  const page = Math.min(1000, Math.max(1, Number(req.query.page) || 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  // The admin list is the shop's catalogue, so it leaves out the products that have
  // been retired: pressing Delete in the list has to take the row with it, otherwise the
  // admin cannot tell a retire from a failure.
  const filter = { isActive: true };
  const shop = typeof req.query.shop === 'string' ? req.query.shop : '';
  const type = typeof req.query.type === 'string' ? req.query.type : '';
  if (shop) {
    if (!SHOP_SLUGS.includes(shop)) throw ApiError.badRequest('Unknown shop');
    filter.shop = shop;
  }
  if (type) {
    if (!ALL_TYPES.includes(type)) throw ApiError.badRequest('Unknown product type');
    filter.type = type;
  }
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ 'name.en': rx }, { 'name.ar': rx }, { brand: rx }, { slug: rx }];
  }
  const [items, total] = await Promise.all([
    Product.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    Product.countDocuments(filter),
  ]);
  res.json({ items, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) });
});

function normaliseProductPayload(body) {
  // Only these fields are ever written from a request: everything else on the model
  // (sold, ratingAvg, createdAt, _id) belongs to the server.
  const allowed = [
    'name',
    'description',
    'details',
    'shop',
    'type',
    'brand',
    'price',
    'compareAtPrice',
    'stock',
    'featured',
    'isActive',
    'images',
    'image',
  ];
  const payload = {};
  allowed.forEach((key) => {
    if (body[key] !== undefined) payload[key] = body[key];
  });
  if (payload.name && typeof payload.name.en === 'string') {
    payload.slug = slugify(payload.name.en);
  }
  ['price', 'compareAtPrice', 'stock'].forEach((key) => {
    if (payload[key] !== undefined && payload[key] !== '') payload[key] = Number(payload[key]);
  });

  // The gallery is the source of truth; `image` (the cover) is derived from it.
  const gallery = Array.isArray(payload.images)
    ? payload.images.map((entry) => String(entry || '').trim()).filter(Boolean)
    : null;
  if (gallery) payload.images = gallery;
  else if (payload.image) payload.images = [String(payload.image).trim()];
  delete payload.image;
  return payload;
}

const createProduct = asyncHandler(async (req, res) => {
  const payload = normaliseProductPayload(req.body);
  if (!payload.slug) throw ApiError.badRequest('A product needs an English name');
  const clash = await Product.findOne({ slug: payload.slug });
  if (clash) throw ApiError.conflict('A product with that slug already exists');
  const product = await Product.create(payload);
  res.status(201).json({ product });
});

const updateProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) throw ApiError.notFound('Product not found');
  const payload = normaliseProductPayload(req.body);
  // Leaving the photos out of the payload keeps the gallery already stored.
  if (!payload.images) delete payload.images;
  if (!payload.slug) delete payload.slug;
  // shop and type are validated one at a time on this route, so an edit that changes
  // only one of them could still leave a pair the shop does not sell.
  const nextShop = payload.shop !== undefined ? payload.shop : product.shop;
  const nextType = payload.type !== undefined ? payload.type : product.type;
  if (!typeBelongsToShop(nextShop, nextType)) {
    throw ApiError.badRequest('That type is not sold in this shop', [
      { field: 'type', message: `${nextType} is not part of ${nextShop}` },
    ]);
  }
  Object.assign(product, payload);
  await product.save();
  res.json({ product });
});

const deleteProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) throw ApiError.notFound('Product not found');
  product.isActive = false;
  await product.save();
  res.json({ ok: true, product });
});

/**
 * Stores one product photo and returns the path to save on the product.
 *
 * The bytes are checked, not just the browser's content type, and only then stored: on
 * disk locally, in the database where the host has no disk. Either way the answer is the
 * same /uploads/<name> path, so the product form and the storefront do not care which.
 */
const uploadImage = asyncHandler(async (req, res) => {
  if (!req.file) throw ApiError.badRequest('Choose an image to upload');
  if (!verifyImageBuffer(req.file.buffer)) {
    throw ApiError.unprocessable('That file is not an image', [{ field: 'image', message: 'The file contents are not an image' }]);
  }

  const filename = makeFilename(req.file.mimetype);
  const image = await saveImage({ buffer: req.file.buffer, filename, contentType: req.file.mimetype });

  res.status(201).json({ image, size: req.file.size, mimeType: req.file.mimetype });
});

const listOrders = asyncHandler(async (req, res) => {
  const filter = {};
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  if (status) {
    if (!Order.ORDER_STATUSES.includes(status)) throw ApiError.badRequest('Unknown status');
    filter.status = status;
  }
  const items = await Order.find(filter).populate('user', 'name email').sort({ createdAt: -1 }).limit(100);
  res.json({ items });
});

const updateOrderStatus = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) throw ApiError.notFound('Order not found');
  const updated = await orderService.setStatus(order, req.body.status, req.body.note);
  res.json({ order: updated });
});

const stats = asyncHandler(async (req, res) => {
  const [revenueAgg, orders, customers, products, lowStock, recentOrders, topProducts, byShop] = await Promise.all([
    Order.aggregate([
      { $match: { status: { $ne: 'cancelled' } } },
      { $group: { _id: null, revenue: { $sum: '$total' }, count: { $sum: 1 } } },
    ]),
    Order.countDocuments({ status: { $ne: 'cancelled' } }),
    User.countDocuments({ role: 'customer' }),
    Product.countDocuments({ isActive: true }),
    Product.find({ isActive: true, stock: { $lte: 8 } }).sort({ stock: 1 }).limit(5),
    Order.find().sort({ createdAt: -1 }).limit(6).populate('user', 'name email'),
    Product.find({ isActive: true }).sort({ sold: -1 }).limit(5),
    Product.aggregate([
      { $match: { isActive: true } },
      { $group: { _id: '$shop', count: { $sum: 1 }, sold: { $sum: '$sold' } } },
      { $sort: { _id: 1 } },
    ]),
  ]);

  res.json({
    revenue: round(revenueAgg[0] ? revenueAgg[0].revenue : 0),
    orders,
    customers,
    products,
    lowStock,
    recentOrders,
    topProducts,
    shops: byShop.map((row) => ({ slug: row._id, count: row.count, sold: row.sold })),
  });
});

module.exports = { listProducts, createProduct, updateProduct, deleteProduct, uploadImage, listOrders, updateOrderStatus, stats };
