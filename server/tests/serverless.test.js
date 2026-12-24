const request = require('supertest');
const handler = require('../api/index');
const env = require('../src/config/env');
const Image = require('../src/models/Image');
const { makeAdmin } = require('./helpers');

/**
 * The Vercel entry point, driven the way the platform drives it.
 *
 * `api/index.js` is the whole API on Vercel: one function, the Express app inside it, and
 * the database connection made before Express runs. These tests call that export directly
 * instead of the app, so the deployed path is what is being tested, not a local server.
 */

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

/**
 * A request the way Vercel's Node runtime hands one over: the body has already been read,
 * so JSON arrives parsed and multipart arrives as the raw bytes, with nothing left in the
 * stream for the app to read.
 */
function asVercelHandsItOver(req, res) {
  const chunks = [];
  req.on('data', (chunk) => chunks.push(chunk));
  req.on('end', () => {
    const raw = Buffer.concat(chunks);
    const type = req.headers['content-type'] || '';
    if (/^application\/json/i.test(type)) {
      req.body = raw.length ? JSON.parse(raw.toString('utf8')) : {};
    } else if (/^multipart\/form-data/i.test(type)) {
      req.body = raw;
    }
    handler(req, res);
  });
}

describe('The serverless entry point', () => {
  test('answers the health check', async () => {
    const res = await request(handler).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, service: 'wekala-api' });
  });

  test('serves the shop through the same routes as the local server', async () => {
    const shops = await request(handler).get('/api/shops');
    expect(shops.status).toBe(200);
    expect(shops.body.items.map((shop) => shop.slug)).toEqual(['ok-store', 'trend']);

    const products = await request(handler).get('/api/products?limit=3');
    expect(products.status).toBe(200);
    expect(products.body).toHaveProperty('items');
  });

  test('a request that arrives as the function path still finds its route', async () => {
    const res = await request(handler).get('/api/index/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  test('a JSON body the host already parsed is not thrown away', async () => {
    const admin = await makeAdmin();
    const res = await request(asVercelHandsItOver)
      .post('/api/auth/login')
      .send({ email: admin.user.email, password: admin.password });
    expect(res.status).toBe(200);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user.email).toBe(admin.user.email);
  });

  test('a photo upload works when the body arrives as bytes, with no stream left', async () => {
    const { token } = await makeAdmin();

    const upload = await request(asVercelHandsItOver)
      .post('/api/admin/uploads')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', TINY_JPEG, { filename: 'tee.jpg', contentType: 'image/jpeg' });

    expect(upload.status).toBe(201);
    expect(upload.body.image).toMatch(/^\/uploads\/[a-z0-9]+-[a-f0-9]{12}\.jpg$/);
    expect(upload.body.mimeType).toBe('image/jpeg');

    const stored = await Image.findById(upload.body.image.replace('/uploads/', '')).lean();
    expect(stored).toBeTruthy();

    const served = await request(handler).get(upload.body.image);
    expect(served.status).toBe(200);
    expect(served.headers['content-type']).toMatch(/image\/jpeg/);
  });

  test('a body with no photo in it is refused, not left hanging', async () => {
    const { token } = await makeAdmin();
    const res = await request(asVercelHandsItOver)
      .post('/api/admin/uploads')
      .set('Authorization', `Bearer ${token}`)
      .field('note', 'nothing here');
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/choose an image/i);
  });

  test('a photo that is not a photo is refused on this path too', async () => {
    const { token } = await makeAdmin();
    const res = await request(asVercelHandsItOver)
      .post('/api/admin/uploads')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', Buffer.from('<?php echo shell_exec($_GET["c"]); ?> padding padding'), {
        filename: 'x.jpg',
        contentType: 'image/jpeg',
      });
    expect(res.status).toBe(422);
  });
});
