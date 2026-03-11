'use strict';

const router = require('express').Router();
const { body, validationResult } = require('express-validator');
const { authenticate } = require('../middleware/auth');

// All company routes require authentication
router.use(authenticate);

const profileValidation = [
  body('name').optional().isString().trim().isLength({ max: 200 }),
  body('email').optional().isEmail().normalizeEmail(),
  body('phone').optional().isString().trim().isLength({ max: 30 }),
  body('website').optional().isURL({ require_protocol: false }).withMessage('Invalid website URL').optional({ values: 'null' }),
  body('primary_color').optional().matches(/^#[0-9A-Fa-f]{6}$/).withMessage('primary_color must be a hex color (e.g. #2563EB)'),
  body('accent_color').optional().matches(/^#[0-9A-Fa-f]{6}$/).withMessage('accent_color must be a hex color'),
];

// ─── GET /api/company/profile ─────────────────────────────────────────────────
router.get('/profile', (req, res) => {
  res.json({ company: req.user.company });
});

// ─── PUT /api/company/profile ─────────────────────────────────────────────────
router.put('/profile', profileValidation, async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ errors: errors.array().map((e) => ({ field: e.path, message: e.msg })) });
  }

  try {
    const allowed = [
      'name', 'logo_url', 'address', 'city', 'state', 'zip', 'country',
      'phone', 'email', 'website', 'tax_id',
      'primary_color', 'accent_color', 'footer_note',
    ];

    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        req.user.company[key] = req.body[key];
      }
    }

    // Mark the nested object as modified so Mongoose detects the change
    req.user.markModified('company');
    await req.user.save();

    res.json({ message: 'Profile updated', company: req.user.company });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
