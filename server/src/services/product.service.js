const Product = require('../models/Product');
const Review = require('../models/Review');
const ApiError = require('../utils/ApiError');
const { round } = require('../utils/money');
const { SHOPS, SHOP_SLUGS, typeBelongsToShop } = require('../config/shops');

// A plain object inherits from Object.prototype, so a query of `?sort=constructor`
// would find a function here instead of a sort. A null prototype plus an own-property
// check keeps the lookup to the five keys that are actually defined.
const SORTS = Object.freeze(
  Object.assign(Object.create(null), {
    newest: { createdAt: -1 },
    'price-asc': { price: 1 },
    'price-desc': { price: -1 },
    rating: { ratingAvg: -1, ratingCount: -1 },
    popular: { sold: -1 },
  })
);

// A search is a case-insensitive regex, which cannot use an index, so a request may
// not keep the database busy for longer than this.
const QUERY_TIME_LIMIT_MS = 4000;

function pickSort(value) {
  const key = asText(value);
  return Object.prototype.hasOwnProperty.call(SORTS, key) ? SORTS[key] : SORTS.newest;
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Query values are strings or nothing: an object here is an injection attempt. */
function asText(value) {
  return typeof value === 'string' ? value : '';
}

function assertShopAndType(shop, type) {
  if (shop !== undefined && shop !== '' && !SHOP_SLUGS.includes(shop)) {
    throw ApiError.badRequest('Unknown shop', [{ field: 'shop', message: `Use one of ${SHOP_SLUGS.join(', ')}` }]);
  }
  if (type !== undefined && type !== '') {
    if (shop) {
      if (!typeBelongsToShop(shop, type)) {
        throw ApiError.badRequest('That type is not sold in this shop', [{ field: 'type', message: `${type} is not part of ${shop}` }]);
      }
    } else if (!SHOPS.some((entry) => entry.types.includes(type))) {
      throw ApiError.badRequest('Unknown product type', [{ field: 'type', message: 'Unknown type' }]);
    }
  }
}

function buildFilter(rawQuery = {}) {
  const query = {
    shop: asText(rawQuery.shop),
    type: asText(rawQuery.type),
    brand: asText(rawQuery.brand),
    q: asText(rawQuery.q).trim().slice(0, 100),
    featured: asText(rawQuery.featured),
    inStock: asText(rawQuery.inStock),
    minPrice: rawQuery.minPrice,
    maxPrice: rawQuery.maxPrice,
    rating: rawQuery.rating,
  };
  assertShopAndType(query.shop, query.type);

  const filter = { isActive: true };

  if (query.shop) filter.shop = query.shop;
  if (query.type) filter.type = query.type;
  if (query.brand) filter.brand = new RegExp(`^${escapeRegex(query.brand)}$`, 'i');
  if (query.featured === 'true') filter.featured = true;
  if (query.inStock === 'true') filter.stock = { $gt: 0 };

  const min = Number(query.minPrice);
  const max = Number(query.maxPrice);
  if (Number.isFinite(min) || Number.isFinite(max)) {
    filter.price = {};
    if (Number.isFinite(min)) filter.price.$gte = min;
    if (Number.isFinite(max)) filter.price.$lte = max;
  }

  const rating = Number(query.rating);
  if (Number.isFinite(rating) && rating > 0) filter.ratingAvg = { $gte: rating };

  const q = query.q;
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [
      { 'name.en': rx },
      { 'name.ar': rx },
      { brand: rx },
      { 'description.en': rx },
      { 'description.ar': rx },
    ];
  }

  return filter;
}

async function listProducts(rawQuery = {}) {
  const page = Math.min(1000, Math.max(1, Number(rawQuery.page) || 1));
  const limit = Math.min(48, Math.max(1, Number(rawQuery.limit) || 12));
  const sort = pickSort(rawQuery.sort);
  const filter = buildFilter(rawQuery);

  const [items, total] = await Promise.all([
    Product.find(filter).sort(sort).skip((page - 1) * limit).limit(limit).maxTimeMS(QUERY_TIME_LIMIT_MS),
    Product.countDocuments(filter).maxTimeMS(QUERY_TIME_LIMIT_MS),
  ]);

  return { items, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) };
}

async function getProductBySlug(slug) {
  const product = await Product.findOne({ slug: asText(slug), isActive: true });
  if (!product) throw ApiError.notFound('That product is not available');
  return product;
}

async function getProductReviews(productId) {
  return Review.find({ product: productId }).sort({ createdAt: -1 }).limit(50);
}

async function getRelated(product, limit = 4) {
  return Product.find({ shop: product.shop, _id: { $ne: product._id }, isActive: true })
    .sort({ sold: -1 })
    .limit(limit);
}

/** One row per shop: how many products, the price band, and the types it carries. */
async function shopSummary() {
  const [rows, typeRows] = await Promise.all([
    Product.aggregate([
      { $match: { isActive: true } },
      {
        $group: {
          _id: '$shop',
          count: { $sum: 1 },
          minPrice: { $min: '$price' },
          maxPrice: { $max: '$price' },
          sold: { $sum: '$sold' },
          types: { $addToSet: '$type' },
        },
      },
    ]),
    Product.aggregate([
      { $match: { isActive: true } },
      { $group: { _id: { shop: '$shop', type: '$type' }, count: { $sum: 1 } } },
    ]),
  ]);

  return SHOPS.map((shop) => {
    const row = rows.find((entry) => entry._id === shop.slug);
    const typeCounts = {};
    typeRows
      .filter((entry) => entry._id.shop === shop.slug)
      .forEach((entry) => {
        typeCounts[entry._id.type] = entry.count;
      });
    return {
      slug: shop.slug,
      count: row ? row.count : 0,
      minPrice: row ? round(row.minPrice) : null,
      maxPrice: row ? round(row.maxPrice) : null,
      sold: row ? row.sold : 0,
      types: shop.types.filter((type) => (row ? row.types.includes(type) : false)),
      typeCounts,
    };
  });
}

module.exports = {
  SORTS,
  pickSort,
  buildFilter,
  listProducts,
  getProductBySlug,
  getProductReviews,
  getRelated,
  shopSummary,
};
