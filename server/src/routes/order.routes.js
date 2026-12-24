const express = require('express');
const controller = require('../controllers/order.controller');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { requireCardPayments } = require('../middleware/payments');
const { createOrderRules } = require('../validators/order.validators');

const router = express.Router();

router.use(requireAuth);
router.post('/', requireCardPayments, createOrderRules, validate, controller.create);
router.get('/', controller.mine);
router.get('/:id', controller.byId);
router.post('/:id/cancel', controller.cancel);

module.exports = router;
