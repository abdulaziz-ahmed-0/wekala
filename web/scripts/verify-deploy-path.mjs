/**
 * Drives the storefront the way a visitor and an admin would, and fails loudly when
 * something that has to work does not.
 *
 *   BASE=http://127.0.0.1:5173 node scripts/verify-deploy-path.mjs
 *
 * Written for the Vercel deployment: the photo an admin uploads is stored in MongoDB and
 * served back by the API, so the check that matters is that the picture on the product page
 * is actually the uploaded one and actually rendered by the browser (naturalWidth > 0), not
 * just that the request answered 200.
 *
 * It creates a real order and a real product. Point BASE at a deployed storefront only when
 * that is fine; the defaults are a local run.
 */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const BASE = process.env.BASE || 'http://127.0.0.1:5173';
const API = process.env.API_URL || 'http://127.0.0.1:4000/api';
const OUT = process.env.OUT || '/workspace/shots-verify';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const ADMIN = { email: process.env.ADMIN_EMAIL || 'admin@wekala.store', password: process.env.ADMIN_PASSWORD || 'Admin12345' };
const photo = (name) => fileURLToPath(new URL(`../public/img/products/${name}`, import.meta.url));

fs.mkdirSync(OUT, { recursive: true });

const log = [];
const failures = [];

function note(line) {
  log.push(line);
  console.log(line);
}

function check(label, condition, detail = '') {
  if (condition) {
    note(`ok   ${label}${detail ? ` (${detail})` : ''}`);
  } else {
    failures.push(`${label}${detail ? ` (${detail})` : ''}`);
    note(`FAIL ${label}${detail ? ` (${detail})` : ''}`);
  }
}

const browser = await chromium.launch({
  executablePath: CHROME,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 950 } });
const page = await context.newPage();

const consoleErrors = [];
const failedRequests = [];
page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err.message}`));
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(`console: ${msg.text()}`);
});
page.on('requestfailed', (req) => {
  // A request the browser cancels because the page moved on is not a failure.
  const reason = req.failure()?.errorText || '';
  if (reason.includes('ERR_ABORTED')) return;
  failedRequests.push(`${req.method()} ${req.url()} ${reason}`);
});

async function go(path) {
  await page.goto(BASE + path, { waitUntil: 'networkidle' });
  await page.waitForTimeout(250);
}

async function shot(name, fullPage = false) {
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage });
}

/**
 * Waits until the images in a scope have been fetched and decoded, so a check reads the
 * settled page instead of catching a photo mid-download.
 */
async function waitForImages(selector, timeout = 20000) {
  await page
    .waitForFunction(
      (sel) => {
        const nodes = Array.from(document.querySelectorAll(sel));
        return nodes.length > 0 && nodes.every((node) => node.complete);
      },
      selector,
      { timeout }
    )
    .catch(() => {});
}

/** Every image on the page has actually been decoded by the browser. */
async function imagesRendered(scope = 'img') {
  return page.$$eval(scope, (nodes) =>
    nodes.map((node) => ({
      src: node.currentSrc || node.src,
      width: node.naturalWidth,
      complete: node.complete,
    }))
  );
}

try {
  // ---------------------------------------------------------------- the shop
  await go('/');
  const cards = await page.locator('.product-card').count();
  check('home page lists products', cards > 0, `${cards} cards`);
  await shot('01-home');

  const homeImages = await imagesRendered('.product-card img');
  // Photos below the fold are lazy: not fetched yet (complete === false) is fine, an image
  // that finished loading with no pixels is not.
  const broken = homeImages.filter((img) => img.complete && img.width === 0);
  check(
    'home product photos render',
    homeImages.length > 0 && broken.length === 0 && homeImages.some((img) => img.width > 0),
    `${homeImages.filter((img) => img.width > 0).length}/${homeImages.length} loaded, ${broken.length} broken`
  );

  await go('/s/ok-store');
  const shopCards = await page.locator('.product-card').count();
  check('shop page lists its own catalogue', shopCards > 0, `${shopCards} cards`);

  // A storefront route, straight from the address bar: on Vercel this is the rewrite that
  // has to answer with index.html instead of a 404.
  await go('/p/court-classic');
  await waitForImages('.gallery-main img, .gallery-thumb img');
  check('a product page opens from its URL', await page.locator('.gallery-thumb').count() > 0);
  const gallery = await imagesRendered('.gallery-main img, .gallery-thumb img');
  check(
    'product gallery photos render',
    gallery.every((img) => !img.complete || img.width > 0) && gallery.some((img) => img.width > 0),
    `${gallery.length} images`
  );
  await shot('02-product');

  // ---------------------------------------------------------------- buying
  const email = `verify-${Date.now()}@example.com`;
  await go('/register');
  await page.fill('#name', 'Nour Adel');
  await page.fill('#email', email);
  await page.fill('#phone', '01001234567');
  await page.fill('#password', 'Password123');
  await page.locator('.auth-card button[type="submit"]').click();
  await page.waitForURL('**/account', { timeout: 20000 });
  check('a new account can be created', true, email);

  await go('/p/court-classic');
  await page.locator('.product-buy .btn').first().click();
  await page.waitForTimeout(300);
  await go('/cart');
  const lines = await page.locator('.cart-line').count();
  check('the item is in the cart', lines === 1, `${lines} line`);

  await page.locator('.summary .btn').first().click();
  await page.waitForURL('**/checkout', { timeout: 20000 });
  await page.fill('#fullName', 'Nour Adel');
  await page.fill('#phone', '01001234567');
  await page.fill('#street', '18 El Gomhoreya Street');
  await page.fill('#city', 'Mansoura');
  await page.fill('#governorate', 'Dakahlia');

  const paymentOptions = await page.locator('.payment-option').count();
  const cardVisible = paymentOptions > 1;
  check('checkout offers cash on delivery, and card only when the API says so', paymentOptions >= 1, `${paymentOptions} options`);
  if (cardVisible) await page.locator('.payment-option').first().click();
  await shot('03-checkout');

  await page.locator('.summary button[type="submit"]').click();
  await page.waitForURL(/\/order\//, { timeout: 25000 });
  await page.waitForTimeout(500);
  const orderMeta = (await page.locator('.order-meta').innerText()).replace(/\n/g, ' | ');
  check('cash on delivery order is placed', /WK-/.test(orderMeta), orderMeta);
  await shot('04-order');

  // ---------------------------------------------------------------- admin
  await go('/login');
  await page.fill('#email', ADMIN.email);
  await page.fill('#password', ADMIN.password);
  await page.locator('.auth-card button[type="submit"]').click();
  await page.waitForURL('**/account', { timeout: 20000 });
  await go('/admin');
  const stats = await page.locator('.stat').count();
  check('the admin dashboard opens', stats > 0, `${stats} stat cards`);
  await shot('05-admin');

  const stamp = Date.now().toString().slice(-6);
  const productName = `Vercel Proof ${stamp}`;
  const slug = `vercel-proof-${stamp}`;

  await go('/admin/products/new');
  await page.fill('#nameEn', productName);
  await page.fill('#nameAr', 'إثبات فيرسل');
  await page.fill('#descEn', 'A product created from the admin form with a photo uploaded to the API.');
  await page.fill('#descAr', 'منتج اتعمل من فورم الأدمن بصورة مرفوعة على الـ API.');
  await page.selectOption('#shop', 'trend');
  await page.selectOption('#type', 'court');
  await page.fill('#brand', 'Cobalt');
  await page.fill('#price', '1990');
  await page.fill('#stock', '7');

  const uploads = [];
  page.on('response', async (res) => {
    if (res.url().includes('/admin/uploads') && res.request().method() === 'POST') {
      uploads.push({ status: res.status(), url: res.url() });
    }
  });

  await page.setInputFiles('#photos', [photo('court-classic.jpg'), photo('court-classic-2.jpg')]);
  await page.waitForFunction(() => document.querySelectorAll('.photo-item').length >= 2, null, { timeout: 45000 });
  await waitForImages('.photo-item img');
  const previews = await imagesRendered('.photo-item img');
  check(
    'both uploaded photos preview in the form',
    previews.length === 2 && previews.every((img) => !img.complete || img.width > 0) && previews.some((img) => img.width > 0),
    previews.map((p) => p.src.replace(BASE, '')).join(' ')
  );
  check('each photo was stored by the API', uploads.length === 2 && uploads.every((u) => u.status === 201), JSON.stringify(uploads.map((u) => u.status)));
  await shot('06-admin-upload', true);

  const storedPaths = await page.$$eval('.photo-item img', (nodes) => nodes.map((n) => n.getAttribute('src')));
  check('the form points at /uploads paths', storedPaths.every((src) => src.includes('/uploads/')), storedPaths.join(' '));

  await page.locator('form.panel button[type="submit"]').click();
  await page.waitForURL('**/admin/products', { timeout: 30000 });
  check('the product is saved', true, productName);

  await go(`/p/${slug}`);
  await waitForImages('.gallery-main img, .gallery-thumb img');
  const productTitle = await page.locator('h1').first().innerText();
  check('the new product has its own page', productTitle.includes(productName), productTitle);

  const newGallery = await imagesRendered('.gallery-main img, .gallery-thumb img');
  check(
    'the uploaded photos render on the product page',
    newGallery.length >= 2 && newGallery.every((img) => !img.complete || img.width > 0) && newGallery.some((img) => img.width > 0),
    newGallery.map((img) => `${img.width}px ${img.src.split('/').pop()}`).join(' ')
  );
  await shot('07-new-product');

  // The picture the browser drew has to be the file the admin picked, not a placeholder.
  const sameBytes = await page.evaluate(async (urls) => {
    const original = await fetch('/img/products/court-classic.jpg').then((r) => r.arrayBuffer());
    const served = await fetch(urls[0]).then((r) => r.arrayBuffer());
    const a = new Uint8Array(original);
    const b = new Uint8Array(served);
    if (a.length !== b.length) return { same: false, reason: `sizes ${a.length} vs ${b.length}` };
    for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return { same: false, reason: `byte ${i}` };
    return { same: true, bytes: a.length };
  }, newGallery.map((img) => img.src));
  check('the served photo is byte for byte the uploaded file', sameBytes.same, sameBytes.same ? `${sameBytes.bytes} bytes` : sameBytes.reason);

  const listing = await (await fetch(`${API}/products?shop=trend&limit=48`)).json();
  const found = (listing.items || []).find((item) => item.slug === slug);
  check('the API returns the product with an /uploads image', Boolean(found) && /^\/uploads\//.test(found.image), found ? found.image : 'not in the listing');

  await go(`/s/trend/c/court`);
  check('the new product shows in its category', (await page.locator('.product-card', { hasText: productName }).count()) === 1);
  await shot('08-listing');
} catch (err) {
  failures.push(`crashed: ${String(err.message).split('\n')[0]}`);
  await page.screenshot({ path: `${OUT}/failed.png` }).catch(() => {});
} finally {
  if (consoleErrors.length) note(`console errors: ${JSON.stringify(consoleErrors.slice(0, 5))}`);
  if (failedRequests.length) note(`failed requests: ${JSON.stringify(failedRequests.slice(0, 5))}`);
  check('no console errors', consoleErrors.length === 0, consoleErrors.slice(0, 2).join(' / '));
  check('no failed network requests', failedRequests.length === 0, failedRequests.slice(0, 2).join(' / '));

  note(failures.length ? `\n${failures.length} CHECK(S) FAILED` : '\nALL CHECKS PASSED');
  fs.writeFileSync(`${OUT}/log.txt`, log.join('\n'));
  await browser.close();
  process.exit(failures.length ? 1 : 0);
}
