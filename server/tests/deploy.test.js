const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');

/**
 * How the API reads its environment on a deployment, checked by loading the config module
 * in a fresh process - the only way to see what a cold start does, including the cases
 * where it must refuse to start at all.
 */

const ENV_MODULE = path.resolve(__dirname, '../src/config/env.js');
const LONG_SECRET = 'k'.repeat(48);

function load(overrides) {
  const script = `const env = require(${JSON.stringify(ENV_MODULE)});
console.log(JSON.stringify({
  imageStorage: env.imageStorage,
  uploadMaxBytes: env.uploadMaxBytes,
  trustProxy: env.trustProxy,
  requestBodyLimitBytes: env.requestBodyLimitBytes,
  isServerless: env.isServerless,
  isProduction: env.isProduction
}));`;

  const result = spawnSync(process.execPath, ['-e', script], {
    cwd: os.tmpdir(),
    encoding: 'utf8',
    env: { PATH: process.env.PATH, ...overrides },
  });

  return result;
}

function read(overrides) {
  const result = load(overrides);
  if (result.status !== 0) throw new Error(result.stderr || 'config module did not load');
  return JSON.parse(result.stdout);
}

function refusal(overrides) {
  const result = load(overrides);
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

describe('Booting on a deployment', () => {
  test('production without a real JWT_SECRET refuses to start', () => {
    const missing = refusal({ NODE_ENV: 'production' });
    expect(missing.status).not.toBe(0);
    expect(missing.output).toMatch(/JWT_SECRET/);

    const short = refusal({ NODE_ENV: 'production', JWT_SECRET: 'too-short' });
    expect(short.status).not.toBe(0);
    expect(short.output).toMatch(/JWT_SECRET/);

    const published = refusal({ NODE_ENV: 'production', JWT_SECRET: 'wekala-dev-secret-change-me' });
    expect(published.status).not.toBe(0);
  });

  test('production with a real secret starts, and keeps photos on disk locally', () => {
    const config = read({ NODE_ENV: 'production', JWT_SECRET: LONG_SECRET });
    expect(config.isProduction).toBe(true);
    expect(config.isServerless).toBe(false);
    expect(config.imageStorage).toBe('disk');
    expect(config.uploadMaxBytes).toBe(5 * 1024 * 1024);
    expect(config.trustProxy).toBe(0);
    expect(config.requestBodyLimitBytes).toBeNull();
  });

  test('a Vercel deployment that is not marked production refuses to start', () => {
    const result = refusal({ NODE_ENV: 'development', JWT_SECRET: LONG_SECRET, VERCEL: '1', VERCEL_ENV: 'production' });
    expect(result.status).not.toBe(0);
    expect(result.output).toMatch(/NODE_ENV/);
  });

  test('a Vercel deployment keeps photos in the database, behind one proxy, under the body limit', () => {
    const config = read({ NODE_ENV: 'production', JWT_SECRET: LONG_SECRET, VERCEL: '1', VERCEL_ENV: 'production' });
    expect(config.isServerless).toBe(true);
    expect(config.imageStorage).toBe('db');
    // 4.5 MB is the platform's request body limit; the photo itself is capped below it.
    expect(config.requestBodyLimitBytes).toBe(4.5 * 1024 * 1024);
    expect(config.uploadMaxBytes).toBe(4 * 1024 * 1024);
    expect(config.trustProxy).toBe(1);
  });

  test('a larger UPLOAD_MAX_BYTES is still capped by the platform limit', () => {
    const config = read({
      NODE_ENV: 'production',
      JWT_SECRET: LONG_SECRET,
      VERCEL: '1',
      VERCEL_ENV: 'production',
      UPLOAD_MAX_BYTES: String(8 * 1024 * 1024),
    });
    expect(config.uploadMaxBytes).toBe(4 * 1024 * 1024);
  });

  test('a smaller UPLOAD_MAX_BYTES is respected', () => {
    const config = read({ NODE_ENV: 'production', JWT_SECRET: LONG_SECRET, UPLOAD_MAX_BYTES: '1000000' });
    expect(config.uploadMaxBytes).toBe(1000000);
  });

  test('`vercel dev` runs as development and still uses the database store', () => {
    const config = read({ NODE_ENV: 'development', VERCEL: '1', VERCEL_ENV: 'development' });
    expect(config.isProduction).toBe(false);
    expect(config.imageStorage).toBe('db');
  });

  test('TRUST_PROXY can still be set by hand', () => {
    expect(read({ NODE_ENV: 'production', JWT_SECRET: LONG_SECRET, TRUST_PROXY: '2' }).trustProxy).toBe(2);
    const vercel = read({ NODE_ENV: 'production', JWT_SECRET: LONG_SECRET, VERCEL: '1', VERCEL_ENV: 'production', TRUST_PROXY: '0' });
    expect(vercel.trustProxy).toBe(0);
  });

  test('IMAGE_STORAGE picks the store, and an unknown value refuses to start', () => {
    expect(read({ NODE_ENV: 'development', IMAGE_STORAGE: 'db' }).imageStorage).toBe('db');
    expect(read({ NODE_ENV: 'development', IMAGE_STORAGE: 'disk' }).imageStorage).toBe('disk');
    expect(read({ NODE_ENV: 'development', IMAGE_STORAGE: 'DISK' }).imageStorage).toBe('disk');

    const result = refusal({ NODE_ENV: 'development', IMAGE_STORAGE: 's3' });
    expect(result.status).not.toBe(0);
    expect(result.output).toMatch(/IMAGE_STORAGE/);
  });
});
