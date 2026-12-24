/**
 * Drives the whole Wekala shop in a real Chrome and writes screenshots.
 *
 *   npm i -D playwright-core
 *   node scripts/walkthrough.mjs          # needs the API on :4000 and Vite on :5173
 *
 * Set BASE, OUT or CHROME_PATH to change the storefront address, where the
 * screenshots land, or which Chrome binary to use.
 */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const BASE = process.env.BASE || 'http://127.0.0.1:5173';
const OUT = process.env.OUT || '/workspace/shots';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const photo = (name) => fileURLToPath(new URL(`../public/img/products/${name}`, import.meta.url));

fs.mkdirSync(OUT, { recursive: true });

const log = [];
function note(line) {
  log.push(line);
  console.log(line);
}

const browser = await chromium.launch({
  executablePath: CHROME,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
});

async function go(path) {
  await page.goto(BASE + path, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
}

async function shot(name, fullPage = false) {
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage });
  note(`shot ${name}`);
}

async function step(label, fn) {
  try {
    await fn();
  } catch (err) {
    note(`STEP FAILED (${label}): ${String(err.message).split('\n')[0]}`);
    await page.screenshot({ path: `${OUT}/failed-${label}.png` }).catch(() => {});
  }
}

try {
  await step('storefront', async () => {
    await go('/');
    await shot('01-home-light-en');
    note(`home shop cards: ${await page.locator('.shop-card').count()}`);
    note(`hero title: ${await page.locator('.hero h1').innerText()}`);

    await go('/s/ok-store');
    await shot('02-shop-ok-store');
    note(`ok-store heading: ${await page.locator('h1').first().innerText()}`);
    note(`type chips: ${await page.locator('.type-chip').count()}`);

    await go('/s/trend/c/running');
    note(`trend running cards: ${await page.locator('.product-card').count()}`);
    await shot('03-listing-trend-running');

    await go('/s/trend/all');
    await page.locator('.filters input[type="number"]').first().fill('3000');
    await page.locator('.filters input[type="number"]').first().blur();
    await page.waitForTimeout(500);
    await page.locator('.listing-toolbar select').selectOption('priceDesc');
    await page.waitForTimeout(600);
    note(`filtered toolbar: ${await page.locator('.listing-toolbar span').first().innerText()}`);
    note(`cards after filter: ${await page.locator('.product-card').count()}`);
    await shot('04-listing-filtered');

    await go('/search?q=tee');
    note(`search "tee" across both shops: ${await page.locator('.product-card').count()} cards`);
    await shot('05-search-all-shops');
    await page.locator('.scope-options button', { hasText: 'OK Store' }).click();
    await page.waitForTimeout(700);
    note(`search "tee" in OK Store: ${await page.locator('.product-card').count()} cards`);
    await shot('06-search-scoped');
    await page.locator('.scope-options button', { hasText: 'Trend' }).click();
    await page.waitForTimeout(700);
    note(`search "tee" in Trend: ${await page.locator('.product-card').count()} cards`);

    await go('/p/velocity-runner');
    note(`gallery thumbs: ${await page.locator('.gallery-thumb').count()}`);
    await shot('07-product-gallery');
    await page.locator('.gallery-thumb').nth(1).click();
    await page.waitForTimeout(350);
    note(`counter after thumb: ${await page.locator('.gallery-count').innerText()}`);
    await page.locator('.gallery-next').click();
    await page.waitForTimeout(350);
    note(`counter after arrow: ${await page.locator('.gallery-count').innerText()}`);
    await shot('08-product-slider');
  });

  await step('dark-and-arabic', async () => {
    await page.locator('.theme-toggle').click();
    await page.waitForTimeout(350);
    note(`theme: ${await page.evaluate(() => document.documentElement.dataset.theme)}`);
    await shot('09-product-dark');

    await go('/');
    await shot('10-home-dark-en');

    await page.locator('.lang-switch button', { hasText: 'ع' }).click();
    await page.waitForTimeout(500);
    note(`dir: ${await page.evaluate(() => document.documentElement.dir)}`);
    await shot('11-home-dark-ar');

    await go('/s/trend/all');
    await shot('12-listing-dark-ar');

    await go('/p/court-classic');
    await shot('13-product-dark-ar');

    // remember the theme across a reload
    await page.reload({ waitUntil: 'networkidle' });
    note(`theme after reload: ${await page.evaluate(() => document.documentElement.dataset.theme)}`);

    await page.locator('.lang-switch button', { hasText: 'EN' }).click();
    await page.locator('.theme-toggle').click();
    await page.waitForTimeout(300);
    note(`theme back: ${await page.evaluate(() => document.documentElement.dataset.theme)}`);
  });

  await step('purchase', async () => {
    const email = `drive-${Date.now()}@example.com`;
    await go('/register');
    await page.fill('#name', 'Nour Adel');
    await page.fill('#email', email);
    await page.fill('#phone', '01001234567');
    await page.fill('#password', 'Password123');
    await page.locator('.auth-card button[type="submit"]').click();
    await page.waitForURL('**/account', { timeout: 15000 });
    note(`registered ${email}`);

    await go('/p/court-classic');
    await page.locator('.product-buy .btn').first().click();
    await page.waitForTimeout(300);
    await go('/p/crew-tee-white');
    await page.locator('.product-buy .btn').first().click();
    await page.waitForTimeout(300);
    await go('/cart');
    note(`cart lines: ${await page.locator('.cart-line').count()}`);
    await shot('14-cart');

    await page.locator('.summary .btn').first().click();
    await page.waitForURL('**/checkout', { timeout: 15000 });
    await page.fill('#fullName', 'Nour Adel');
    await page.fill('#phone', '01001234567');
    await page.fill('#street', '18 El Gomhoreya Street');
    await page.fill('#city', 'Mansoura');
    await page.fill('#governorate', 'Dakahlia');
    // The shop launches on cash on delivery (CARD_PAYMENTS_ENABLED off), so the card
    // option is only there when the API says so. Walk whichever checkout the API offers.
    const cardOption = page.locator('.payment-option').nth(1);
    const hasCard = (await page.locator('.payment-option').count()) > 1;
    if (hasCard) {
      await cardOption.click();
      await page.fill('#cardNumber', '4242 4242 4242 4242');
      await page.fill('#cardName', 'Nour Adel');
      await page.fill('#expiry', '09/29');
      await page.fill('#cvv', '123');
      await shot('15-checkout-card');
    } else {
      note('card payment is off: checkout is cash on delivery only');
      await shot('15-checkout-cash');
    }
    await page.locator('.summary button[type="submit"]').click();
    await page.waitForURL(/\/order\//, { timeout: 20000 });
    await page.waitForTimeout(700);
    note(`order meta: ${(await page.locator('.order-meta').innerText()).replace(/\n/g, ' | ')}`);
    await shot('16-order-confirmation');
  });

  await step('admin', async () => {
    await go('/login');
    await page.fill('#email', 'admin@wekala.store');
    await page.fill('#password', 'Admin12345');
    await page.locator('.auth-card button[type="submit"]').click();
    await page.waitForURL('**/account', { timeout: 15000 });
    await go('/admin');
    await shot('17-admin-dashboard');
    await page.locator('.theme-toggle').click();
    await page.waitForTimeout(400);
    await shot('18-admin-dashboard-dark');
    await page.locator('.theme-toggle').click();
    await page.waitForTimeout(300);

    await go('/admin/products/new');
    await page.fill('#nameEn', 'Arena Trainer');
    await page.fill('#nameAr', 'أرينا ترينر');
    await page.fill('#descEn', 'A light court trainer with a suede toe, made for long days on your feet.');
    await page.fill('#descAr', 'كوتشي كورت خفيف بمقدمة شمواه، معمول للأيام الطويلة على رجلك.');
    await page.selectOption('#shop', 'trend');
    await page.selectOption('#type', 'court');
    await page.fill('#brand', 'Cobalt');
    await page.fill('#price', '2350');
    await page.fill('#stock', '12');
    await page.setInputFiles('#photos', [
      photo('court-classic.jpg'),
      photo('court-classic-2.jpg'),
    ]);
    await page.waitForFunction(() => document.querySelectorAll('.photo-item').length >= 2, null, { timeout: 30000 });
    note(`photo items in form: ${await page.locator('.photo-item').count()}`);
    await shot('19-admin-upload', true);

    // second photo becomes the cover
    await page.locator('.photo-item').first().locator('.photo-tools button').nth(1).click();
    await page.waitForTimeout(250);
    await shot('20-admin-reorder');

    await page.locator('form.panel button[type="submit"]').click();
    await page.waitForURL('**/admin/products', { timeout: 25000 });
    await page.waitForTimeout(500);
    await shot('21-admin-products');

    await go('/p/arena-trainer');
    note(`new product thumbs: ${await page.locator('.gallery-thumb').count()}`);
    await shot('22-new-product-page');

    await go('/s/trend/c/court');
    note(`arena in court listing: ${await page.locator('.product-card', { hasText: 'Arena Trainer' }).count()}`);
    await shot('23-trend-court-listing');
  });

  await step('mobile', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await go('/s/ok-store');
    await shot('24-mobile-shop');
    await page.locator('.header-menu-toggle').click();
    await page.waitForTimeout(300);
    await shot('25-mobile-menu');
    await page.setViewportSize({ width: 1440, height: 950 });
  });
} finally {
  note(`console errors: ${errors.length ? JSON.stringify(errors.slice(0, 6)) : 'none'}`);
  await browser.close();
  fs.writeFileSync(`${OUT}/log.txt`, log.join('\n'));
}
