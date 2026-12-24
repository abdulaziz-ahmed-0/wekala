const { api, makeAdmin } = require('./helpers');
const env = require('../src/config/env');
const Image = require('../src/models/Image');
const { toBuffer } = require('../src/services/image.service');

/**
 * The store a deployment uses: a serverless host has no disk, so the bytes of an uploaded
 * photo go into MongoDB and come back out of GET /uploads/:name. Everything else about an
 * upload - the path a product keeps, the checks, the answers - is the same as on disk.
 */

// A real 1x1 JPEG, so the magic-byte check passes.
const TINY_JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwcJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPDs0NDT/wAALCAABAAEBAREA/8QAFAABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCwAA//2Q==',
  'base64'
);

let savedStorage;

beforeEach(() => {
  savedStorage = env.imageStorage;
  env.imageStorage = 'db';
});

afterEach(() => {
  env.imageStorage = savedStorage;
});

async function uploadAsAdmin() {
  const { token } = await makeAdmin();
  return api()
    .post('/api/admin/uploads')
    .set('Authorization', `Bearer ${token}`)
    .attach('image', TINY_JPEG, { filename: 'tee.jpg', contentType: 'image/jpeg' });
}

describe('Product photos kept in the database', () => {
  test('an upload is stored as bytes and served back at the same path', async () => {
    const res = await uploadAsAdmin();
    expect(res.status).toBe(201);
    expect(res.body.image).toMatch(/^\/uploads\/[a-z0-9]+-[a-f0-9]{12}\.jpg$/);
    expect(res.body.size).toBe(TINY_JPEG.length);

    const name = res.body.image.replace('/uploads/', '');
    const stored = await Image.findById(name).select('+data').lean();
    expect(stored).toBeTruthy();
    expect(stored.contentType).toBe('image/jpeg');
    expect(Buffer.compare(toBuffer(stored.data), TINY_JPEG)).toBe(0);

    const served = await api().get(res.body.image);
    expect(served.status).toBe(200);
    expect(served.headers['content-type']).toMatch(/image\/jpeg/);
    expect(served.headers['cache-control']).toMatch(/immutable/);
    expect(served.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(served.headers['x-content-type-options']).toBe('nosniff');
    expect(served.body.length).toBe(TINY_JPEG.length);
    expect(Buffer.compare(served.body, TINY_JPEG)).toBe(0);
  });

  test('a product created with a stored photo shows it in the shop', async () => {
    const { token } = await makeAdmin();
    const upload = await api()
      .post('/api/admin/uploads')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', TINY_JPEG, { filename: 'tee.jpg', contentType: 'image/jpeg' });

    const created = await api()
      .post('/api/admin/products')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: { en: 'Stored Photo Tee', ar: 'تي شيرت بصورة متخزنة' },
        description: { en: 'The photo lives in the database.', ar: 'الصورة متخزنة في الداتابيز.' },
        shop: 'ok-store',
        type: 'tees',
        brand: 'Nile Cotton',
        price: 700,
        stock: 3,
        images: [upload.body.image],
      });

    expect(created.status).toBe(201);
    expect(created.body.product.image).toBe(upload.body.image);

    const listing = await api().get('/api/products?shop=ok-store');
    const found = listing.body.items.find((item) => item.slug === 'stored-photo-tee');
    expect(found.image).toBe(upload.body.image);

    const photo = await api().get(found.image);
    expect(photo.status).toBe(200);
    expect(photo.headers['content-type']).toMatch(/image\/jpeg/);
  });

  test('a name that is not stored answers 404', async () => {
    const res = await api().get('/uploads/m9x2k1-4f3ab9c1d2e3.jpg');
    expect(res.status).toBe(404);
    expect(res.body.error.message).toMatch(/photo/i);
  });

  test('a name that is not one of ours never reaches the database', async () => {
    for (const name of ['..%2f..%2fpackage.json', 'not-a-name.jpg', 'x.jpg', 'm9x2k1-4f3ab9c1d2e3.js']) {
      const res = await api().get(`/uploads/${name}`);
      expect(res.status).toBe(404);
    }
    expect(await Image.countDocuments()).toBe(0);
  });

  test('the checks are the same as on disk', async () => {
    const { token } = await makeAdmin();

    const notAPhoto = await api()
      .post('/api/admin/uploads')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', Buffer.from('this is not a photo at all, just some text with no image in it'), {
        filename: 'notes.jpg',
        contentType: 'image/jpeg',
      });
    expect(notAPhoto.status).toBe(422);

    const wrongType = await api()
      .post('/api/admin/uploads')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', Buffer.from('%PDF-1.4'), { filename: 'receipt.pdf', contentType: 'application/pdf' });
    expect(wrongType.status).toBe(422);

    const big = Buffer.concat([TINY_JPEG, Buffer.alloc(env.uploadMaxBytes + 1024)]);
    const tooBig = await api()
      .post('/api/admin/uploads')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', big, { filename: 'huge.jpg', contentType: 'image/jpeg' });
    expect(tooBig.status).toBe(413);

    expect(await Image.countDocuments()).toBe(0);
  });

  test('a customer cannot store a photo', async () => {
    const { token } = await makeUserToken();
    const res = await api()
      .post('/api/admin/uploads')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', TINY_JPEG, { filename: 'tee.jpg', contentType: 'image/jpeg' });
    expect(res.status).toBe(403);
    expect(await Image.countDocuments()).toBe(0);
  });
});

describe('GET /api/config', () => {
  test('tells the storefront how big a photo may be', async () => {
    const res = await api().get('/api/config');
    expect(res.status).toBe(200);
    expect(res.body.uploads.maxBytes).toBe(env.uploadMaxBytes);
    expect(res.body.uploads.formats).toEqual(expect.arrayContaining(['image/jpeg', 'image/png']));
  });
});

async function makeUserToken() {
  const { makeUser } = require('./helpers');
  return makeUser({ email: 'photo-customer@test.dev' });
}
