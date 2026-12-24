const env = require('../config/env');
const { cardPaymentsAvailable } = require('../services/payments');
const { EXTENSIONS } = require('../middleware/upload');

/**
 * What the storefront needs before it draws a checkout page, or an admin opens the
 * product form.
 *
 * Public and tiny: no user data, no prices, nothing that changes between visitors.
 * The storefront reads it at startup so the payment options it shows are the ones the
 * API will actually accept, and so the photo limit it enforces is the one the API
 * enforces, rather than a copy of a setting baked into the bundle.
 */
const show = (req, res) => {
  res.json({
    payments: {
      cod: true,
      card: cardPaymentsAvailable(),
    },
    uploads: {
      maxBytes: env.uploadMaxBytes,
      formats: Object.keys(EXTENSIONS),
    },
  });
};

module.exports = { show };
