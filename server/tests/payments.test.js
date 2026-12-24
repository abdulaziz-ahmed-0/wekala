const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');

const { api, makeUser, makeProduct } = require('./helpers');
const env = require('../src/config/env');
const Order = require('../src/models/Order');
const Product = require('../src/models/Product');
const orderService = require('../src/services/order.service');

const address = {
  fullName: 'Sara Hassan',
  phone: '01000000000',
  street: '12 El Mansour Street',
  city: 'Mansoura',
  governorate: 'Dakahlia',
};

const card = {
  method: 'card',
  cardNumber: '4242 4242 4242 4242',
  cardName: 'Sara Hassan',
  expiry: '09/29',
  cvv: '123',
};

function payload(payment, quantity = 1, productId) {
  return { items: [{ productId, quantity }], shippingAddress: address, payment };
}

// The suite runs with the switch on (tests/setup.js). These tests flip the one setting
// the same way an operator would, and put it back afterwards.
let savedEnabled;
let savedProvider;

beforeEach(() => {
  savedEnabled = env.cardPaymentsEnabled;
  savedProvider = env.paymentsProvider;
});

afterEach(() => {
  env.cardPaymentsEnabled = savedEnabled;
  env.paymentsProvider = savedProvider;
});

describe('GET /api/config', () => {
  test('reports card payment when the switch is on', async () => {
    const res = await api().get('/api/config');
    expect(res.status).toBe(200);
    expect(res.body.payments).toEqual({ cod: true, card: true });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  test('reports cash only when the switch is off', async () => {
    env.cardPaymentsEnabled = false;
    const res = await api().get('/api/config');
    expect(res.status).toBe(200);
    expect(res.body.payments).toEqual({ cod: true, card: false });
  });

  test('hides card when the switch is on but no provider is configured', async () => {
    env.cardPaymentsEnabled = true;
    env.paymentsProvider = '';
    const res = await api().get('/api/config');
    expect(res.body.payments.card).toBe(false);
  });

  test('carries no user data, signed in or not', async () => {
    const { token } = await makeUser({ email: 'config@test.dev' });
    const anonymous = await api().get('/api/config');
    const signedIn = await api().get('/api/config').set('Authorization', `Bearer ${token}`);
    expect(signedIn.body).toEqual(anonymous.body);
    // The whole body is these two public blocks and nothing else.
    expect(Object.keys(signedIn.body)).toEqual(['payments', 'uploads']);
  });
});

describe('Card payment switched off', () => {
  test('refuses a card order with a message that says what to do instead', async () => {
    env.cardPaymentsEnabled = false;
    const { token } = await makeUser({ email: 'card-off@test.dev' });
    const product = await makeProduct({ slug: 'off-thing', stock: 4 });

    const res = await api()
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send(payload(card, 1, String(product._id)));

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/card payment is turned off/i);
    expect(res.body.error.message).toMatch(/cash on delivery/i);
    // Not the generic sentence the API uses for its own failures.
    expect(res.body.error.message).not.toMatch(/something went wrong/i);

    expect(await Order.countDocuments()).toBe(0);
    const after = await Product.findById(product._id);
    expect(after.stock).toBe(4);
    expect(after.sold).toBe(0);
  });

  test('the refusal comes before field validation, so an empty card form still reads clearly', async () => {
    env.cardPaymentsEnabled = false;
    const { token } = await makeUser({ email: 'card-off-empty@test.dev' });
    const product = await makeProduct({ slug: 'off-thing-2', stock: 2 });

    const res = await api()
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send(payload({ method: 'card', cardNumber: '', cardName: '', expiry: '', cvv: '' }, 1, String(product._id)));

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/card payment is turned off/i);
    expect(res.body.error.details).toBeUndefined();
  });

  test('cash on delivery still works and is left unpaid', async () => {
    env.cardPaymentsEnabled = false;
    const { token } = await makeUser({ email: 'cod@test.dev' });
    const product = await makeProduct({ slug: 'cod-thing', price: 400, stock: 3 });

    const res = await api()
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send(payload({ method: 'cod' }, 1, String(product._id)));

    expect(res.status).toBe(201);
    expect(res.body.order.payment).toMatchObject({ method: 'cod', status: 'unpaid' });
    const after = await Product.findById(product._id);
    expect(after.stock).toBe(2);
  });

  test('the order service refuses too, so a caller cannot skip the route', async () => {
    env.cardPaymentsEnabled = false;
    const { user } = await makeUser({ email: 'service@test.dev' });
    const product = await makeProduct({ slug: 'service-thing', stock: 2 });

    await expect(
      orderService.createOrder(user, payload(card, 1, String(product._id)), {})
    ).rejects.toMatchObject({ status: 400, message: expect.stringMatching(/turned off/i) });
    expect(await Order.countDocuments()).toBe(0);
  });
});

describe('Card payment switched on', () => {
  test('the card option comes back and an order is taken', async () => {
    env.cardPaymentsEnabled = true;
    const { token } = await makeUser({ email: 'card-on@test.dev' });
    const product = await makeProduct({ slug: 'on-thing', price: 900, stock: 3 });

    const config = await api().get('/api/config');
    expect(config.body.payments.card).toBe(true);

    const res = await api()
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send(payload(card, 1, String(product._id)));

    expect(res.status).toBe(201);
    expect(res.body.order.payment).toMatchObject({ method: 'card', status: 'paid', last4: '4242' });
    // The card number itself is never stored.
    expect(JSON.stringify(res.body.order)).not.toContain('4242 4242');
  });

  test('switch on without a provider is a 503, not a paid order', async () => {
    env.cardPaymentsEnabled = true;
    env.paymentsProvider = '';
    const { token } = await makeUser({ email: 'card-noprovider@test.dev' });
    const product = await makeProduct({ slug: 'noprovider-thing', stock: 3 });

    const res = await api()
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send(payload(card, 1, String(product._id)));

    expect(res.status).toBe(503);
    expect(res.body.error.message).toMatch(/card payments are not open/i);
    expect(await Order.countDocuments()).toBe(0);
  });
});

/**
 * The setting has to be off in production even when nobody sets it, so this reads the
 * real config module in a fresh process with the environment a deploy would have.
 * cwd is a directory without a .env so a developer's local file cannot change the answer.
 */
describe('The default in a fresh process', () => {
  const configPath = path.join(__dirname, '..', 'src', 'config', 'env.js');

  function runConfig(overrides) {
    const script = `const env = require(${JSON.stringify(configPath)});
      process.stdout.write(JSON.stringify({ card: env.cardPaymentsEnabled, provider: env.paymentsProvider }));`;
    return spawnSync(process.execPath, ['-e', script], {
      cwd: os.tmpdir(),
      encoding: 'utf8',
      env: { PATH: process.env.PATH, JWT_SECRET: 'k'.repeat(48), ...overrides },
    });
  }

  function readConfig(overrides) {
    const result = runConfig(overrides);
    if (result.status !== 0) throw new Error(result.stderr || 'config module did not load');
    return JSON.parse(result.stdout);
  }

  test('production with the variable unset is cash only', () => {
    expect(readConfig({ NODE_ENV: 'production' })).toEqual({ card: false, provider: '' });
  });

  test('development with the variable unset is cash only too', () => {
    expect(readConfig({ NODE_ENV: 'development' })).toEqual({ card: false, provider: 'mock' });
  });

  test('any value that is not a clear yes leaves it off', () => {
    expect(readConfig({ NODE_ENV: 'production', CARD_PAYMENTS_ENABLED: 'false' }).card).toBe(false);
    expect(readConfig({ NODE_ENV: 'production', CARD_PAYMENTS_ENABLED: 'no' }).card).toBe(false);
    expect(readConfig({ NODE_ENV: 'production', CARD_PAYMENTS_ENABLED: '0' }).card).toBe(false);
    expect(readConfig({ NODE_ENV: 'production', CARD_PAYMENTS_ENABLED: '' }).card).toBe(false);
    expect(readConfig({ NODE_ENV: 'production', CARD_PAYMENTS_ENABLED: 'true' }).card).toBe(true);
  });

  test('production refuses to boot with the switch on and the mock provider', () => {
    const result = runConfig({
      NODE_ENV: 'production',
      CARD_PAYMENTS_ENABLED: 'true',
      PAYMENTS_PROVIDER: 'mock',
    });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/marks orders paid without money moving/i);
  });
});
