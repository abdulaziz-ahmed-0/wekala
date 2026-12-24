const express = require('express');
const controller = require('../controllers/product.controller');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { reviewRules } = require('../validators/product.validators');

const router = express.Router();

router.get('/', controller.list);
router.get('/:slug', controller.detail);
router.get('/:slug/reviews', controller.reviews);
router.post('/:slug/reviews', requireAuth, reviewRules, validate, controller.createReview);

module.exports = router;
