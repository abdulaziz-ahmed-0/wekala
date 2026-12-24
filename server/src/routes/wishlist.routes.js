const express = require('express');
const controller = require('../controllers/wishlist.controller');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);
router.get('/', controller.list);
router.post('/:productId', controller.add);
router.delete('/:productId', controller.remove);

module.exports = router;
