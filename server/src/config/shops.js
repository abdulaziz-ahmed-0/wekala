/**
 * The two shops the site sells. A product belongs to exactly one shop, and its
 * type has to be one the shop carries: OK Store sells clothing, Trend sells
 * sneakers. Display copy and imagery live in the storefront (web/src/i18n and
 * web/src/data/shops.js) so the same name is not translated in two places.
 */
const SHOPS = [
  {
    slug: 'ok-store',
    types: ['tees', 'shirts', 'knitwear', 'outerwear', 'denim'],
  },
  {
    slug: 'trend',
    types: ['running', 'court', 'trail', 'skate', 'lifestyle'],
  },
];

const SHOP_SLUGS = SHOPS.map((shop) => shop.slug);
const TYPES_BY_SHOP = SHOPS.reduce((map, shop) => ({ ...map, [shop.slug]: shop.types }), {});
const ALL_TYPES = [...new Set(SHOPS.flatMap((shop) => shop.types))];

function shopFor(slug) {
  return SHOPS.find((shop) => shop.slug === slug) || null;
}

function typeBelongsToShop(shop, type) {
  return Boolean(TYPES_BY_SHOP[shop] && TYPES_BY_SHOP[shop].includes(type));
}

module.exports = { SHOPS, SHOP_SLUGS, TYPES_BY_SHOP, ALL_TYPES, shopFor, typeBelongsToShop };
