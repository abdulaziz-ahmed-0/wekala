const express = require('express');
const controller = require('../controllers/address.controller');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { addressRules, addressIdRule } = require('../validators/address.validators');

const router = express.Router();

// A delivery address belongs to one account, so every route here needs that account.
router.use(requireAuth);
router.get('/', controller.list);
router.post('/', addressRules, validate, controller.create);
router.patch('/:addressId', addressIdRule, addressRules, validate, controller.update);
router.delete('/:addressId', addressIdRule, validate, controller.remove);
router.post('/:addressId/default', addressIdRule, validate, controller.setDefault);

module.exports = router;
