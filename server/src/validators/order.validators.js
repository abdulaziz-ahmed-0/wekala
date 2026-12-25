const { body } = require('express-validator');
const { ORDER_STATUSES } = require('../models/Order');
const egypt = require('../data/egypt');

const createOrderRules = [
  // A cart bigger than this is not a shopper, and every line costs a database update.
  body('items').isArray({ min: 1, max: 50 }).withMessage('Your cart is empty'),
  body('items.*.productId').isMongoId().withMessage('Unknown product'),
  body('items.*.quantity').isInt({ min: 1, max: 20 }).withMessage('Quantity must be between 1 and 20'),
  body('shippingAddress.fullName').trim().isLength({ min: 3 }).withMessage('Enter the full name'),
  body('shippingAddress.phone').trim().isLength({ min: 8 }).withMessage('Enter a phone number'),
  body('shippingAddress.street').trim().isLength({ min: 5 }).withMessage('Enter the street address'),
  // A new address carries the two codes the pickers use, and the names are optional: the
  // order takes them from the list. A saved address from before the lists existed has only
  // the names, so they are required whenever there is no code.
  body('shippingAddress.governorateCode').optional({ values: 'falsy' }).isString().trim(),
  body('shippingAddress.cityCode').optional({ values: 'falsy' }).isString().trim(),
  body('shippingAddress.city')
    .if((value, { req }) => !(req.body.shippingAddress && req.body.shippingAddress.cityCode))
    .trim()
    .isLength({ min: 2 })
    .withMessage('Enter the city'),
  body('shippingAddress.governorate')
    .if((value, { req }) => !(req.body.shippingAddress && req.body.shippingAddress.governorateCode))
    .trim()
    .isLength({ min: 2 })
    .withMessage('Enter the governorate'),
  // Both codes or neither: a city from another governorate is refused here as well as in
  // the address book, so an order cannot record a pair that does not exist.
  body('shippingAddress').custom((address) => {
    const governorateCode = address && address.governorateCode;
    const cityCode = address && address.cityCode;
    if (!governorateCode && !cityCode) return true;
    if (!governorateCode || !cityCode) throw new Error('Choose the governorate and the city');
    if (!egypt.resolve(governorateCode, cityCode)) throw new Error('That city is not in the governorate you chose');
    return true;
  }),
  body('payment.method').isIn(['card', 'cod']).withMessage('Choose a payment method'),
  body('payment.cardNumber')
    .if((value, { req }) => req.body.payment && req.body.payment.method === 'card')
    .matches(/^[0-9 ]{13,23}$/).withMessage('Enter a valid card number'),
  body('payment.cardName')
    .if((value, { req }) => req.body.payment && req.body.payment.method === 'card')
    .trim().isLength({ min: 3 }).withMessage('Enter the name on the card'),
  body('payment.expiry')
    .if((value, { req }) => req.body.payment && req.body.payment.method === 'card')
    .matches(/^(0[1-9]|1[0-2])\/\d{2}$/).withMessage('Expiry must look like MM/YY'),
  body('payment.cvv')
    .if((value, { req }) => req.body.payment && req.body.payment.method === 'card')
    .matches(/^\d{3,4}$/).withMessage('CVV must be 3 or 4 digits'),
];

const statusRules = [body('status').isIn(ORDER_STATUSES).withMessage('Unknown status')];

module.exports = { createOrderRules, statusRules };
