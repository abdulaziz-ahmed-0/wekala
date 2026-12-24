const bcrypt = require('bcryptjs');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { signToken } = require('../middleware/auth');

// A hash to compare against when the account does not exist, so a failed login costs
// the same time whether or not the email is registered.
const DECOY_HASH = bcrypt.hashSync('wekala-decoy-password', 10);

const MAX_PASSWORD_BYTES = 72;

function readString(value) {
  return typeof value === 'string' ? value : '';
}

function readEmail(value) {
  return readString(value).trim().toLowerCase();
}

function assertPasswordFits(password) {
  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    throw ApiError.unprocessable('Password is too long', [
      { field: 'password', message: `Use at most ${MAX_PASSWORD_BYTES} bytes (about 72 characters)` },
    ]);
  }
}

const register = asyncHandler(async (req, res) => {
  const name = readString(req.body.name);
  const email = readEmail(req.body.email);
  const password = readString(req.body.password);
  const phone = readString(req.body.phone);
  assertPasswordFits(password);

  const existing = await User.findOne({ email });
  if (existing) throw ApiError.conflict('An account with that email already exists');

  // Only these four fields are taken from the request: role, addresses and the
  // wishlist can never be set by whoever is signing up.
  const user = new User({ name, email, phone });
  await user.setPassword(password);
  await user.save();

  res.status(201).json({ token: signToken(user), user: user.toPublic() });
});

const login = asyncHandler(async (req, res) => {
  const email = readEmail(req.body.email);
  const password = readString(req.body.password);

  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user) {
    await bcrypt.compare(password, DECOY_HASH);
    throw ApiError.unauthorized('Email or password is not correct');
  }

  const ok = await user.checkPassword(password);
  if (!ok) throw ApiError.unauthorized('Email or password is not correct');

  res.json({ token: signToken(user), user: user.toPublic() });
});

const me = asyncHandler(async (req, res) => {
  res.json({ user: req.user.toPublic() });
});

const updateMe = asyncHandler(async (req, res) => {
  const { name, phone } = req.body;
  // role, email, passwordHash and the wishlist are not editable through this route.
  if (typeof name === 'string' && name.trim()) req.user.name = name.trim();
  if (phone !== undefined) req.user.phone = readString(phone);
  await req.user.save();
  res.json({ user: req.user.toPublic() });
});

const changePassword = asyncHandler(async (req, res) => {
  const currentPassword = readString(req.body.currentPassword);
  const newPassword = readString(req.body.newPassword);
  assertPasswordFits(newPassword);

  const user = await User.findById(req.user._id).select('+passwordHash');
  const ok = await user.checkPassword(currentPassword);
  if (!ok) throw ApiError.badRequest('Your current password is not correct');

  await user.setPassword(newPassword);
  // Every token minted before this moment stops working.
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  // The caller keeps working with a token minted against the new version.
  res.json({ ok: true, token: signToken(user) });
});

const logout = asyncHandler(async (req, res) => {
  // Tokens are not stored on the server, so the only way to retire one is to move the
  // counter it carries. That signs out every device on this account, which is the
  // trade-off of stateless tokens: a stolen token stops working the moment its owner
  // signs out.
  const user = await User.findById(req.user._id);
  if (user) {
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
  }
  res.json({ ok: true });
});

module.exports = { register, login, me, updateMe, changePassword, logout, MAX_PASSWORD_BYTES };
