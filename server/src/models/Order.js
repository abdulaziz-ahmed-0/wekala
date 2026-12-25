const mongoose = require('mongoose');

const ORDER_STATUSES = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'];

const orderItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    name: { en: String, ar: String },
    slug: String,
    image: String,
    price: { type: Number, required: true },
    quantity: { type: Number, required: true, min: 1 },
    lineTotal: { type: Number, required: true },
  },
  { _id: false }
);

const addressSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    street: { type: String, required: true, trim: true },
    // The codes let the order show its destination in the reader's language; an order
    // placed from an address saved before the lists existed has the names only.
    governorateCode: { type: String, trim: true },
    cityCode: { type: String, trim: true },
    city: { type: String, required: true, trim: true },
    governorate: { type: String, required: true, trim: true },
    notes: { type: String, trim: true },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema({
  orderNumber: { type: String, required: true, unique: true, index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  items: { type: [orderItemSchema], validate: (v) => v.length > 0 },
  subtotal: { type: Number, required: true },
  shipping: { type: Number, required: true },
  total: { type: Number, required: true },
  status: { type: String, enum: ORDER_STATUSES, default: 'pending', index: true },
  // Set once the stock has been put back, so a cancel can never restore it twice.
  stockReturned: { type: Boolean, default: false },
  payment: {
    method: { type: String, enum: ['card', 'cod'], required: true },
    status: { type: String, enum: ['paid', 'unpaid', 'refunded'], default: 'unpaid' },
    last4: String,
    paidAt: Date,
  },
  shippingAddress: { type: addressSchema, required: true },
  // Set when the client sent an Idempotency-Key, so a double submit cannot become two
  // orders (and two stock movements). Unique per account.
  idempotencyKey: { type: String, default: undefined },
  timeline: [{ status: String, at: { type: Date, default: Date.now }, note: String }],
  createdAt: { type: Date, default: Date.now },
});

orderSchema.index(
  { user: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

module.exports = mongoose.model('Order', orderSchema);
module.exports.ORDER_STATUSES = ORDER_STATUSES;
