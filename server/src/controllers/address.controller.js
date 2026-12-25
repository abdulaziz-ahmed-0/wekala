const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const egypt = require('../data/egypt');
const { MAX_ADDRESSES } = require('../validators/address.validators');

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * The address fields a client may set. isDefault is handled separately.
 *
 * The governorate and the city come in as the two codes the pickers use, and the names
 * are taken from the list rather than from the request: whatever a client sends as text,
 * the stored address says what the code says, so a city cannot be relabelled.
 */
function readAddress(body) {
  const place = egypt.resolve(text(body.governorateCode), text(body.cityCode));
  return {
    label: text(body.label) || 'Home',
    fullName: text(body.fullName),
    phone: text(body.phone),
    street: text(body.street),
    governorateCode: text(body.governorateCode),
    cityCode: text(body.cityCode),
    governorate: place ? place.governorate.en : '',
    city: place ? place.city.en : '',
    notes: text(body.notes),
  };
}

/** Exactly one address carries the default flag, so the checkout has one to preselect. */
function markDefault(addresses, chosenId) {
  addresses.forEach((entry) => {
    entry.isDefault = String(entry._id) === String(chosenId);
  });
}

function serialize(addresses) {
  return addresses.map((entry) => ({
    _id: entry._id,
    label: entry.label || 'Home',
    fullName: entry.fullName || '',
    phone: entry.phone || '',
    street: entry.street || '',
    // The codes drive the storefront's translation; the names are the fallback for an
    // address saved before the governorate list existed.
    governorateCode: entry.governorateCode || '',
    cityCode: entry.cityCode || '',
    city: entry.city || '',
    governorate: entry.governorate || '',
    notes: entry.notes || '',
    isDefault: Boolean(entry.isDefault),
  }));
}

/**
 * Addresses saved before this feature existed have no default flag. Rather than leave the
 * checkout with nothing to preselect, the first one is promoted the first time the book is read.
 */
async function healDefault(user) {
  if (user.addresses.length === 0) return;
  if (user.addresses.some((entry) => entry.isDefault)) return;
  markDefault(user.addresses, user.addresses[0]._id);
  await user.save();
}

function findAddress(user, addressId) {
  const address = user.addresses.id(addressId);
  if (!address) throw ApiError.notFound('Address not found');
  return address;
}

const list = asyncHandler(async (req, res) => {
  await healDefault(req.user);
  res.json({ items: serialize(req.user.addresses) });
});

const create = asyncHandler(async (req, res) => {
  if (req.user.addresses.length >= MAX_ADDRESSES) {
    throw ApiError.badRequest(`You can save up to ${MAX_ADDRESSES} addresses. Delete one to add another.`);
  }

  const address = req.user.addresses.create(readAddress(req.body));
  req.user.addresses.push(address);
  // The first address is the default whatever the client asked for: an account with
  // addresses but no default is a checkout with nothing to preselect.
  if (req.user.addresses.length === 1 || req.body.isDefault === true) {
    markDefault(req.user.addresses, address._id);
  }
  await req.user.save();

  res.status(201).json({ items: serialize(req.user.addresses) });
});

const update = asyncHandler(async (req, res) => {
  const address = findAddress(req.user, req.params.addressId);
  Object.assign(address, readAddress(req.body));
  if (req.body.isDefault === true) markDefault(req.user.addresses, address._id);
  await req.user.save();

  res.json({ items: serialize(req.user.addresses) });
});

const remove = asyncHandler(async (req, res) => {
  const address = findAddress(req.user, req.params.addressId);
  const wasDefault = Boolean(address.isDefault);
  req.user.addresses.pull(address._id);
  // Deleting the default hands the flag to the next address, so the book always has one.
  if (wasDefault && req.user.addresses.length > 0) markDefault(req.user.addresses, req.user.addresses[0]._id);
  await req.user.save();

  res.json({ items: serialize(req.user.addresses) });
});

const setDefault = asyncHandler(async (req, res) => {
  const address = findAddress(req.user, req.params.addressId);
  markDefault(req.user.addresses, address._id);
  await req.user.save();

  res.json({ items: serialize(req.user.addresses) });
});

module.exports = { list, create, update, remove, setDefault, MAX_ADDRESSES };
