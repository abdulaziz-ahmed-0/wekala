const { body } = require('express-validator');

const MAX_PASSWORD_BYTES = 72;

/** bcrypt silently ignores anything past 72 bytes, so a longer password is refused. */
function fitsBcrypt(value) {
  return Buffer.byteLength(String(value || ''), 'utf8') <= MAX_PASSWORD_BYTES;
}

const passwordRule = (field, label) =>
  body(field)
    .isString()
    .withMessage(`${label} must be text`)
    .bail()
    .isLength({ min: 8 })
    .withMessage(`${label} must be at least 8 characters`)
    .bail()
    .custom(fitsBcrypt)
    .withMessage(`${label} must be at most 72 bytes (about 72 characters)`);

const registerRules = [
  body('name').isString().trim().isLength({ min: 2, max: 80 }).withMessage('Name must be 2 to 80 characters'),
  body('email').isString().trim().isEmail().withMessage('Enter a valid email').normalizeEmail(),
  passwordRule('password', 'Password'),
  body('phone').optional({ values: 'falsy' }).isString().trim().isLength({ max: 30 }),
];

const loginRules = [
  body('email').isString().trim().isEmail().withMessage('Enter a valid email'),
  body('password').isString().notEmpty().withMessage('Enter your password'),
];

const changePasswordRules = [
  body('currentPassword').isString().notEmpty().withMessage('Enter your current password'),
  passwordRule('newPassword', 'New password'),
];

const updateMeRules = [
  body('name').optional().isString().trim().isLength({ min: 2, max: 80 }),
  body('phone').optional({ values: 'null' }).isString().trim().isLength({ max: 30 }),
];

module.exports = { registerRules, loginRules, changePasswordRules, updateMeRules };
