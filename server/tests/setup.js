process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
// The suite covers both states: it starts with online card payment switched on, so the
// existing card tests keep their meaning, and payments.test.js flips the switch off for
// the cash-only tests. Production defaults to off (see config/env.js).
process.env.CARD_PAYMENTS_ENABLED = 'true';

const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongod;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});

afterEach(async () => {
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});
