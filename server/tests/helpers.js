const request = require('supertest');
const createApp = require('../src/app');
const User = require('../src/models/User');
const Product = require('../src/models/Product');
const { signToken } = require('../src/middleware/auth');

const app = createApp();

async function makeUser({ name = 'Test Customer', email = 'customer@test.dev', password = 'Password123', role = 'customer' } = {}) {
  const user = new User({ name, email, role });
  await user.setPassword(password);
  await user.save();
  return { user, token: signToken(user), password };
}

async function makeAdmin() {
  return makeUser({ name: 'Admin User', email: 'admin@test.dev', password: 'Admin12345', role: 'admin' });
}

function productFixture(overrides = {}) {
  return {
    slug: 'test-tee',
    name: { en: 'Test Tee', ar: 'تي شيرت تجريبي' },
    description: { en: 'A plain test tee for the suite.', ar: 'تي شيرت تجريبي للاختبارات.' },
    details: { en: ['Cotton'], ar: ['قطن'] },
    shop: 'ok-store',
    type: 'tees',
    brand: 'Test Brand',
    price: 500,
    stock: 10,
    image: '/img/products/heavyweight-tee-black.jpg',
    ...overrides,
  };
}

async function makeProduct(overrides = {}) {
  return Product.create(productFixture(overrides));
}

const api = () => request(app);

module.exports = { app, api, makeUser, makeAdmin, makeProduct, productFixture };
