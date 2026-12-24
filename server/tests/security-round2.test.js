/**
 * Second round of security tests: the gaps this review found on top of the first audit.
 * Each one fails on the code as it was before this round.
 */
const { api, makeUser, makeAdmin, makeProduct } = require('./helpers');
const Order = require('../src/models/Order');
const Product = require('../src/models/Product');
const Counter = require('../src/models/Counter');
const env = require('../src/config/env');

const address = {
  fullName: 'Sara Hassan',
  phone: '01000000000',
  street: '12 El Mansour Street',
  city: 'Mansoura',
  governorate: 'Dakahlia',
};

function orderPayload(items, payment = { method: 'cod' }) {
  return { items, shippingAddress: address, payment };
}

describe('Input that used to crash a handler', () => {
  test('an inherited property name is not a sort option', async () => {
    await makeProduct({ slug: 'sort-probe' });
    for (const sort of ['constructor', 'toString', '__proto__', 'valueOf']) {
      const res = await api().get(`/api/products?sort=${sort}`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.items)).toBe(true);
    }
  });

  test('a cart with more lines than a person can shop for is refused', async () => {
    const { token } = await makeUser({ email: 'bulk@test.dev' });
    const product = await makeProduct({ slug: 'bulk-thing', stock: 100 });
    const items = Array.from({ length: 60 }, () => ({ productId: String(product._id), quantity: 1 }));
    const res = await api().post('/api/orders').set('Authorization', `Bearer ${token}`).send(orderPayload(items));
    expect(res.status).toBe(422);
  });
});

describe('Double submit', () => {
  test('the same idempotency key twice creates one order and moves the stock once', async () => {
    const { token } = await makeUser({ email: 'once@test.dev' });
    const product = await makeProduct({ slug: 'once-thing', stock: 5 });
    const key = 'checkout-abc-123';
    const send = () =>
      api()
        .post('/api/orders')
        .set('Authorization', `Bearer ${token}`)
        .set('Idempotency-Key', key)
        .send(orderPayload([{ productId: String(product._id), quantity: 2 }]));

    const first = await send();
    const second = await send();
    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.order._id).toBe(first.body.order._id);
    expect(second.body.replayed).toBe(true);

    const after = await Product.findById(product._id);
    expect(after.stock).toBe(3);
    const orders = await Order.find({ user: first.body.order.user });
    expect(orders).toHaveLength(1);
  });

  test('three requests with the same key at the same moment still make one order', async () => {
    const { token } = await makeUser({ email: 'race-key@test.dev' });
    const product = await makeProduct({ slug: 'race-key-thing', stock: 5 });
    await Order.init();
    const send = () =>
      api()
        .post('/api/orders')
        .set('Authorization', `Bearer ${token}`)
        .set('Idempotency-Key', 'same-key-both')
        .send(orderPayload([{ productId: String(product._id), quantity: 1 }]));
    const results = await Promise.all([send(), send(), send()]);
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(new Set(results.map((r) => r.body.order._id)).size).toBe(1);
    const after = await Product.findById(product._id);
    expect(after.stock).toBe(4);
  });

  test('different keys are different orders', async () => {
    const { token } = await makeUser({ email: 'twice@test.dev' });
    const product = await makeProduct({ slug: 'twice-thing', stock: 5 });
    const send = (key) =>
      api()
        .post('/api/orders')
        .set('Authorization', `Bearer ${token}`)
        .set('Idempotency-Key', key)
        .send(orderPayload([{ productId: String(product._id), quantity: 1 }]));
    expect((await send('key-one')).status).toBe(201);
    expect((await send('key-two')).status).toBe(201);
    const after = await Product.findById(product._id);
    expect(after.stock).toBe(3);
  });
});

describe('Order numbers', () => {
  test('the first burst of orders on an empty counter all get a number', async () => {
    const { token } = await makeUser({ email: 'counter@test.dev' });
    const product = await makeProduct({ slug: 'counter-thing', stock: 20 });
    await Counter.deleteMany({});
    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        api()
          .post('/api/orders')
          .set('Authorization', `Bearer ${token}`)
          .send(orderPayload([{ productId: String(product._id), quantity: 1 }]))
      )
    );
    const ok = results.filter((r) => r.status === 201);
    expect(ok).toHaveLength(8);
    const numbers = ok.map((r) => r.body.order.orderNumber);
    expect(new Set(numbers).size).toBe(8);
  });

  test('a lost counter does not stop the shop taking orders', async () => {
    const { user, token } = await makeUser({ email: 'lost-counter@test.dev' });
    const product = await makeProduct({ slug: 'lost-counter-thing', stock: 5 });
    // An order already sitting on the number the counter is about to hand out again.
    const year = new Date().getFullYear();
    await Order.create({
      orderNumber: `WK-${year}-00001`,
      user: user._id,
      items: [{ product: product._id, name: { en: 'x', ar: 'x' }, slug: product.slug, price: 10, quantity: 1, lineTotal: 10 }],
      subtotal: 10,
      shipping: 60,
      total: 70,
      shippingAddress: address,
      payment: { method: 'cod', status: 'unpaid' },
    });
    await Counter.deleteMany({});

    const res = await api()
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send(orderPayload([{ productId: String(product._id), quantity: 1 }]));
    expect(res.status).toBe(201);
    expect(res.body.order.orderNumber).not.toBe(`WK-${year}-00001`);
  });
});

describe('Sessions', () => {
  test('signing out retires the token on the server', async () => {
    const { token } = await makeUser({ email: 'bye@test.dev' });
    const before = await api().get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(before.status).toBe(200);

    const out = await api().post('/api/auth/logout').set('Authorization', `Bearer ${token}`);
    expect(out.status).toBe(200);

    const after = await api().get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(after.status).toBe(401);
  });
});

describe('Uploads, second pass', () => {
  const gif = (payload, padTo = 0) =>
    Buffer.concat([
      Buffer.from('GIF89a'),
      Buffer.alloc(padTo, 0x20),
      Buffer.from(payload),
      Buffer.alloc(200, 0x20),
      Buffer.from([0x3b]),
    ]);

  test('a GIF carrying markup past the first kilobyte is refused', async () => {
    const { token } = await makeAdmin();
    const res = await api()
      .post('/api/admin/uploads')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', gif('<script>alert(document.cookie)</script>', 1500), { filename: 'late.gif', contentType: 'image/gif' });
    expect(res.status).toBe(422);
  });

  test('a GIF with data appended after its trailer is refused', async () => {
    const { token } = await makeAdmin();
    const body = Buffer.concat([
      Buffer.from('GIF89a'),
      Buffer.alloc(200, 0x20),
      Buffer.from([0x3b]),
      Buffer.from('<html><script>x</script></html>'),
    ]);
    const res = await api()
      .post('/api/admin/uploads')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', body, { filename: 'trailer.gif', contentType: 'image/gif' });
    expect(res.status).toBe(422);
  });

  test('a plain GIF still uploads', async () => {
    const { token } = await makeAdmin();
    const res = await api()
      .post('/api/admin/uploads')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', gif(''), { filename: 'plain.gif', contentType: 'image/gif' });
    expect(res.status).toBe(201);
  });
});

describe('Product edits', () => {
  test('a type that its shop does not sell is refused on update', async () => {
    const { token } = await makeAdmin();
    const product = await makeProduct({ slug: 'pair-thing', shop: 'ok-store', type: 'tees' });
    const res = await api()
      .put(`/api/admin/products/${product._id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ shop: 'trend' });
    expect(res.status).toBe(400);
    const after = await Product.findById(product._id);
    expect(after.shop).toBe('ok-store');
  });
});

describe('Error messages', () => {
  test('a deliberate 503 keeps the sentence the customer needs', async () => {
    const { token } = await makeUser({ email: 'card@test.dev' });
    const product = await makeProduct({ slug: 'card-thing', stock: 3 });
    const saved = env.paymentsProvider;
    env.paymentsProvider = '';
    try {
      const res = await api()
        .post('/api/orders')
        .set('Authorization', `Bearer ${token}`)
        .send(
          orderPayload([{ productId: String(product._id), quantity: 1 }], {
            method: 'card',
            cardNumber: '4242 4242 4242 4242',
            cardName: 'Sara Hassan',
            expiry: '12/29',
            cvv: '123',
          })
        );
      expect(res.status).toBe(503);
      expect(res.body.error.message).toMatch(/card payments are not open/i);
    } finally {
      env.paymentsProvider = saved;
    }
  });
});

describe('Headers, second pass', () => {
  test('the API sends a permissions policy', async () => {
    const res = await api().get('/api/health');
    expect(res.headers['permissions-policy']).toContain('camera=()');
  });
});
