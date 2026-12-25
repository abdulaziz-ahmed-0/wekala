const Order = require('../models/Order');
const Product = require('../models/Product');
const Counter = require('../models/Counter');
const ApiError = require('../utils/ApiError');
const env = require('../config/env');
const { round, shippingFor } = require('../utils/money');
const { CARD_DISABLED_MESSAGE, NO_PROVIDER_MESSAGE } = require('./payments');
const egypt = require('../data/egypt');

async function nextOrderNumber() {
  const year = new Date().getFullYear();
  const prefix = `WK-${year}-`;

  // If the counters collection was lost (a partial restore, a cleared database) the
  // sequence would restart at one and collide with orders that already exist. Seed it
  // from the highest number already issued this year before handing out the next one.
  const counter = await Counter.findById('order');
  if (!counter) {
    const last = await Order.findOne({ orderNumber: new RegExp(`^${prefix}\\d+$`) })
      .sort({ orderNumber: -1 })
      .select('orderNumber')
      .lean();
    const highest = last ? Number(String(last.orderNumber).slice(prefix.length)) || 0 : 0;
    await Counter.updateOne({ _id: 'order' }, { $max: { seq: highest } }, { upsert: true });
  }

  const seq = await Counter.next('order');
  return `${prefix}${String(seq).padStart(5, '0')}`;
}

/**
 * Creates the order document, taking the next order number.
 *
 * If the counters collection is ever lost (a partial restore, a cleared database)
 * the sequence restarts at one and the first numbers are already taken. Rather than
 * fail every order with a duplicate-key error, take the next number and try again.
 */
async function createWithOrderNumber(payload, attempts = 4) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await Order.create({ ...payload, orderNumber: await nextOrderNumber() });
    } catch (err) {
      const numberTaken = err && err.code === 11000 && err.keyPattern && err.keyPattern.orderNumber;
      if (!numberTaken || attempt === attempts) throw err;
    }
  }
  return undefined;
}

/**
 * Creates an order from a list of { productId, quantity }.
 * Prices, stock and totals are always taken from the database, never from the client.
 *
 * `idempotencyKey` is optional: when the client sends one, a repeat of the same request
 * (a double click, a retried fetch) returns the order it already created instead of
 * charging the stock a second time.
 */
async function createOrder(user, { items, shippingAddress, payment }, { idempotencyKey } = {}) {
  if (!Array.isArray(items) || items.length === 0) {
    throw ApiError.badRequest('Your cart is empty');
  }

  if (idempotencyKey) {
    const previous = await Order.findOne({ user: user._id, idempotencyKey });
    if (previous) return { order: previous, replayed: true };
  }

  // Online card payment is off for launch: cash on delivery only. Checked here as well
  // as in the route, so any other caller of createOrder gets the same answer.
  if (payment.method === 'card') {
    if (!env.cardPaymentsEnabled) throw ApiError.badRequest(CARD_DISABLED_MESSAGE);
    // The switch is on but no gateway is wired up. Without one, "paid" would be a word
    // the shop writes for itself, so the order is refused instead of faked.
    if (!env.paymentsProvider) throw ApiError.unavailable(NO_PROVIDER_MESSAGE);
  }

  const ids = [...new Set(items.map((i) => String(i.productId)))];
  const products = await Product.find({ _id: { $in: ids }, isActive: true });
  const byId = new Map(products.map((p) => [String(p._id), p]));

  const lines = [];
  for (const item of items) {
    const product = byId.get(String(item.productId));
    const quantity = Math.max(1, Number(item.quantity) || 1);
    if (!product) throw ApiError.badRequest('One of the products is no longer available');
    if (product.stock < quantity) {
      throw ApiError.badRequest(`Only ${product.stock} left of ${product.name.en}`, [
        { field: 'items', message: `${product.slug}: ${product.stock} in stock` },
      ]);
    }
    lines.push({
      product: product._id,
      name: { en: product.name.en, ar: product.name.ar },
      slug: product.slug,
      image: product.image,
      price: product.price,
      quantity,
      lineTotal: round(product.price * quantity),
    });
  }

  const subtotal = round(lines.reduce((sum, l) => sum + l.lineTotal, 0));
  const shipping = shippingFor(subtotal);
  const total = round(subtotal + shipping);

  const paymentInfo = { method: payment.method, status: 'unpaid' };
  if (payment.method === 'card') {
    // The mock provider: no money moves, and the order says so.
    paymentInfo.status = 'paid';
    paymentInfo.provider = 'mock';
    paymentInfo.last4 = String(payment.cardNumber).replace(/\D/g, '').slice(-4);
    paymentInfo.paidAt = new Date();
  }

  // Take the stock before the order exists, one conditional update per line, so two
  // shoppers cannot buy the same last item. Anything already taken is put back on failure.
  const taken = [];
  try {
    for (const line of lines) {
      const updated = await Product.findOneAndUpdate(
        { _id: line.product, stock: { $gte: line.quantity } },
        { $inc: { stock: -line.quantity, sold: line.quantity } },
        { new: true }
      );
      if (!updated) throw ApiError.conflict('Someone else bought the last of these while you were checking out');
      taken.push(line);
    }

    const order = await createWithOrderNumber({
      user: user._id,
      items: lines,
      subtotal,
      shipping,
      total,
      status: 'pending',
      payment: paymentInfo,
      // The names are written from the two codes, so the snapshot says where the parcel
      // goes even if the list is corrected later. An address saved before the lists
      // existed keeps the names it was saved with.
      shippingAddress: egypt.withNames(shippingAddress),
      ...(idempotencyKey ? { idempotencyKey } : {}),
      timeline: [{ status: 'pending', at: new Date(), note: 'Order placed' }],
    });

    return { order, replayed: false };
  } catch (err) {
    await Promise.all(
      taken.map((line) => Product.updateOne({ _id: line.product }, { $inc: { stock: line.quantity, sold: -line.quantity } }))
    );
    // Two requests with the same key raced: the loser finds the winner's order and
    // answers with it, so the customer sees one order, not an error.
    if (idempotencyKey && err && err.code === 11000) {
      const winner = await Order.findOne({ user: user._id, idempotencyKey });
      if (winner) return { order: winner, replayed: true };
    }
    throw err;
  }
}

async function putStockBack(order) {
  await Promise.all(
    order.items.map((line) => Product.updateOne({ _id: line.product }, { $inc: { stock: line.quantity, sold: -line.quantity } }))
  );
}

const CANCELLABLE = ['pending', 'confirmed'];
const STATUS_RANK = { pending: 0, confirmed: 1, shipped: 2, delivered: 3 };

/**
 * Cancels an order and puts its stock back exactly once.
 *
 * The status change is a single conditional update, so two cancels racing each other
 * cannot both win and add the stock twice; the loser gets a clear conflict instead.
 */
async function cancelOrder(order, actor) {
  if (order.status === 'cancelled') throw ApiError.badRequest('This order is already cancelled');
  if (!CANCELLABLE.includes(order.status)) {
    throw ApiError.badRequest('Orders that have shipped cannot be cancelled');
  }
  if (actor && actor.role !== 'admin' && String(order.user._id || order.user) !== String(actor._id)) {
    throw ApiError.forbidden();
  }

  const claimed = await Order.findOneAndUpdate(
    { _id: order._id, status: { $in: CANCELLABLE } },
    {
      $set: {
        status: 'cancelled',
        ...(order.payment && order.payment.status === 'paid' ? { 'payment.status': 'refunded' } : {}),
      },
      $push: { timeline: { status: 'cancelled', at: new Date(), note: 'Order cancelled' } },
    },
    { new: true }
  );
  if (!claimed) throw ApiError.badRequest('This order is already cancelled');

  await putStockBack(claimed);
  await Order.updateOne({ _id: claimed._id }, { $set: { stockReturned: true } });
  return Order.findById(claimed._id);
}

async function setStatus(order, status, note) {
  if (!Order.ORDER_STATUSES.includes(status)) throw ApiError.badRequest('Unknown status');
  if (order.status === status) return order;
  if (order.status === 'cancelled') throw ApiError.badRequest('A cancelled order cannot change status');

  if (status === 'cancelled') return cancelOrder(order, { role: 'admin' });

  // Statuses only move forward: a delivered order cannot go back to pending.
  if (STATUS_RANK[status] < STATUS_RANK[order.status]) {
    throw ApiError.badRequest(`An order that is ${order.status} cannot go back to ${status}`);
  }

  const updated = await Order.findOneAndUpdate(
    { _id: order._id, status: order.status },
    {
      $set: {
        status,
        ...(status === 'delivered' && order.payment.method === 'cod' ? { 'payment.status': 'paid', 'payment.paidAt': new Date() } : {}),
      },
      $push: { timeline: { status, at: new Date(), note } },
    },
    { new: true }
  );
  if (!updated) throw ApiError.conflict('That order changed while you were updating it, reload and try again');
  return updated;
}

module.exports = { createOrder, cancelOrder, setStatus, nextOrderNumber, createWithOrderNumber };
