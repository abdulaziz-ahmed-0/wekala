/**
 * Regression tests for the holes the security audit found.
 * Each one fails on the code as it was before the fix.
 */
const jwt = require('jsonwebtoken');
const { api, makeUser, makeAdmin, makeProduct } = require('./helpers');
const Product = require('../src/models/Product');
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

describe('Tokens', () => {
  test('a token signed with the secret published in .env.example is refused', async () => {
    const admin = await makeAdmin();
    const forged = jwt.sign({ sub: String(admin.user._id), role: 'admin' }, 'replace-this-with-a-long-random-string');
    const res = await api().get('/api/admin/stats').set('Authorization', `Bearer ${forged}`);
    expect(res.status).toBe(401);
  });

  test('a token signed with the old hard-coded fallback secret is refused', async () => {
    const admin = await makeAdmin();
    const forged = jwt.sign({ sub: String(admin.user._id), role: 'admin' }, 'wekala-dev-secret-change-me');
    const res = await api().get('/api/admin/stats').set('Authorization', `Bearer ${forged}`);
    expect(res.status).toBe(401);
  });

  test('a token minted before a password change stops working', async () => {
    const { user, token, password } = await makeUser({ email: 'rotate@test.dev' });
    const changed = await api()
      .patch('/api/auth/password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: password, newPassword: 'NewPassword1' });
    expect(changed.status).toBe(200);

    const old = await api().get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(old.status).toBe(401);

    const fresh = await api().get('/api/auth/me').set('Authorization', `Bearer ${changed.body.token}`);
    expect(fresh.status).toBe(200);
    expect(fresh.body.user.id).toBe(String(user._id));
  });

  test('a password longer than bcrypt reads is refused instead of being cut', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({ name: 'Long Pass', email: 'long@test.dev', password: `${'A'.repeat(72)}tail` });
    expect(res.status).toBe(422);
  });
});

describe('Injection', () => {
  test('an operator in a query parameter does not reach the database', async () => {
    await makeProduct({ slug: 'tee', brand: 'North' });
    const res = await api().get('/api/products?q[$ne]=zzz');
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(0);
  });

  test('an operator in the shop filter is refused', async () => {
    const res = await api().get('/api/products?shop[$ne]=zzz');
    expect(res.status).toBe(400);
  });

  test('an object password is a validation error, not a server error', async () => {
    const res = await api().post('/api/auth/login').send({ email: 'nobody@test.dev', password: { $gt: '' } });
    expect(res.status).toBe(422);
    expect(res.body.error.stack).toBeUndefined();
  });

  test('the admin product filter rejects an operator instead of running it', async () => {
    const { token } = await makeAdmin();
    const res = await api().get('/api/admin/products?shop[$ne]=zzz').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(400);
  });

  test('a register body cannot set the role, directly or through __proto__', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({ name: 'Proto User', email: 'proto@test.dev', password: 'Password123', role: 'admin', __proto__: { role: 'admin' } });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('customer');

    const me = await api().get('/api/auth/me').set('Authorization', `Bearer ${res.body.token}`);
    expect(me.body.user.role).toBe('customer');
  });

  test('a profile update cannot change the role', async () => {
    const { token } = await makeUser({ email: 'plain@test.dev' });
    const res = await api().patch('/api/auth/me').set('Authorization', `Bearer ${token}`).send({ name: 'Plain User', role: 'admin' });
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('customer');
  });

  test('the admin product payload cannot set server owned fields', async () => {
    const { token } = await makeAdmin();
    const res = await api()
      .post('/api/admin/products')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: { en: 'Server Fields', ar: 'حقول' },
        description: { en: 'A product for the mass assignment test.', ar: 'منتج للاختبار.' },
        shop: 'ok-store',
        type: 'tees',
        brand: 'Test',
        price: 100,
        stock: 1,
        images: ['/img/products/crew-tee-white.jpg'],
        sold: 9999,
        ratingAvg: 5,
        ratingCount: 500,
      });
    expect(res.status).toBe(201);
    expect(res.body.product.sold).toBe(0);
    expect(res.body.product.ratingCount).toBe(0);
  });
});

describe('Authorisation', () => {
  test('another customer order answers as missing', async () => {
    const me = await makeUser({ email: 'me@test.dev' });
    const other = await makeUser({ email: 'other@test.dev' });
    const product = await makeProduct({ slug: 'thing', stock: 5 });
    const created = await api()
      .post('/api/orders')
      .set('Authorization', `Bearer ${other.token}`)
      .send(orderPayload([{ productId: String(product._id), quantity: 1 }]));

    const read = await api().get(`/api/orders/${created.body.order._id}`).set('Authorization', `Bearer ${me.token}`);
    expect(read.status).toBe(404);

    const cancel = await api().post(`/api/orders/${created.body.order._id}/cancel`).set('Authorization', `Bearer ${me.token}`);
    expect(cancel.status).toBe(404);
    const after = await Product.findById(product._id);
    expect(after.stock).toBe(4);
  });

  test('a customer cannot reach any admin route', async () => {
    const { token } = await makeUser({ email: 'me@test.dev' });
    for (const path of ['/api/admin/stats', '/api/admin/products', '/api/admin/orders']) {
      const res = await api().get(path).set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(403);
    }
  });
});

describe('Orders and stock', () => {
  test('simultaneous cancels put the stock back once', async () => {
    const { token } = await makeUser({ email: 'me@test.dev' });
    const product = await makeProduct({ slug: 'thing', stock: 6 });
    const created = await api()
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send(orderPayload([{ productId: String(product._id), quantity: 2 }]));

    const results = await Promise.all(
      Array.from({ length: 6 }, () => api().post(`/api/orders/${created.body.order._id}/cancel`).set('Authorization', `Bearer ${token}`))
    );
    const ok = results.filter((res) => res.status === 200);
    expect(ok).toHaveLength(1);

    const after = await Product.findById(product._id);
    expect(after.stock).toBe(6);
  });

  test('an order status cannot move backwards', async () => {
    const buyer = await makeUser({ email: 'me@test.dev' });
    const admin = await makeAdmin();
    const product = await makeProduct({ slug: 'thing', stock: 5 });
    const created = await api()
      .post('/api/orders')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send(orderPayload([{ productId: String(product._id), quantity: 1 }]));

    await api().patch(`/api/admin/orders/${created.body.order._id}/status`).set('Authorization', `Bearer ${admin.token}`).send({ status: 'delivered' });
    const back = await api()
      .patch(`/api/admin/orders/${created.body.order._id}/status`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'pending' });
    expect(back.status).toBe(400);
  });

  test('the last unit goes to exactly one of twenty five shoppers', async () => {
    const { token } = await makeUser({ email: 'me@test.dev' });
    const product = await makeProduct({ slug: 'last-one', stock: 1 });
    const results = await Promise.all(
      Array.from({ length: 25 }, () =>
        api()
          .post('/api/orders')
          .set('Authorization', `Bearer ${token}`)
          .send(orderPayload([{ productId: String(product._id), quantity: 1 }]))
      )
    );
    expect(results.filter((res) => res.status === 201)).toHaveLength(1);
    expect(results.filter((res) => res.status === 409 || res.status === 400)).toHaveLength(24);
    const after = await Product.findById(product._id);
    expect(after.stock).toBe(0);
  });
});

describe('Responses', () => {
  test('private responses are never cached', async () => {
    const { token } = await makeUser({ email: 'me@test.dev' });
    const res = await api().get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  test('a failed request does not echo a stack trace', async () => {
    const res = await api().get('/api/orders/not-an-id').set('Authorization', `Bearer ${(await makeUser({ email: 'x@test.dev' })).token}`);
    expect(res.status).toBe(400);
    expect(res.body.error.stack).toBeUndefined();
  });

  test('the api does not advertise itself', async () => {
    const res = await api().get('/api/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});

describe('Uploads', () => {
  const TINY_JPEG = Buffer.from(
    '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwcJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPDs0NDT/wAALCAABAAEBAREA/8QAFAABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCwAA//2Q==',
    'base64'
  );

  test('a GIF that carries markup is refused', async () => {
    const { token } = await makeAdmin();
    const polyglot = Buffer.concat([Buffer.from('GIF89a'), Buffer.from('<html><script>alert(1)</script></html>'), Buffer.alloc(64, 0x20)]);
    const res = await api()
      .post('/api/admin/uploads')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', polyglot, { filename: 'x.gif', contentType: 'image/gif' });
    expect(res.status).toBe(422);
  });

  test('a PHP file renamed to .jpg is refused', async () => {
    const { token } = await makeAdmin();
    const res = await api()
      .post('/api/admin/uploads')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', Buffer.from('<?php echo shell_exec($_GET["c"]); ?> padding padding padding'), {
        filename: 'x.jpg',
        contentType: 'image/jpeg',
      });
    expect(res.status).toBe(422);
  });

  test('a real photo still uploads', async () => {
    const { token } = await makeAdmin();
    const res = await api()
      .post('/api/admin/uploads')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', TINY_JPEG, { filename: 'tee.jpg', contentType: 'image/jpeg' });
    expect(res.status).toBe(201);
  });
});

describe('Config', () => {
  test('a published secret is never used to sign tokens in development', () => {
    expect(env.jwtSecret).not.toBe('replace-this-with-a-long-random-string');
    expect(env.jwtSecret).not.toBe('wekala-dev-secret-change-me');
    expect(env.jwtSecret.length).toBeGreaterThanOrEqual(32);
  });
});
