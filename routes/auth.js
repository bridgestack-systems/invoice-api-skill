'use strict';

const router = require('express').Router();
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const { signToken } = require('../middleware/auth');

// ─── Validation helpers ───────────────────────────────────────────────────────
const emailField = body('email')
  .isEmail().withMessage('Valid email is required')
  .normalizeEmail();

const passwordField = body('password')
  .isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
  .trim();

function handleValidation(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(422).json({ errors: errors.array().map((e) => ({ field: e.path, message: e.msg })) });
    return true;
  }
  return false;
}

// ─── POST /api/auth/register ──────────────────────────────────────────────────
router.post('/register', [emailField, passwordField], async (req, res, next) => {
  if (handleValidation(req, res)) return;

  try {
    const { email, password, company } = req.body;

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    const user = new User({
      email,
      password_hash: password, // hashed by pre-save hook
      company: company || {},
    });
    await user.save();

    const token = signToken(user);

    return res.status(201).json({
      message: 'Registration successful',
      token,
      user: user.toPublic(),
    });
  } catch (err) {
    next(err);
  }
});

// ─── POST /api/auth/login ─────────────────────────────────────────────────────
router.post('/login', [emailField, passwordField], async (req, res, next) => {
  if (handleValidation(req, res)) return;

  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email }).select('+password_hash');
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const valid = await user.verifyPassword(password);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = signToken(user);

    return res.json({
      message: 'Login successful',
      token,
      user: user.toPublic(),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
