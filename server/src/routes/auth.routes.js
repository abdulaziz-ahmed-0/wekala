const express = require('express');
const controller = require('../controllers/auth.controller');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { registerRules, loginRules, changePasswordRules, updateMeRules } = require('../validators/auth.validators');

const router = express.Router();

router.post('/register', registerRules, validate, controller.register);
router.post('/login', loginRules, validate, controller.login);
router.get('/me', requireAuth, controller.me);
router.patch('/me', requireAuth, updateMeRules, validate, controller.updateMe);
router.patch('/password', requireAuth, changePasswordRules, validate, controller.changePassword);
router.post('/logout', requireAuth, controller.logout);

module.exports = router;
