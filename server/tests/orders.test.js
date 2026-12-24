const { api, makeUser, makeAdmin, makeProduct } = require('./helpers');
const Product = require('../src/models/Product');

const address = {
  fullName: 'Sara Hassan',
  phone: '01000000000',
  street: '12 El Mansour Street',
  city: 'Mansoura',
  governorate: 'Dakahlia',
  notes: 'Call on arrival',
};

function orderPayload(items, payment = { method: 'cod' }) {
  return { items, shippingAddress: address, payment };
}

describe('Cart and orders', () => {
  test('creates an order, prices it from the database and takes stock', async () => {
    const { token } = await makeUser({ email: 'buyer@test.dev' });
    const tee = await makeProduct({ slug: 'tee', price: 690, stock: 5 });

    const res = await api()
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send(orderPayload([{ productId: String(tee._id), quantity: 2, price: 1 }]));

    expect(res.status).toBe(201);
    const order = res.body.order;
    expect(order.orderNumber).toMatch(/^WK-\d{4}-\d{5}$/);
    expect(order.items[0].price).toBe(690);
    expect(order.subtotal).toBe(1380);
    expect(order.shipping).toBe(60);
    expect(order.total).toBe(1440);
    expect(order.status).toBe('pending');

    const after = await Product.findById(tee._id);
    expect(after.stock).toBe(3);
    expect(after.sold).toBe(2);
  });

  test('ships free above the threshold', async () => {
    const { token } = await makeUser({ email: 'buyer@test.dev' });
    const product = await makeProduct({ slug: 'coat', price: 2000, stock: 2 });
    const res = await api()
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send(orderPayload([{ productId: String(product._id), quantity: 1 }]));
    expect(res.body.order.shipping).toBe(0);
    expect(res.body.order.total).toBe(2000);
  });

  test('rejects an empty cart', async () => {
    const { token } = await makeUser({ email: 'buyer@test.dev' });
    const res = await api().post('/api/orders').set('Authorization', `Bearer ${token}`).send(orderPayload([]));
    expect(res.status).toBe(422);
  });

  test('refuses to sell more than the stock', async () => {
    const { token } = await makeUser({ email: 'buyer@test.dev' });
    const product = await makeProduct({ slug: 'rare', stock: 1 });
    const res = await api()
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send(orderPayload([{ productId: String(product._id), quantity: 3 }]));
    expect(res.status).toBe(400);
    const after = await Product.findById(product._id);
    expect(after.stock).toBe(1);
  });

  test('refuses an unknown product', async () => {
    const { token } = await makeUser({ email: 'buyer@test.dev' });
    const res = await api()
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send(orderPayload([{ productId: '507f1f77bcf86cd799439011', quantity: 1 }]));
    expect(res.status).toBe(400);
  });

  test('marks a card payment paid and keeps only the last four digits', async () => {
    const { token } = await makeUser({ email: 'buyer@test.dev' });
    const product = await makeProduct({ slug: 'buds', price: 2300, stock: 4 });
    const res = await api()
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send(
        orderPayload([{ productId: String(product._id), quantity: 1 }], {
          method: 'card',
          cardNumber: '4242 4242 4242 4242',
          cardName: 'Sara Hassan',
          expiry: '09/29',
          cvv: '123',
        })
      );
    expect(res.status).toBe(201);
    expect(res.body.order.payment).toMatchObject({ method: 'card', status: 'paid', last4: '4242' });
  });

  test('rejects an invalid card', async () => {
    const { token } = await makeUser({ email: 'buyer@test.dev' });
    const product = await makeProduct({ slug: 'buds', price: 2300, stock: 4 });
    const res = await api()
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send(
        orderPayload([{ productId: String(product._id), quantity: 1 }], {
          method: 'card',
          cardNumber: '12',
          cardName: 'S',
          expiry: '13/20',
          cvv: '1',
        })
      );
    expect(res.status).toBe(422);
  });

  test('lists only my orders, and lets me open one', async () => {
    const me = await makeUser({ email: 'me@test.dev' });
    const other = await makeUser({ email: 'other@test.dev' });
    const product = await makeProduct({ slug: 'thing', stock: 10 });

    const created = await api()
      .post('/api/orders')
      .set('Authorization', `Bearer ${me.token}`)
      .send(orderPayload([{ productId: String(product._id), quantity: 1 }]));

    const mine = await api().get('/api/orders').set('Authorization', `Bearer ${me.token}`);
    expect(mine.body.items).toHaveLength(1);

    const theirs = await api().get('/api/orders').set('Authorization', `Bearer ${other.token}`);
    expect(theirs.body.items).toHaveLength(0);

    const detail = await api().get(`/api/orders/${created.body.order._id}`).set('Authorization', `Bearer ${me.token}`);
    expect(detail.status).toBe(200);

    const denied = await api().get(`/api/orders/${created.body.order._id}`).set('Authorization', `Bearer ${other.token}`);
    expect(denied.status).toBe(404);
  });

  test('lets a customer cancel before shipping and puts the stock back', async () => {
    const { token } = await makeUser({ email: 'me@test.dev' });
    const product = await makeProduct({ slug: 'thing', stock: 6 });
    const created = await api()
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send(orderPayload([{ productId: String(product._id), quantity: 2 }]));

    const cancelled = await api().post(`/api/orders/${created.body.order._id}/cancel`).set('Authorization', `Bearer ${token}`);
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.order.status).toBe('cancelled');

    const after = await Product.findById(product._id);
    expect(after.stock).toBe(6);

    const again = await api().post(`/api/orders/${created.body.order._id}/cancel`).set('Authorization', `Bearer ${token}`);
    expect(again.status).toBe(400);
  });

  test('lets an admin move an order through its statuses', async () => {
    const buyer = await makeUser({ email: 'me@test.dev' });
    const admin = await makeAdmin();
    const product = await makeProduct({ slug: 'thing', stock: 6 });
    const created = await api()
      .post('/api/orders')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send(orderPayload([{ productId: String(product._id), quantity: 1 }]));

    const shipped = await api()
      .patch(`/api/admin/orders/${created.body.order._id}/status`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'shipped' });
    expect(shipped.status).toBe(200);
    expect(shipped.body.order.status).toBe('shipped');
    expect(shipped.body.order.timeline.map((t) => t.status)).toEqual(['pending', 'shipped']);

    const denied = await api()
      .patch(`/api/admin/orders/${created.body.order._id}/status`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ status: 'delivered' });
    expect(denied.status).toBe(403);

    const bad = await api()
      .patch(`/api/admin/orders/${created.body.order._id}/status`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'teleported' });
    expect(bad.status).toBe(422);
  });

  test('reports admin stats', async () => {
    const buyer = await makeUser({ email: 'me@test.dev' });
    const admin = await makeAdmin();
    const product = await makeProduct({ slug: 'thing', stock: 6, price: 1000 });
    await api()
      .post('/api/orders')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send(orderPayload([{ productId: String(product._id), quantity: 1 }]));

    const res = await api().get('/api/admin/stats').set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ orders: 1, products: 1 });
    expect(res.body.revenue).toBe(1060); // 1000 plus 60 shipping
    expect(res.body.recentOrders).toHaveLength(1);
  });

  test('requires a signed in user to order', async () => {
    const product = await makeProduct({ slug: 'thing' });
    const res = await api()
      .post('/api/orders')
      .send(orderPayload([{ productId: String(product._id), quantity: 1 }]));
    expect(res.status).toBe(401);
  });
});
