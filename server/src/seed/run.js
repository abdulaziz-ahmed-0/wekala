/* Seeds the database with the two shops' catalogues, a few accounts and sample orders. */
const { connect, disconnect } = require('../config/db');
const Product = require('../models/Product');
const User = require('../models/User');
const Review = require('../models/Review');
const Order = require('../models/Order');
const Counter = require('../models/Counter');
const products = require('./products');
const { shippingFor, round } = require('../utils/money');
const { typeBelongsToShop } = require('../config/shops');

const ADMIN_NAME = 'Wekala Admin';

// One saved address per customer, so the checkout opens with something to pick and a fresh
// database carries a real example of the governorate and city codes.
const SEED_ADDRESSES = [
  null, // the admin account keeps an empty book
  {
    label: 'Home',
    fullName: 'Sara Hassan',
    phone: '0100 123 4567',
    street: '12 El Mansour Street, Apt 4',
    governorateCode: 'EG12',
    cityCode: 'EG1202',
    governorate: 'Dakahlia',
    city: 'Mansoura',
    notes: 'Third floor, next to the pharmacy',
    isDefault: true,
  },
  {
    label: 'Work',
    fullName: 'Omar Fathy',
    phone: '0111 987 6543',
    street: '5 El Geish Road',
    governorateCode: 'EG02',
    cityCode: 'EG0201',
    governorate: 'Alexandria',
    city: 'El Montazah',
    notes: '',
    isDefault: true,
  },
];

// The development admin. It is only a fallback: the email and password below are in the
// repo, so a shop that anyone can reach must not be seeded with them.
const DEMO_ADMIN = { name: ADMIN_NAME, email: 'admin@wekala.store', password: 'Admin12345', role: 'admin' };

const CUSTOMERS = [
  { name: 'Sara Hassan', email: 'sara@example.com', password: 'Customer123', role: 'customer' },
  { name: 'Omar Fathy', email: 'omar@example.com', password: 'Customer123', role: 'customer' },
];

/**
 * The admin account for this run. ADMIN_EMAIL and ADMIN_PASSWORD win whenever they are
 * set; with neither set, development falls back to the demo admin and production stops,
 * because a deployed shop would otherwise get the account whose password is in this file.
 */
function adminAccount() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';

  if (!email && !password) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'ADMIN_EMAIL and ADMIN_PASSWORD must be set when seeding a production database: ' +
          'the seed will not create the demo admin account on a deployed shop.'
      );
    }
    return { account: DEMO_ADMIN, fromEnv: false };
  }

  if (!email || !password) {
    throw new Error('Set both ADMIN_EMAIL and ADMIN_PASSWORD, or neither one (development then uses the demo admin).');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error(`ADMIN_EMAIL "${email}" is not a valid email address.`);
  }
  if (password.length < 10) {
    throw new Error('ADMIN_PASSWORD must be at least 10 characters.');
  }

  return { account: { name: ADMIN_NAME, email, password, role: 'admin' }, fromEnv: true };
}

const REVIEWS = [
  { slug: 'heavyweight-tee-black', who: 1, rating: 5, body: 'Fabric is heavier than I expected in a good way. Washed it three times, no shrink and the collar is still tight.' },
  { slug: 'heavyweight-tee-black', who: 2, rating: 4, body: 'Good tee, the fit is a little boxy. I went down one size and it sits right.' },
  { slug: 'oxford-shirt', who: 2, rating: 5, body: 'Wore it to a wedding and to work in the same week. The collar rolls nicely and it does not need ironing if you hang it wet.' },
  { slug: 'canvas-chore-jacket', who: 1, rating: 5, body: 'Stiff at first and now it fits like it was made for me. Pockets are properly deep.' },
  { slug: 'selvedge-straight-jeans', who: 2, rating: 4, body: 'Rigid on day one, exactly as promised. Two months in the fades are starting to show at the knees.' },
  { slug: 'merino-crew-sweater', who: 1, rating: 5, body: 'Thin enough to wear under a jacket and warm enough for a cold night on the corniche.' },
  { slug: 'velocity-runner', who: 2, rating: 5, body: 'Ran 12 km in them straight out of the box, no blisters. The rocker really does push you forward.' },
  { slug: 'velocity-runner', who: 1, rating: 4, body: 'Comfortable and light. The laces are a bit short for a wide foot.' },
  { slug: 'court-classic', who: 2, rating: 5, body: 'Clean leather, no logos shouting. I wear them with jeans and with a suit.' },
  { slug: 'studio-trainer', who: 1, rating: 4, body: 'Colour is brighter in person than in the photos. Comfortable on a long walk.' },
  { slug: 'terra-trail', who: 2, rating: 5, body: 'Took them on sand and rock outside the city. Grip is serious and the sand shakes right out.' },
];

async function run() {
  const { account: admin, fromEnv: adminFromEnv } = adminAccount();
  const people = [admin, ...CUSTOMERS];

  await connect();
  console.log('[seed] connected');

  const bad = products.filter((product) => !typeBelongsToShop(product.shop, product.type));
  if (bad.length) throw new Error(`Products with a type outside their shop: ${bad.map((p) => p.slug).join(', ')}`);

  await Promise.all([
    Product.deleteMany({}),
    User.deleteMany({}),
    Review.deleteMany({}),
    Order.deleteMany({}),
    Counter.deleteMany({}),
  ]);

  const users = [];
  for (const [index, person] of people.entries()) {
    const saved = SEED_ADDRESSES[index];
    const user = new User({
      name: person.name,
      email: person.email,
      role: person.role,
      ...(saved ? { addresses: [saved] } : {}),
    });
    await user.setPassword(person.password);
    await user.save();
    users.push(user);
  }
  console.log(`[seed] ${users.length} accounts`);

  const now = Date.now();
  const docs = products.map((p, index) => ({
    ...p,
    // spread the catalogue over the last few weeks so "newest" sorting means something
    createdAt: new Date(now - index * 36 * 60 * 60 * 1000),
    sold: 3 + ((index * 7) % 23),
  }));
  const inserted = await Product.insertMany(docs);
  const perShop = inserted.reduce((acc, p) => ({ ...acc, [p.shop]: (acc[p.shop] || 0) + 1 }), {});
  console.log(`[seed] ${inserted.length} products`, perShop);

  const bySlug = new Map(inserted.map((p) => [p.slug, p]));
  for (const review of REVIEWS) {
    const product = bySlug.get(review.slug);
    if (!product) continue;
    const user = users[review.who];
    await Review.create({
      product: product._id,
      user: user._id,
      authorName: user.name,
      rating: review.rating,
      body: review.body,
      createdAt: new Date(now - Math.random() * 20 * 24 * 60 * 60 * 1000),
    });
  }
  for (const product of inserted) {
    await Review.syncProductRating(product._id);
  }
  console.log(`[seed] ${REVIEWS.length} reviews`);

  // A few orders so the admin dashboard and the account page are not empty on day one.
  const sampleOrders = [
    { who: 1, status: 'delivered', days: 9, items: [['heavyweight-tee-black', 2], ['court-classic', 1]] },
    { who: 2, status: 'shipped', days: 3, items: [['velocity-runner', 1]] },
    { who: 1, status: 'pending', days: 0, items: [['selvedge-straight-jeans', 1], ['loopback-sweatshirt', 1]] },
  ];

  let seq = 0;
  for (const order of sampleOrders) {
    const lines = order.items.map(([slug, quantity]) => {
      const product = bySlug.get(slug);
      return {
        product: product._id,
        name: { en: product.name.en, ar: product.name.ar },
        slug: product.slug,
        image: product.image,
        price: product.price,
        quantity,
        lineTotal: round(product.price * quantity),
      };
    });
    const subtotal = round(lines.reduce((sum, l) => sum + l.lineTotal, 0));
    const shipping = shippingFor(subtotal);
    seq += 1;
    const createdAt = new Date(now - order.days * 24 * 60 * 60 * 1000);
    await Order.create({
      orderNumber: `WK-${new Date().getFullYear()}-${String(seq).padStart(5, '0')}`,
      user: users[order.who]._id,
      items: lines,
      subtotal,
      shipping,
      total: round(subtotal + shipping),
      status: order.status,
      payment: { method: 'card', status: 'paid', last4: '4242', paidAt: createdAt },
      shippingAddress: {
        fullName: users[order.who].name,
        phone: '0100 000 0000',
        street: '12 El Mansour Street, Apt 4',
        governorateCode: 'EG12',
        cityCode: 'EG1202',
        city: 'Mansoura',
        governorate: 'Dakahlia',
        notes: '',
      },
      timeline: [{ status: 'pending', at: createdAt, note: 'Order placed' }, { status: order.status, at: createdAt, note: 'Seeded sample order' }],
      createdAt,
    });
  }
  await Counter.findOneAndUpdate({ _id: 'order' }, { seq }, { upsert: true });
  console.log(`[seed] ${sampleOrders.length} orders`);
  console.log('[seed] done');
  // Emails only. A password that reaches a log or a deploy transcript is a password
  // someone else has, so the seed never prints one.
  console.log('[seed] accounts created:');
  for (const user of users) console.log(`       ${user.role.padEnd(9)} ${user.email}`);
  console.log(
    `[seed] admin ${admin.email} ${adminFromEnv ? 'from ADMIN_EMAIL' : 'from the development default (set ADMIN_EMAIL and ADMIN_PASSWORD before seeding a deployed shop)'}`
  );

  await disconnect();
}

run().catch(async (err) => {
  console.error('[seed] failed:', err.message);
  await disconnect().catch(() => {});
  process.exit(1);
});
