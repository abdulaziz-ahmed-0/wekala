const ApiError = require('../utils/ApiError');
const env = require('../config/env');
const { CARD_DISABLED_MESSAGE, NO_PROVIDER_MESSAGE } = require('../services/payments');

/**
 * Refuses a card order while online card payment is switched off.
 *
 * It runs before the validator on purpose. A browser holding a cached checkout page
 * can still post a card with empty fields; validating those first would answer with a
 * list of field errors and hide the real reason. This answers with the one sentence
 * the customer needs: card is off, pay cash.
 *
 * The order service checks the same two things again, so a new caller cannot skip them.
 */
function requireCardPayments(req, res, next) {
  const payment = req.body && req.body.payment;
  const method = payment && typeof payment === 'object' ? payment.method : undefined;
  if (method !== 'card') return next();

  // Switched off for launch: the shop takes cash only.
  if (!env.cardPaymentsEnabled) return next(ApiError.badRequest(CARD_DISABLED_MESSAGE));
  // Switched on but no gateway configured: still not something to accept money for.
  if (!env.paymentsProvider) return next(ApiError.unavailable(NO_PROVIDER_MESSAGE));

  return next();
}

module.exports = { requireCardPayments };
