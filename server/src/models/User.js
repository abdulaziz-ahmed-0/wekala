const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

// One saved delivery address. The id stays: the storefront edits and deletes an
// address by it, and exactly one of them is the default the checkout preselects.
const addressSchema = new mongoose.Schema(
  {
    label: { type: String, trim: true, maxlength: 30, default: 'Home' },
    fullName: { type: String, trim: true, maxlength: 80 },
    phone: { type: String, trim: true, maxlength: 20 },
    street: { type: String, trim: true, maxlength: 120 },
    // The governorate and the city the customer picked, by code, plus the English names
    // they stand for. An address saved before the lists existed has the names only.
    governorateCode: { type: String, trim: true, maxlength: 12 },
    cityCode: { type: String, trim: true, maxlength: 12 },
    city: { type: String, trim: true, maxlength: 60 },
    governorate: { type: String, trim: true, maxlength: 60 },
    notes: { type: String, trim: true, maxlength: 200 },
    isDefault: { type: Boolean, default: false },
  },
  { _id: true }
);

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['customer', 'admin'], default: 'customer', index: true },
  // Bumped whenever the password changes; every token carries the value it was minted with.
  tokenVersion: { type: Number, default: 0 },
  phone: { type: String, trim: true },
  addresses: [addressSchema],
  wishlist: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
  createdAt: { type: Date, default: Date.now },
});

userSchema.methods.setPassword = async function setPassword(plain) {
  this.passwordHash = await bcrypt.hash(plain, 10);
};

userSchema.methods.checkPassword = function checkPassword(plain) {
  if (!this.passwordHash) return Promise.resolve(false);
  return bcrypt.compare(plain, this.passwordHash);
};

userSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    role: this.role,
    phone: this.phone || '',
    addresses: this.addresses,
    wishlist: (this.wishlist || []).map(String),
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
