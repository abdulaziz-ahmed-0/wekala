const fs = require('fs');
const path = require('path');
const { api, makeAdmin, makeUser } = require('./helpers');
const env = require('../src/config/env');

// A real 1x1 JPEG, so the magic-byte check passes.
const TINY_JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwcJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPDs0NDT/wAALCAABAAEBAREA/8QAFAABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCwAA//2Q==',
  'base64'
);

const created = [];

afterAll(() => {
  created.forEach((file) => {
    try {
      fs.unlinkSync(file);
    } catch (err) {
      // already gone
    }
  });
});

function remember(imagePath) {
  const file = path.join(env.uploadsDir, path.basename(imagePath));
  created.push(file);
  return file;
}

describe('Product image upload', () => {
  test('an admin uploads a photo and the server serves it back', async () => {
    const { token } = await makeAdmin();
    const res = await api()
      .post('/api/admin/uploads')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', TINY_JPEG, { filename: 'tee.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(201);
    expect(res.body.image).toMatch(/^\/uploads\/[a-z0-9]+-[a-f0-9]+\.jpg$/);
    expect(res.body).toMatchObject({ size: TINY_JPEG.length, mimeType: 'image/jpeg' });

    const file = remember(res.body.image);
    expect(fs.existsSync(file)).toBe(true);

    const served = await api().get(res.body.image);
    expect(served.status).toBe(200);
    expect(served.headers['content-type']).toMatch(/image\/jpeg/);
    expect(served.headers['cross-origin-resource-policy']).toBe('cross-origin');
  });

  test('the uploaded path is saved on a new product and shows in the shop', async () => {
    const { token } = await makeAdmin();
    const upload = await api()
      .post('/api/admin/uploads')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', TINY_JPEG, { filename: 'tee.jpg', contentType: 'image/jpeg' });
    remember(upload.body.image);

    const created = await api()
      .post('/api/admin/products')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: { en: 'Uploaded Tee', ar: 'تي شيرت مرفوع' },
        description: { en: 'Created with an uploaded photo.', ar: 'اتعمل بصورة مرفوعة.' },
        shop: 'ok-store',
        type: 'tees',
        brand: 'Nile Cotton',
        price: 700,
        stock: 3,
        image: upload.body.image,
      });

    expect(created.status).toBe(201);
    expect(created.body.product.image).toBe(upload.body.image);

    const listing = await api().get('/api/products?shop=ok-store');
    const found = listing.body.items.find((item) => item.slug === 'uploaded-tee');
    expect(found.image).toBe(upload.body.image);
  });

  test('editing a product without a new photo keeps the old one', async () => {
    const { token } = await makeAdmin();
    const upload = await api()
      .post('/api/admin/uploads')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', TINY_JPEG, { filename: 'tee.jpg', contentType: 'image/jpeg' });
    remember(upload.body.image);

    const product = await api()
      .post('/api/admin/products')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: { en: 'Kept Image Tee', ar: 'تي شيرت بصورته' },
        description: { en: 'Editing must not drop the photo.', ar: 'التعديل مش لازم يمسح الصورة.' },
        shop: 'ok-store',
        type: 'tees',
        brand: 'Nile Cotton',
        price: 700,
        stock: 3,
        image: upload.body.image,
      });

    const edited = await api()
      .put(`/api/admin/products/${product.body.product.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ price: 650, stock: 8 });

    expect(edited.status).toBe(200);
    expect(edited.body.product.image).toBe(upload.body.image);
    expect(edited.body.product).toMatchObject({ price: 650, stock: 8 });
  });

  test('rejects a file that is not an image', async () => {
    const { token } = await makeAdmin();
    const res = await api()
      .post('/api/admin/uploads')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', Buffer.from('this is not a photo'), { filename: 'notes.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(422);
    expect(res.body.error.message).toMatch(/not an image/i);
  });

  test('rejects a file whose type is not an image', async () => {
    const { token } = await makeAdmin();
    const res = await api()
      .post('/api/admin/uploads')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', Buffer.from('%PDF-1.4'), { filename: 'receipt.pdf', contentType: 'application/pdf' });

    expect(res.status).toBe(422);
    expect(res.body.error.details[0].field).toBe('image');
  });

  test('rejects an image over the size limit', async () => {
    const { token } = await makeAdmin();
    const big = Buffer.concat([TINY_JPEG, Buffer.alloc(env.uploadMaxBytes + 1024)]);
    const res = await api()
      .post('/api/admin/uploads')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', big, { filename: 'huge.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(413);
    expect(res.body.error.message).toMatch(/larger than/i);
  });

  test('keeps customers out of the upload endpoint', async () => {
    const { token } = await makeUser({ email: 'uploader@test.dev' });
    const res = await api()
      .post('/api/admin/uploads')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', TINY_JPEG, { filename: 'tee.jpg', contentType: 'image/jpeg' });
    expect(res.status).toBe(403);

    const anonymous = await api()
      .post('/api/admin/uploads')
      .attach('image', TINY_JPEG, { filename: 'tee.jpg', contentType: 'image/jpeg' });
    expect(anonymous.status).toBe(401);
  });

  test('asks for a file when the form is sent empty', async () => {
    const { token } = await makeAdmin();
    const res = await api().post('/api/admin/uploads').set('Authorization', `Bearer ${token}`).field('note', 'nothing here');
    expect(res.status).toBe(400);
  });
});

describe('Product gallery', () => {
  test('a product keeps an ordered gallery and the cover follows the first photo', async () => {
    const { token } = await makeAdmin();
    const first = await api()
      .post('/api/admin/uploads')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', TINY_JPEG, { filename: 'one.jpg', contentType: 'image/jpeg' });
    const second = await api()
      .post('/api/admin/uploads')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', TINY_JPEG, { filename: 'two.jpg', contentType: 'image/jpeg' });
    remember(first.body.image);
    remember(second.body.image);

    const created = await api()
      .post('/api/admin/products')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: { en: 'Gallery Tee', ar: 'تي شيرت بجالييري' },
        description: { en: 'Three photos of the same tee.', ar: 'تلات صور لنفس التي شيرت.' },
        shop: 'ok-store',
        type: 'tees',
        brand: 'Nile Cotton',
        price: 700,
        stock: 3,
        images: [first.body.image, second.body.image],
      });

    expect(created.status).toBe(201);
    expect(created.body.product.images).toEqual([first.body.image, second.body.image]);
    expect(created.body.product.image).toBe(first.body.image);

    const reordered = await api()
      .put(`/api/admin/products/${created.body.product.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ images: [second.body.image, first.body.image] });
    expect(reordered.status).toBe(200);
    expect(reordered.body.product.images).toEqual([second.body.image, first.body.image]);
    expect(reordered.body.product.image).toBe(second.body.image);

    const trimmed = await api()
      .put(`/api/admin/products/${created.body.product.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ images: [first.body.image] });
    expect(trimmed.status).toBe(200);
    expect(trimmed.body.product.images).toEqual([first.body.image]);
    expect(trimmed.body.product.image).toBe(first.body.image);

    const untouched = await api()
      .put(`/api/admin/products/${created.body.product.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ price: 640 });
    expect(untouched.body.product.images).toEqual([first.body.image]);
  });

  test('refuses a product with no photos', async () => {
    const { token } = await makeAdmin();
    const res = await api()
      .post('/api/admin/products')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: { en: 'No Photo', ar: 'من غير صورة' },
        description: { en: 'This product has no photo at all.', ar: 'المنتج ده من غير صورة.' },
        shop: 'trend',
        type: 'running',
        brand: 'Solstice',
        price: 100,
        stock: 1,
        images: [],
      });
    expect(res.status).toBe(422);
  });
});
