const env = require('../config/env');

/**
 * Whether online card payment can be offered right now.
 *
 * Two things have to be true: the launch switch `CARD_PAYMENTS_ENABLED` is on, and a
 * provider is configured (`PAYMENTS_PROVIDER`). The second half matters because the
 * storefront must never show a card option the API would refuse: a switch left on
 * without a provider is exactly that case.
 *
 * Read on every call rather than cached at boot, so the config endpoint, the order
 * guard and the order service always answer the same way.
 */
function cardPaymentsAvailable() {
  return Boolean(env.cardPaymentsEnabled) && Boolean(env.paymentsProvider);
}

// The wording the customer reads. Both sentences say what to do instead, because
// "something went wrong" leaves someone stuck on a checkout page.
const CARD_DISABLED_MESSAGE = 'Online card payment is turned off right now, choose cash on delivery';
const NO_PROVIDER_MESSAGE = 'Card payments are not open yet, choose cash on delivery';

module.exports = { cardPaymentsAvailable, CARD_DISABLED_MESSAGE, NO_PROVIDER_MESSAGE };
