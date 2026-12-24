const { api, makeUser, makeAdmin, makeProduct } = require('./helpers');

describe('Products', () => {
  test('lists active products with pagination meta', async () => {
    await makeProduct({ slug: 'a', name: { en: 'A', ar: 'أ' } });
    await makeProduct({ slug: 'b', name: { en: 'B', ar: 'ب' } });
    const res = await api().get('/api/products?limit=1&page=1');
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body).toMatchObject({ total: 2, page: 1, limit: 1, pages: 2 });
  });

  test('hides inactive products from the storefront', async () => {
    await makeProduct({ slug: 'hidden', isActive: false });
    await makeProduct({ slug: 'visible' });
    const res = await api().get('/api/products');
    expect(res.body.items.map((p) => p.slug)).toEqual(['visible']);
  });

  test('filters by shop, price and rating', async () => {
    await makeProduct({ slug: 'cheap-tee', shop: 'ok-store', type: 'tees', price: 100 });
    await makeProduct({ slug: 'pricey-tee', shop: 'ok-store', type: 'shirts', price: 900, ratingAvg: 4.5, ratingCount: 3 });
    await makeProduct({ slug: 'runner', shop: 'trend', type: 'running', price: 300 });

    const clothing = await api().get('/api/products?shop=ok-store');
    expect(clothing.body.items).toHaveLength(2);

    const sneakers = await api().get('/api/products?shop=trend');
    expect(sneakers.body.items.map((p) => p.slug)).toEqual(['runner']);

    const cheap = await api().get('/api/products?maxPrice=200');
    expect(cheap.body.items.map((p) => p.slug)).toEqual(['cheap-tee']);

    const rated = await api().get('/api/products?rating=4');
    expect(rated.body.items.map((p) => p.slug)).toEqual(['pricey-tee']);
  });

  test('scopes a listing to one type inside a shop', async () => {
    await makeProduct({ slug: 'tee', shop: 'ok-store', type: 'tees' });
    await makeProduct({ slug: 'shirt', shop: 'ok-store', type: 'shirts' });
    await makeProduct({ slug: 'runner', shop: 'trend', type: 'running' });

    const tees = await api().get('/api/products?shop=ok-store&type=tees');
    expect(tees.body.items.map((p) => p.slug)).toEqual(['tee']);

    const allRunners = await api().get('/api/products?type=running');
    expect(allRunners.body.items.map((p) => p.slug)).toEqual(['runner']);
  });

  test('refuses a type that the shop does not sell', async () => {
    const res = await api().get('/api/products?shop=trend&type=tees');
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/not sold in this shop/i);
  });

  test('refuses an unknown shop', async () => {
    const res = await api().get('/api/products?shop=electronics');
    expect(res.status).toBe(400);
  });

  test('sorts by price in both directions', async () => {
    await makeProduct({ slug: 'mid', price: 500 });
    await makeProduct({ slug: 'low', price: 100 });
    await makeProduct({ slug: 'high', price: 1500 });

    const asc = await api().get('/api/products?sort=price-asc');
    expect(asc.body.items.map((p) => p.slug)).toEqual(['low', 'mid', 'high']);

    const desc = await api().get('/api/products?sort=price-desc');
    expect(desc.body.items.map((p) => p.slug)).toEqual(['high', 'mid', 'low']);
  });

  test('searches both languages', async () => {
    await makeProduct({ slug: 'runner', shop: 'trend', type: 'running', name: { en: 'Kenya Nyeri', ar: 'كينيا نيري' }, brand: 'Solstice' });
    await makeProduct({ slug: 'other', name: { en: 'Plain Tee', ar: 'تي شيرت' } });

    const en = await api().get('/api/products?q=kenya');
    expect(en.body.items.map((p) => p.slug)).toEqual(['runner']);

    const ar = await api().get(`/api/products?q=${encodeURIComponent('كينيا')}`);
    expect(ar.body.items.map((p) => p.slug)).toEqual(['runner']);
  });

  test('scopes a search to one shop', async () => {
    await makeProduct({ slug: 'tee', shop: 'ok-store', type: 'tees', name: { en: 'Court Tee', ar: 'تي شيرت كورت' } });
    await makeProduct({ slug: 'shoe', shop: 'trend', type: 'court', name: { en: 'Court Shoe', ar: 'كوتشي كورت' } });

    const all = await api().get('/api/products?q=court');
    expect(all.body.items.map((p) => p.slug).sort()).toEqual(['shoe', 'tee']);

    const onlyShoes = await api().get('/api/products?q=court&shop=trend');
    expect(onlyShoes.body.items.map((p) => p.slug)).toEqual(['shoe']);
  });

  test('returns a product with related items from the same shop and its reviews', async () => {
    const product = await makeProduct({ slug: 'detail-tee' });
    await makeProduct({ slug: 'sibling-tee' });
    await makeProduct({ slug: 'other-shop', shop: 'trend', type: 'running' });
    const res = await api().get('/api/products/detail-tee');
    expect(res.status).toBe(200);
    expect(res.body.product.slug).toBe('detail-tee');
    expect(res.body.reviews).toEqual([]);
    expect(res.body.related.map((p) => p.slug)).toEqual(['sibling-tee']);
    expect(res.body.product.id).toBe(String(product._id));
  });

  test('404s on an unknown slug', async () => {
    const res = await api().get('/api/products/nothing-here');
    expect(res.status).toBe(404);
  });

  test('summarises the two shops with counts and price bands', async () => {
    await makeProduct({ slug: 'c1', shop: 'ok-store', type: 'tees', price: 300 });
    await makeProduct({ slug: 'c2', shop: 'ok-store', type: 'shirts', price: 400 });
    await makeProduct({ slug: 's1', shop: 'trend', type: 'running', price: 900 });
    const res = await api().get('/api/shops');
    expect(res.status).toBe(200);
    expect(res.body.items.map((shop) => shop.slug)).toEqual(['ok-store', 'trend']);
    const clothing = res.body.items.find((shop) => shop.slug === 'ok-store');
    expect(clothing).toMatchObject({ count: 2, minPrice: 300, maxPrice: 400 });
    expect(clothing.types).toEqual(['tees', 'shirts']);
    const sneakers = res.body.items.find((shop) => shop.slug === 'trend');
    expect(sneakers).toMatchObject({ count: 1, minPrice: 900, maxPrice: 900 });
  });

  test('reports an empty shop when it has no products yet', async () => {
    await makeProduct({ slug: 'only', shop: 'ok-store', type: 'tees' });
    const res = await api().get('/api/shops');
    const sneakers = res.body.items.find((shop) => shop.slug === 'trend');
    expect(sneakers).toMatchObject({ count: 0, minPrice: null, maxPrice: null, types: [] });
  });

  test('lets an admin create, update and retire a product', async () => {
    const { token } = await makeAdmin();
    const payload = {
      name: { en: 'New Runner', ar: 'رانر جديد' },
      description: { en: 'A runner for the test suite.', ar: 'كوتشي للاختبارات.' },
      details: { en: ['Mesh'], ar: ['ميش'] },
      shop: 'trend',
      type: 'running',
      brand: 'Meridian',
      price: 1200,
      stock: 5,
      image: '/img/products/velocity-runner.jpg',
    };

    const created = await api().post('/api/admin/products').set('Authorization', `Bearer ${token}`).send(payload);
    expect(created.status).toBe(201);
    expect(created.body.product.slug).toBe('new-runner');
    expect(created.body.product.shop).toBe('trend');

    const updated = await api()
      .put(`/api/admin/products/${created.body.product.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ price: 999, stock: 2 });
    expect(updated.status).toBe(200);
    expect(updated.body.product).toMatchObject({ price: 999, stock: 2, image: '/img/products/velocity-runner.jpg' });

    const retired = await api().delete(`/api/admin/products/${created.body.product.id}`).set('Authorization', `Bearer ${token}`);
    expect(retired.status).toBe(200);

    const gone = await api().get('/api/products/new-runner');
    expect(gone.status).toBe(404);
  });

  test('refuses a product whose type does not belong to its shop', async () => {
    const { token } = await makeAdmin();
    const res = await api()
      .post('/api/admin/products')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: { en: 'Wrong Pair', ar: 'غلط' },
        description: { en: 'A tee in the sneaker shop.', ar: 'تي شيرت في محل الكوتشيات.' },
        shop: 'trend',
        type: 'tees',
        brand: 'Nobody',
        price: 100,
        stock: 1,
        image: '/img/products/crew-tee-white.jpg',
      });
    expect(res.status).toBe(422);
  });

  test('takes a retired product out of the admin list', async () => {
    const { token } = await makeAdmin();
    const created = await api()
      .post('/api/admin/products')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: { en: 'Retired Runner', ar: 'رانر مسحوب' },
        description: { en: 'A runner for the test suite.', ar: 'كوتشي للاختبارات.' },
        details: { en: ['Mesh'], ar: ['ميش'] },
        shop: 'trend',
        type: 'running',
        brand: 'Meridian',
        price: 1200,
        stock: 5,
        image: '/img/products/velocity-runner.jpg',
      });
    expect(created.status).toBe(201);

    const listed = await api().get('/api/admin/products').set('Authorization', `Bearer ${token}`);
    expect(listed.body.items.map((product) => product.slug)).toContain('retired-runner');

    await api().delete(`/api/admin/products/${created.body.product.id}`).set('Authorization', `Bearer ${token}`);

    const after = await api().get('/api/admin/products').set('Authorization', `Bearer ${token}`);
    expect(after.body.items.map((product) => product.slug)).not.toContain('retired-runner');
  });

  test('validates an admin product payload', async () => {
    const { token } = await makeAdmin();
    const res = await api().post('/api/admin/products').set('Authorization', `Bearer ${token}`).send({ name: { en: 'x' } });
    expect(res.status).toBe(422);
  });

  test('keeps customers out of the admin area', async () => {
    const { token } = await makeUser({ email: 'plain@test.dev' });
    const res = await api().get('/api/admin/products').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });
});
