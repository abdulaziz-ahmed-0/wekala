const { api, makeUser, makeProduct } = require('./helpers');

describe('Reviews', () => {
  test('a signed in customer posts one review and the rating is recalculated', async () => {
    const { token } = await makeUser({ email: 'rev@test.dev', name: 'Review Writer' });
    await makeProduct({ slug: 'tee' });

    const res = await api()
      .post('/api/products/tee/reviews')
      .set('Authorization', `Bearer ${token}`)
      .send({ rating: 5, body: 'Exactly as described, and it arrived early.' });
    expect(res.status).toBe(201);
    expect(res.body.review.authorName).toBe('Review Writer');

    const detail = await api().get('/api/products/tee');
    expect(detail.body.product.ratingAvg).toBe(5);
    expect(detail.body.product.ratingCount).toBe(1);
    expect(detail.body.reviews).toHaveLength(1);
  });

  test('averages reviews from different customers', async () => {
    const first = await makeUser({ email: 'a@test.dev' });
    const second = await makeUser({ email: 'b@test.dev' });
    await makeProduct({ slug: 'tee' });

    await api().post('/api/products/tee/reviews').set('Authorization', `Bearer ${first.token}`).send({ rating: 5, body: 'Very good tee.' });
    await api().post('/api/products/tee/reviews').set('Authorization', `Bearer ${second.token}`).send({ rating: 3, body: 'Fine, a bit thin.' });

    const detail = await api().get('/api/products/tee');
    expect(detail.body.product.ratingAvg).toBe(4);
    expect(detail.body.product.ratingCount).toBe(2);
  });

  test('refuses a second review from the same customer', async () => {
    const { token } = await makeUser({ email: 'rev@test.dev' });
    await makeProduct({ slug: 'tee' });
    await api().post('/api/products/tee/reviews').set('Authorization', `Bearer ${token}`).send({ rating: 4, body: 'Good one.' });
    const res = await api()
      .post('/api/products/tee/reviews')
      .set('Authorization', `Bearer ${token}`)
      .send({ rating: 2, body: 'Changed my mind.' });
    expect(res.status).toBe(409);
  });

  test('rejects an out of range rating', async () => {
    const { token } = await makeUser({ email: 'rev@test.dev' });
    await makeProduct({ slug: 'tee' });
    const res = await api()
      .post('/api/products/tee/reviews')
      .set('Authorization', `Bearer ${token}`)
      .send({ rating: 9, body: 'Too many stars.' });
    expect(res.status).toBe(422);
  });

  test('requires a signed in customer', async () => {
    await makeProduct({ slug: 'tee' });
    const res = await api().post('/api/products/tee/reviews').send({ rating: 5, body: 'Anonymous review.' });
    expect(res.status).toBe(401);
  });
});
