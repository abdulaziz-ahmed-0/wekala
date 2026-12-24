const asyncHandler = require('../utils/asyncHandler');
const Order = require('../models/Order');
const ApiError = require('../utils/ApiError');
const orderService = require('../services/order.service');

const create = asyncHandler(async (req, res) => {
  // A key the browser sends once per checkout attempt. Repeating the request with the
  // same key returns the same order instead of creating a second one.
  const rawKey = req.get('Idempotency-Key') || req.body.idempotencyKey;
  let idempotencyKey;
  if (rawKey !== undefined && rawKey !== null && rawKey !== '') {
    if (typeof rawKey !== 'string' || rawKey.length > 100) {
      throw ApiError.badRequest('Idempotency-Key must be text of at most 100 characters');
    }
    idempotencyKey = rawKey;
  }
  const { order, replayed } = await orderService.createOrder(req.user, req.body, { idempotencyKey });
  res.status(replayed ? 200 : 201).json({ order, replayed });
});

const mine = asyncHandler(async (req, res) => {
  const items = await Order.find({ user: req.user._id }).sort({ createdAt: -1 });
  res.json({ items });
});

const byId = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  // Someone else's order answers exactly like a missing one, so ids cannot be probed.
  if (!order) throw ApiError.notFound('Order not found');
  const owner = String(order.user) === String(req.user._id);
  if (!owner && req.user.role !== 'admin') throw ApiError.notFound('Order not found');
  res.json({ order });
});

const cancel = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) throw ApiError.notFound('Order not found');
  const owner = String(order.user) === String(req.user._id);
  if (!owner && req.user.role !== 'admin') throw ApiError.notFound('Order not found');
  const updated = await orderService.cancelOrder(order, req.user);
  res.json({ order: updated });
});

module.exports = { create, mine, byId, cancel };
