'use strict';

const router = require('express').Router();
const { body, param, query, validationResult } = require('express-validator');
const mongoose = require('mongoose');
const Invoice = require('../models/Invoice');
const { authenticate } = require('../middleware/auth');
const { generatePDF } = require('../utils/pdfGenerator');

router.use(authenticate);

// ─── Validation ───────────────────────────────────────────────────────────────
const itemValidation = [
  body('items').isArray({ min: 1 }).withMessage('At least one line item is required'),
  body('items.*.description').notEmpty().trim().withMessage('Item description is required'),
  body('items.*.quantity').isFloat({ gt: 0 }).withMessage('Item quantity must be > 0'),
  body('items.*.unit_price').isFloat({ min: 0 }).withMessage('Item unit price must be >= 0'),
];

const invoiceBodyValidation = [
  body('client_name').notEmpty().trim().withMessage('client_name is required'),
  body('client_email').isEmail().normalizeEmail().withMessage('Valid client_email is required'),
  body('client_address').optional().isString().trim(),
  body('client_phone').optional().isString().trim(),
  body('tax_rate').optional().isFloat({ min: 0, max: 100 }).withMessage('tax_rate must be 0–100'),
  body('discount').optional().isFloat({ min: 0 }).withMessage('discount must be >= 0'),
  body('currency').optional().isLength({ min: 3, max: 3 }).withMessage('currency must be 3-letter ISO code'),
  body('payment_terms').optional().isString().trim(),
  body('notes').optional().isString().trim().isLength({ max: 2000 }),
  body('date_due').optional().isISO8601().withMessage('date_due must be ISO 8601 date'),
  body('status').optional().isIn(['draft', 'sent', 'paid', 'overdue', 'cancelled']),
  ...itemValidation,
];

function handleValidation(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(422).json({ errors: errors.array().map((e) => ({ field: e.path, message: e.msg })) });
    return true;
  }
  return false;
}

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

// ─── GET /api/invoices ────────────────────────────────────────────────────────
router.get(
  '/',
  [
    query('status').optional().isIn(['draft', 'sent', 'paid', 'overdue', 'cancelled']),
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
  ],
  async (req, res, next) => {
    if (handleValidation(req, res)) return;
    try {
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 20;
      const skip = (page - 1) * limit;

      const filter = { user_id: req.user._id };
      if (req.query.status) filter.status = req.query.status;
      if (req.query.client_name) filter.client_name = new RegExp(req.query.client_name, 'i');

      const [invoices, total] = await Promise.all([
        Invoice.find(filter).sort({ date_created: -1 }).skip(skip).limit(limit),
        Invoice.countDocuments(filter),
      ]);

      res.json({
        data: invoices,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// ─── POST /api/invoices ───────────────────────────────────────────────────────
router.post('/', invoiceBodyValidation, async (req, res, next) => {
  if (handleValidation(req, res)) return;
  try {
    const invoice = new Invoice({
      user_id: req.user._id,
      ...pick(req.body, [
        'client_name', 'client_email', 'client_address', 'client_phone',
        'items', 'tax_rate', 'discount', 'currency',
        'payment_terms', 'notes', 'date_due', 'status',
      ]),
      // Snapshot company branding at creation time
      company: req.user.company.toObject ? req.user.company.toObject() : req.user.company,
    });

    await invoice.save();
    res.status(201).json({ message: 'Invoice created', invoice });
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/invoices/:id ────────────────────────────────────────────────────
router.get('/:id', async (req, res, next) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Invalid invoice ID' });
  }
  try {
    const invoice = await Invoice.findOne({ _id: req.params.id, user_id: req.user._id });
    if (!invoice) return res.status(404).json({ error: 'Invoice not found' });
    res.json({ invoice });
  } catch (err) {
    next(err);
  }
});

// ─── PUT /api/invoices/:id ────────────────────────────────────────────────────
router.put('/:id', invoiceBodyValidation, async (req, res, next) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Invalid invoice ID' });
  }
  if (handleValidation(req, res)) return;
  try {
    const invoice = await Invoice.findOne({ _id: req.params.id, user_id: req.user._id });
    if (!invoice) return res.status(404).json({ error: 'Invoice not found' });

    const updatable = [
      'client_name', 'client_email', 'client_address', 'client_phone',
      'items', 'tax_rate', 'discount', 'currency',
      'payment_terms', 'notes', 'date_due', 'status',
    ];
    for (const key of updatable) {
      if (req.body[key] !== undefined) invoice[key] = req.body[key];
    }
    if (req.body.status === 'paid' && !invoice.date_paid) {
      invoice.date_paid = new Date();
    }

    await invoice.save();
    res.json({ message: 'Invoice updated', invoice });
  } catch (err) {
    next(err);
  }
});

// ─── DELETE /api/invoices/:id ─────────────────────────────────────────────────
router.delete('/:id', async (req, res, next) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Invalid invoice ID' });
  }
  try {
    const invoice = await Invoice.findOneAndDelete({ _id: req.params.id, user_id: req.user._id });
    if (!invoice) return res.status(404).json({ error: 'Invoice not found' });
    res.json({ message: 'Invoice deleted', invoice_number: invoice.invoice_number });
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/invoices/:id/pdf ────────────────────────────────────────────────
router.get('/:id/pdf', async (req, res, next) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Invalid invoice ID' });
  }
  try {
    const invoice = await Invoice.findOne({ _id: req.params.id, user_id: req.user._id });
    if (!invoice) return res.status(404).json({ error: 'Invoice not found' });

    const filename = `${invoice.invoice_number}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    await generatePDF(invoice, res);
  } catch (err) {
    next(err);
  }
});

// ─── Utility ──────────────────────────────────────────────────────────────────
function pick(obj, keys) {
  return keys.reduce((acc, k) => {
    if (obj[k] !== undefined) acc[k] = obj[k];
    return acc;
  }, {});
}

module.exports = router;
