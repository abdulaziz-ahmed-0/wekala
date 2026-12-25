const { body, param } = require('express-validator');
const egypt = require('../data/egypt');

/** How many addresses one account may keep. The storefront says the same number. */
const MAX_ADDRESSES = 10;

// Digits, spaces, dashes and a leading plus: enough for 01012345678 and +20 101 234 5678
// without pretending to know every country's numbering plan.
const PHONE_PATTERN = /^\+?[0-9][0-9\s-]{6,19}$/;

/**
 * The governorate and the city are picked from the lists, not typed: the request carries
 * the two codes, and the city only counts when it is one of the governorate's own. A pair
 * that does not belong together is refused here, so no address can be saved with a city
 * from another governorate, whatever the storefront sends.
 */
const governorateRule = body('governorateCode')
  .isString()
  .withMessage('Choose the governorate')
  .bail()
  .trim()
  .custom((code) => Boolean(egypt.governorate(code)))
  .withMessage('Choose the governorate');

const cityRule = body('cityCode')
  .isString()
  .withMessage('Choose the city')
  .bail()
  .trim()
  .custom((code, { req }) => Boolean(egypt.resolve(req.body.governorateCode, code)))
  .withMessage('Choose a city in the governorate you picked');

/**
 * A complete address, used for both create and update: the storefront always sends every
 * field, so a partial update would only leave the stored address half replaced.
 */
const addressRules = [
  body('label')
    .optional({ values: 'falsy' })
    .isString()
    .withMessage('The label must be text')
    .bail()
    .trim()
    .isLength({ max: 30 })
    .withMessage('Keep the label to 30 characters'),
  body('fullName').isString().withMessage('Enter the full name').trim().isLength({ min: 3, max: 80 }).withMessage('Enter the full name'),
  body('phone').isString().withMessage('Enter a phone number').trim().matches(PHONE_PATTERN).withMessage('Enter a phone number'),
  body('street')
    .isString()
    .withMessage('Enter the street address')
    .bail()
    .trim()
    .isLength({ min: 5, max: 120 })
    .withMessage('Enter the street address'),
  governorateRule,
  cityRule,
  body('notes')
    .optional({ values: 'falsy' })
    .isString()
    .withMessage('The note must be text')
    .bail()
    .trim()
    .isLength({ max: 200 })
    .withMessage('Keep the note to 200 characters'),
  body('isDefault').optional().isBoolean().withMessage('isDefault must be true or false').toBoolean(),
];

const addressIdRule = param('addressId').isMongoId().withMessage('Unknown address');

module.exports = { addressRules, addressIdRule, MAX_ADDRESSES };
