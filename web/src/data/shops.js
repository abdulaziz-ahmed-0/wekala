/**
 * Storefront-side description of the two shops: imagery, accent and the types
 * each one carries. Names and copy come from i18n, slugs from the API.
 */
export const SHOPS = [
  {
    slug: 'ok-store',
    accent: 'rust',
    image: '/img/shops/ok-store.jpg',
    banner: '/img/brand/banner-ok-store.jpg',
    types: ['tees', 'shirts', 'knitwear', 'outerwear', 'denim'],
  },
  {
    slug: 'trend',
    accent: 'teal',
    image: '/img/shops/trend.jpg',
    banner: '/img/brand/banner-trend.jpg',
    types: ['running', 'court', 'trail', 'skate', 'lifestyle'],
  },
];

export const SHOP_SLUGS = SHOPS.map((shop) => shop.slug);

export function shopMeta(slug) {
  return SHOPS.find((shop) => shop.slug === slug) || null;
}

export function typesForShop(slug) {
  const shop = shopMeta(slug);
  return shop ? shop.types : [];
}
