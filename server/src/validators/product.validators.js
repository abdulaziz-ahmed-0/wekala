const { body, param } = require('express-validator');
const { SHOP_SLUGS, ALL_TYPES, typeBelongsToShop } = require('../config/shops');

const reviewRules = [
  param('slug').isSlug().withMessage('Unknown product'),
  body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
  body('body').trim().isLength({ min: 4, max: 1200 }).withMessage('Write at least a few words'),
];

const shopRules = [
  body('shop').isIn(SHOP_SLUGS).withMessage('Pick a shop'),
  body('type')
    .isIn(ALL_TYPES)
    .withMessage('Pick a product type')
    .bail()
    .custom((type, { req }) => {
      if (!typeBelongsToShop(req.body.shop, type)) {
        throw new Error('That type is not sold in this shop');
      }
      return true;
    }),
];

const productPayloadRules = [
  body('name.en').trim().isLength({ min: 2, max: 120 }).withMessage('English name is required'),
  body('name.ar').trim().isLength({ min: 2, max: 120 }).withMessage('Arabic name is required'),
  body('description.en').trim().isLength({ min: 10 }).withMessage('English description is required'),
  body('description.ar').trim().isLength({ min: 10 }).withMessage('Arabic description is required'),
  ...shopRules,
  body('brand').trim().notEmpty().withMessage('Brand is required'),
  body('price').isFloat({ min: 0, max: 1000000 }).withMessage('Price must be a number'),
  body('compareAtPrice').optional({ values: 'falsy' }).isFloat({ min: 0, max: 1000000 }).withMessage('Compare-at price must be a number'),
  body('stock').isInt({ min: 0, max: 100000 }).withMessage('Stock must be a whole number'),
  body('images').optional().isArray().withMessage('Photos must be a list'),
  body('images.*').optional().isString().trim().notEmpty().withMessage('Each photo needs a path'),
  body().custom((value, { req }) => {
    const gallery = Array.isArray(req.body.images) ? req.body.images.filter(Boolean) : [];
    if (!gallery.length && !req.body.image) throw new Error('Upload at least one product photo');
    return true;
  }),
];

// Editing sends only what changed, so every field is optional; shop/type are checked as a pair.
const productUpdateRules = [
  body('name.en').optional().trim().isLength({ min: 2, max: 120 }),
  body('name.ar').optional().trim().isLength({ min: 2, max: 120 }),
  body('description.en').optional().trim().isLength({ min: 10 }),
  body('description.ar').optional().trim().isLength({ min: 10 }),
  body('shop').optional().isIn(SHOP_SLUGS).withMessage('Pick a shop'),
  body('type').optional().isIn(ALL_TYPES).withMessage('Pick a product type'),
  body('brand').optional().trim().notEmpty(),
  body('price').optional().isFloat({ min: 0, max: 1000000 }).withMessage('Price must be a number'),
  body('compareAtPrice').optional({ values: 'falsy' }).isFloat({ min: 0, max: 1000000 }).withMessage('Compare-at price must be a number'),
  body('stock').optional().isInt({ min: 0, max: 100000 }).withMessage('Stock must be a whole number'),
  body('images').optional().isArray({ min: 1 }).withMessage('Keep at least one photo'),
  body('images.*').optional().isString().trim().notEmpty(),
];

module.exports = { reviewRules, productPayloadRules, productUpdateRules };
