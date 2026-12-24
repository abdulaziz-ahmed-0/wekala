const express = require('express');
const productController = require('../controllers/product.controller');
const configController = require('../controllers/config.controller');

const router = express.Router();

router.get('/health', (req, res) => res.json({ ok: true, service: 'wekala-api', time: new Date().toISOString() }));

router.get('/shops', productController.shops);
router.get('/config', configController.show);
router.use('/auth', require('./auth.routes'));
router.use('/products', require('./product.routes'));
router.use('/orders', require('./order.routes'));
router.use('/wishlist', require('./wishlist.routes'));
router.use('/addresses', require('./address.routes'));
router.use('/admin', require('./admin.routes'));

module.exports = router;
