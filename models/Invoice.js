'use strict';

const mongoose = require('mongoose');

const lineItemSchema = new mongoose.Schema(
  {
    description: { type: String, required: [true, 'Item description is required'], trim: true },
    quantity: { type: Number, required: [true, 'Quantity is required'], min: [0.01, 'Quantity must be positive'] },
    unit_price: { type: Number, required: [true, 'Unit price is required'], min: [0, 'Price cannot be negative'] },
    amount: { type: Number }, // computed: quantity * unit_price
  },
  { _id: true }
);

// Snapshot of company branding at time of invoice creation
const companySnapshotSchema = new mongoose.Schema(
  {
    name: String,
    logo_url: String,
    address: String,
    city: String,
    state: String,
    zip: String,
    country: String,
    phone: String,
    email: String,
    website: String,
    tax_id: String,
    primary_color: String,
    accent_color: String,
    footer_note: String,
  },
  { _id: false }
);

const invoiceSchema = new mongoose.Schema(
  {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    invoice_number: {
      type: String,
      unique: true,
    },
    status: {
      type: String,
      enum: ['draft', 'sent', 'paid', 'overdue', 'cancelled'],
      default: 'draft',
    },
    // Client info
    client_name: { type: String, required: [true, 'Client name is required'], trim: true },
    client_email: {
      type: String,
      required: [true, 'Client email is required'],
      trim: true,
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, 'Invalid client email'],
    },
    client_address: { type: String, default: '' },
    client_phone: { type: String, default: '' },

    // Line items
    items: {
      type: [lineItemSchema],
      validate: {
        validator: (arr) => arr.length > 0,
        message: 'Invoice must have at least one line item',
      },
    },

    // Financials (stored as cents-compatible floats, 2 decimal precision)
    subtotal: { type: Number, default: 0 },
    tax_rate: { type: Number, default: 0, min: 0, max: 100 }, // percent
    tax: { type: Number, default: 0 },
    discount: { type: Number, default: 0 }, // flat amount
    total: { type: Number, default: 0 },
    currency: { type: String, default: 'USD', maxlength: 3 },

    // Dates
    date_created: { type: Date, default: Date.now },
    date_due: { type: Date },
    date_paid: { type: Date },

    // Notes
    notes: { type: String, default: '' },
    payment_terms: { type: String, default: 'Net 30' },

    // Branding snapshot from company profile at creation time
    company: { type: companySnapshotSchema },
  },
  { versionKey: false, timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

// ─── Auto-generate invoice number ────────────────────────────────────────────
invoiceSchema.pre('save', async function (next) {
  if (this.invoice_number) return next();
  const count = await mongoose.model('Invoice').countDocuments({ user_id: this.user_id });
  const padded = String(count + 1).padStart(4, '0');
  this.invoice_number = `INV-${padded}`;
  next();
});

// ─── Compute line item amounts and totals before save ────────────────────────
invoiceSchema.pre('save', function (next) {
  let subtotal = 0;
  for (const item of this.items) {
    item.amount = parseFloat((item.quantity * item.unit_price).toFixed(2));
    subtotal += item.amount;
  }
  this.subtotal = parseFloat(subtotal.toFixed(2));
  this.tax = parseFloat(((this.subtotal * this.tax_rate) / 100).toFixed(2));
  this.total = parseFloat((this.subtotal + this.tax - (this.discount || 0)).toFixed(2));
  next();
});

module.exports = mongoose.model('Invoice', invoiceSchema);
