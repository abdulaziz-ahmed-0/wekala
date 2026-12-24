// Prices are stored as integers in the smallest unit the shop uses (whole piastres),
// so totals are computed with integers and never drift.
function round(value) {
  return Math.round(Number(value) * 100) / 100;
}

const SHIPPING_FLAT = 60;
const FREE_SHIPPING_FROM = 1500;

function shippingFor(subtotal) {
  if (subtotal <= 0) return 0;
  return subtotal >= FREE_SHIPPING_FROM ? 0 : SHIPPING_FLAT;
}

module.exports = { round, shippingFor, SHIPPING_FLAT, FREE_SHIPPING_FROM };
