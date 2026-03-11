'use strict';

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const companyProfileSchema = new mongoose.Schema(
  {
    name: { type: String, default: '' },
    logo_url: { type: String, default: '' },
    address: { type: String, default: '' },
    city: { type: String, default: '' },
    state: { type: String, default: '' },
    zip: { type: String, default: '' },
    country: { type: String, default: 'US' },
    phone: { type: String, default: '' },
    email: { type: String, default: '' },
    website: { type: String, default: '' },
    tax_id: { type: String, default: '' },
    // Branding
    primary_color: { type: String, default: '#2563EB' },
    accent_color: { type: String, default: '#1E40AF' },
    footer_note: { type: String, default: 'Thank you for your business!' },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Invalid email format'],
    },
    password_hash: {
      type: String,
      required: true,
      select: false, // never returned in queries by default
    },
    company: {
      type: companyProfileSchema,
      default: () => ({}),
    },
    created_at: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

// Hash password before save
userSchema.pre('save', async function (next) {
  if (!this.isModified('password_hash')) return next();
  this.password_hash = await bcrypt.hash(this.password_hash, 12);
  next();
});

// Instance method: compare plain password to stored hash
userSchema.methods.verifyPassword = function (plain) {
  return bcrypt.compare(plain, this.password_hash);
};

// Remove sensitive fields from JSON output
userSchema.methods.toPublic = function () {
  const obj = this.toObject();
  delete obj.password_hash;
  return obj;
};

module.exports = mongoose.model('User', userSchema);
