/**
 * Drives the governorate and city pickers the way a customer does, in Arabic and in
 * English, on a desktop and on a phone, and fails loudly when one of them misbehaves.
 *
 *   BASE=http://127.0.0.1:5173 node scripts/verify-address-pickers.mjs
 *
 * It signs in as the seeded customer, adds and edits a saved address, places an order from
 * one, and reads the option lists straight out of the two selects. It needs the API, the
 * storefront and a seeded database running; the defaults are a local run.
 */
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:5173';
const OUT = process.env.OUT || '/workspace/shots-address';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const CUSTOMER = { email: process.env.CUSTOMER_EMAIL || 'sara@example.com', password: process.env.CUSTOMER_PASSWORD || 'Customer123' };

const L = {
  ar: {
    addressesTab: 'العناوين المحفوظة',
    add: 'ضيف عنوان',
    save: 'احفظ العنوان',
    edit: 'تعديل',
    setDefault: 'خليه الافتراضي',
    badge: 'افتراضي',
    del: 'حذف',
    delYes: 'أيوة، احذفه',
    placeOrder: 'اعمل الأوردر',
    addToCart: 'أضف للسلة',
    signIn: 'دخول',
  },
  en: {
    addressesTab: 'Saved addresses',
    add: 'Add address',
    save: 'Save address',
    edit: 'Edit',
    setDefault: 'Make default',
    badge: 'Default',
    del: 'Delete',
    delYes: 'Yes, delete',
    placeOrder: 'Place order',
    addToCart: 'Add to cart',
    signIn: 'Sign in',
  },
};

fs.mkdirSync(OUT, { recursive: true });
const log = [];
const failures = [];
function note(line) {
  log.push(line);
  console.log(line);
}
function check(label, condition, detail = '') {
  const text = `${condition ? 'ok  ' : 'FAIL'} ${label}${detail ? ` (${detail})` : ''}`;
  if (!condition) failures.push(text);
  note(text);
}

const browser = await chromium.launch({
  executablePath: CHROME,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'],
});

const consoleErrors = [];

async function newPage({ lang = 'ar', width = 1440, height = 950 } = {}) {
  const context = await browser.newContext({ viewport: { width, height } });
  await context.addInitScript((value) => {
    window.localStorage.setItem('wekala.lang', value);
  }, lang);
  const page = await context.newPage();
  page.on('pageerror', (err) => consoleErrors.push(`[${lang}/${width}] pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(`[${lang}/${width}] console: ${msg.text()}`);
  });
  return { context, page };
}

async function signIn(page, lang) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.fill('#auth-email', CUSTOMER.email);
  await page.fill('#auth-password', CUSTOMER.password);
  // The header has a search form of its own, so the sign in button is named by its class.
  await page.click('.auth-submit');
  await page.waitForFunction(() => !window.location.pathname.startsWith('/login'), { timeout: 15000 });
  await page.waitForSelector('.auth-shell', { state: 'detached', timeout: 15000 });
}

async function openAddresses(page, lang) {
  await page.goto(`${BASE}/account`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.tabs button', { timeout: 15000 });
  await page.getByRole('button', { name: L[lang].addressesTab }).click();
  await page.waitForSelector('.address-card', { timeout: 15000 });
}

const optionTexts = (page, selector) =>
  page.$$eval(`${selector} option`, (nodes) => nodes.map((node) => node.textContent.trim()));

const selectedValue = (page, selector) => page.$eval(selector, (node) => node.value);

const cardCount = (page) => page.$$eval('.address-card:not(.address-form)', (nodes) => nodes.length);

const noRawKeys = async (page) => !(await page.content()).match(/address\.[a-zA-Z]{3,}/);

// ---------------------------------------------------------------- Arabic, desktop
{
  const { context, page } = await newPage({ lang: 'ar', width: 1440 });
  await signIn(page, 'ar');
  await openAddresses(page, 'ar');
  check('ar: the address book opens with the seeded address', (await cardCount(page)) === 1);

  await page.getByRole('button', { name: L.ar.add }).click();
  await page.waitForSelector('#new-address-governorate');

  const govOptions = await optionTexts(page, '#new-address-governorate');
  check('ar: the governorate picker lists the 27 governorates', govOptions.length === 28, `${govOptions.length - 1} + placeholder`);
  check('ar: the governorate picker opens on a placeholder', (await selectedValue(page, '#new-address-governorate')) === '');
  check('ar: the city picker waits for a governorate', await page.$eval('#new-address-city', (node) => node.disabled));
  check('ar: the waiting city picker says to pick a governorate first', (await optionTexts(page, '#new-address-city'))[0] === 'اختار المحافظة الأول');
  check('ar: no raw translation key on the form', await noRawKeys(page));

  // Dakahlia, then its own cities only.
  await page.selectOption('#new-address-governorate', 'EG12');
  const dakahliaCities = await optionTexts(page, '#new-address-city');
  check('ar: picking Dakahlia fills the city list', dakahliaCities.length > 5, `${dakahliaCities.length - 1} cities`);
  check('ar: the Dakahlia list carries Mansoura', dakahliaCities.includes('المنصورة'));
  check('ar: the Dakahlia list carries El Manzala', dakahliaCities.includes('المنزلة'));
  check('ar: the Dakahlia list does not carry another governorate city', !dakahliaCities.includes('المنتزه'));
  check('ar: the city picker is now enabled', !(await page.$eval('#new-address-city', (node) => node.disabled)));

  // Switching governorate swaps the list, and drops the city that no longer fits.
  await page.selectOption('#new-address-city', 'EG1207');
  await page.screenshot({ path: `${OUT}/01-ar-address-form-dakahlia.png`, fullPage: true });
  await page.selectOption('#new-address-governorate', 'EG02');
  const alexCities = await optionTexts(page, '#new-address-city');
  check('ar: switching to Alexandria swaps the city list', alexCities.includes('المنتزه') && !alexCities.includes('المنزلة'));
  check('ar: switching governorate clears the city that no longer fits', (await selectedValue(page, '#new-address-city')) === '');

  // Back to Dakahlia and save a real address.
  await page.selectOption('#new-address-governorate', 'EG12');
  await page.selectOption('#new-address-city', 'EG1207');
  await page.fill('#new-address-label', 'الشغل');
  await page.fill('#new-address-fullName', 'سارة حسن');
  await page.fill('#new-address-phone', '01012345678');
  await page.fill('#new-address-street', '١٢ شارع الجيش، الدور التالت');
  await page.getByRole('button', { name: L.ar.save }).click();
  await page.waitForFunction(() => document.querySelectorAll('.address-card:not(.address-form)').length === 2, { timeout: 15000 });
  check('ar: the address saves', (await cardCount(page)) === 2);

  const cardsText = await page.$$eval('.address-card:not(.address-form)', (nodes) => nodes.map((node) => node.textContent));
  const saved = cardsText.find((text) => text.includes('المنزلة')) || '';
  check('ar: the new card shows the Arabic city and governorate', saved.includes('المنزلة') && saved.includes('الدقهلية'), saved.slice(0, 60));
  check('ar: no raw key on the saved card', !saved.match(/address\.[a-zA-Z]{3,}/));

  // Default, then delete.
  const newCard = page.locator('.address-card:not(.address-form)', { hasText: 'المنزلة' });
  await newCard.getByRole('button', { name: L.ar.setDefault }).click();
  await page.waitForFunction(() => {
    const cards = [...document.querySelectorAll('.address-card:not(.address-form)')];
    return cards.some((card) => card.textContent.includes('المنزلة') && card.querySelector('.address-badge'));
  }, { timeout: 15000 });
  check('ar: the new address can become the default', true);

  await newCard.getByRole('button', { name: L.ar.del }).click();
  await newCard.getByRole('button', { name: L.ar.delYes }).click();
  await page.waitForFunction(() => document.querySelectorAll('.address-card:not(.address-form)').length === 1, { timeout: 15000 });
  check('ar: the address deletes', (await cardCount(page)) === 1);

  // Edit the seeded address: the picker opens on its saved governorate, and changing it clears the city.
  await page.locator('.address-card:not(.address-form)').first().getByRole('button', { name: L.ar.edit }).click();
  await page.waitForSelector('#edit-address-governorate');
  check('ar: editing opens on the saved governorate', (await selectedValue(page, '#edit-address-governorate')) === 'EG12');
  check('ar: editing opens on the saved city', (await selectedValue(page, '#edit-address-city')) === 'EG1202');
  await page.selectOption('#edit-address-governorate', 'EG21');
  check('ar: changing governorate while editing clears the city', (await selectedValue(page, '#edit-address-city')) === '');
  await page.selectOption('#edit-address-city', 'EG2108');
  await page.screenshot({ path: `${OUT}/02-ar-address-edit-giza.png`, fullPage: true });
  await page.getByRole('button', { name: L.ar.save }).click();
  await page.waitForFunction(() => {
    const card = document.querySelector('.address-card:not(.address-form)');
    return card && card.textContent.includes('الحوامدية');
  }, { timeout: 15000 });
  const editedText = await page.$eval('.address-card:not(.address-form)', (node) => node.textContent);
  check('ar: the edit saves the new pair', editedText.includes('الحوامدية') && editedText.includes('الجيزة'), editedText.slice(0, 60));

  // Mobile widths: the two pickers and the form fit the screen.
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('button', { name: L.ar.addressesTab }).click();
    await page.waitForSelector('.address-card', { timeout: 15000 });
    await page.getByRole('button', { name: L.ar.add }).click();
    await page.waitForSelector('#new-address-governorate');
    await page.selectOption('#new-address-governorate', 'EG12');
    await page.waitForTimeout(200);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(`ar ${width}: the address form does not scroll sideways`, overflow <= 1, `${overflow}px`);
    const selectWidth = await page.$eval('#new-address-city', (node) => Math.round(node.getBoundingClientRect().width));
    check(`ar ${width}: the city picker fits the screen`, selectWidth > 120 && selectWidth <= width, `${selectWidth}px`);
    await page.screenshot({ path: `${OUT}/03-ar-address-form-${width}.png`, fullPage: true });
    await page.getByRole('button', { name: 'إلغاء' }).click();
  }

  // Checkout with the saved address.
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto(`${BASE}/p/velocity-runner`, { waitUntil: 'networkidle' });
  // The related products on the same page carry the same label; the main one comes first.
  await page.getByRole('button', { name: L.ar.addToCart }).first().click();
  await page.goto(`${BASE}/checkout`, { waitUntil: 'networkidle' });
  const pickerText = await page.$eval('.address-picker', (node) => node.textContent);
  check('ar: the checkout picker shows the Arabic governorate and city', pickerText.includes('الحوامدية') && pickerText.includes('الجيزة'), pickerText.slice(0, 80));
  check('ar: no raw key in the checkout picker', !pickerText.match(/address\.[a-zA-Z]{3,}/));
  await page.screenshot({ path: `${OUT}/04-ar-checkout-picker.png`, fullPage: true });
  await page.getByRole('button', { name: L.ar.placeOrder }).click();
  await page.waitForFunction(() => window.location.pathname.startsWith('/order/'), { timeout: 20000 });
  // The page shows a skeleton while it fetches the order; wait for the address panel.
  await page.waitForFunction(() => !document.querySelector('.is-loading, .skeleton') && document.body.textContent.includes('بيتوصل'), { timeout: 20000 });
  const orderText = await page.textContent('body');
  check('ar: the order confirms the Arabic destination', orderText.includes('الحوامدية') && orderText.includes('الجيزة'));
  await page.screenshot({ path: `${OUT}/05-ar-order-confirmation.png`, fullPage: true });

  await context.close();
}

// ---------------------------------------------------------------- English, desktop
{
  const { context, page } = await newPage({ lang: 'en', width: 1440 });
  await signIn(page, 'en');
  await openAddresses(page, 'en');
  const card = await page.$eval('.address-card:not(.address-form)', (node) => node.textContent);
  check('en: the saved card reads in English', card.includes('Hawamdiya') && card.includes('Giza'), card.slice(0, 60));

  await page.getByRole('button', { name: L.en.add }).click();
  await page.waitForSelector('#new-address-governorate');
  const govOptions = await optionTexts(page, '#new-address-governorate');
  check('en: the governorate picker is in English', govOptions.includes('Dakahlia') && govOptions.includes('Alexandria'), `${govOptions.length - 1} entries`);
  await page.selectOption('#new-address-governorate', 'EG12');
  const cities = await optionTexts(page, '#new-address-city');
  check('en: the city list follows the governorate in English', cities.includes('Mansoura') && cities.includes('El Manzala'));
  check('en: no raw key on the English form', await noRawKeys(page));
  await page.screenshot({ path: `${OUT}/06-en-address-form.png`, fullPage: true });
  await context.close();
}

// ---------------------------------------------------------------- dark theme, Arabic
{
  const { context, page } = await newPage({ lang: 'ar', width: 1440 });
  // The theme the toggle writes, set before the app boots.
  await context.addInitScript(() => window.localStorage.setItem('wekala.theme', 'dark'));
  await signIn(page, 'ar');
  await openAddresses(page, 'ar');
  await page.getByRole('button', { name: L.ar.add }).click();
  await page.waitForSelector('#new-address-governorate');
  await page.selectOption('#new-address-governorate', 'EG12');
  await page.screenshot({ path: `${OUT}/07-ar-dark-form.png`, fullPage: true });
  const dark = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  check('ar: the form renders in the dark theme too', dark === 'dark', String(dark));
  await context.close();
}

check('no console errors or page errors', consoleErrors.length === 0, consoleErrors.slice(0, 5).join(' | '));

await browser.close();
fs.writeFileSync(`${OUT}/verify.log`, `${log.join('\n')}\n`);
console.log(`\n${log.filter((line) => line.startsWith('ok')).length} passed, ${failures.length} failed`);
if (failures.length) {
  console.log(failures.join('\n'));
  process.exit(1);
}
