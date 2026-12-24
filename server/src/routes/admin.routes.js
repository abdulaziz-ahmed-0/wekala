const express = require('express');
const controller = require('../controllers/admin.controller');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { uploadSingleImage } = require('../middleware/upload');
const { productPayloadRules, productUpdateRules } = require('../validators/product.validators');
const { statusRules } = require('../validators/order.validators');

const router = express.Router();

router.use(requireAuth, requireRole('admin'));

router.get('/stats', controller.stats);

router.post('/uploads', uploadSingleImage, controller.uploadImage);

router.get('/products', controller.listProducts);
router.post('/products', productPayloadRules, validate, controller.createProduct);
router.put('/products/:id', productUpdateRules, validate, controller.updateProduct);
router.delete('/products/:id', controller.deleteProduct);

router.get('/orders', controller.listOrders);
router.patch('/orders/:id/status', statusRules, validate, controller.updateOrderStatus);

module.exports = router;
