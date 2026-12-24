const { body } = require('express-validator');
const { ORDER_STATUSES } = require('../models/Order');

const createOrderRules = [
  // A cart bigger than this is not a shopper, and every line costs a database update.
  body('items').isArray({ min: 1, max: 50 }).withMessage('Your cart is empty'),
  body('items.*.productId').isMongoId().withMessage('Unknown product'),
  body('items.*.quantity').isInt({ min: 1, max: 20 }).withMessage('Quantity must be between 1 and 20'),
  body('shippingAddress.fullName').trim().isLength({ min: 3 }).withMessage('Enter the full name'),
  body('shippingAddress.phone').trim().isLength({ min: 8 }).withMessage('Enter a phone number'),
  body('shippingAddress.street').trim().isLength({ min: 5 }).withMessage('Enter the street address'),
  body('shippingAddress.city').trim().isLength({ min: 2 }).withMessage('Enter the city'),
  body('shippingAddress.governorate').trim().isLength({ min: 2 }).withMessage('Enter the governorate'),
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
