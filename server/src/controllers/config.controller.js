const { cardPaymentsAvailable } = require('../services/payments');

/**
 * What the storefront needs before it draws a checkout page.
 *
 * Public and tiny: no user data, no prices, nothing that changes between visitors.
 * The storefront reads it at startup so the payment options it shows are the ones the
 * API will actually accept, rather than a copy of a setting baked into the bundle.
 */
const show = (req, res) => {
  res.json({
    payments: {
      cod: true,
      card: cardPaymentsAvailable(),
    },
  });
};

module.exports = { show };
