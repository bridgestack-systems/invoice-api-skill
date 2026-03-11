'use strict';

/**
 * Seed module – called automatically on server start.
 * Creates a demo user + 5 sample invoices if no data exists.
 */

const User = require('./models/User');
const Invoice = require('./models/Invoice');

const DEMO_EMAIL = 'demo@invoiceapi.dev';
const DEMO_PASSWORD = 'Demo1234!';

async function seed() {
  const existing = await User.findOne({ email: DEMO_EMAIL });
  if (existing) {
    console.log('[SEED] Demo data already present – skipping seed.');
    return;
  }

  // ── Create demo user ──────────────────────────────────────────────────────
  const user = new User({
    email: DEMO_EMAIL,
    password_hash: DEMO_PASSWORD,
    company: {
      name: 'Acme Design Studio',
      logo_url: 'https://via.placeholder.com/200x60?text=Acme+Design',
      address: '123 Creative Ave, Suite 400',
      city: 'San Francisco',
      state: 'CA',
      zip: '94105',
      country: 'US',
      phone: '+1 (415) 555-0199',
      email: 'billing@acmedesign.dev',
      website: 'https://acmedesign.dev',
      tax_id: 'XX-1234567',
      primary_color: '#2563EB',
      accent_color: '#1E40AF',
      footer_note: 'Thank you for your business! Payment due within 30 days.',
    },
  });
  await user.save();
  console.log(`[SEED] Created demo user: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);

  const companySnapshot = user.company.toObject ? user.company.toObject() : user.company;

  // ── Create 5 demo invoices ────────────────────────────────────────────────
  const invoices = [
    {
      user_id: user._id,
      client_name: 'TechCorp Inc.',
      client_email: 'accounts@techcorp.io',
      client_address: '500 Silicon Blvd, Austin TX 78701',
      client_phone: '+1 (512) 555-0123',
      status: 'paid',
      tax_rate: 8.5,
      payment_terms: 'Net 30',
      date_due: daysFromNow(-10),
      date_paid: daysFromNow(-5),
      notes: 'Full brand identity project including logo, color palette, and style guide.',
      items: [
        { description: 'Brand Strategy & Discovery', quantity: 1, unit_price: 2500 },
        { description: 'Logo Design (3 concepts + revisions)', quantity: 1, unit_price: 3200 },
        { description: 'Style Guide Document', quantity: 1, unit_price: 1800 },
        { description: 'Brand Asset Library', quantity: 1, unit_price: 1200 },
      ],
      company: companySnapshot,
    },
    {
      user_id: user._id,
      client_name: 'Meadow Health',
      client_email: 'finance@meadowhealth.com',
      client_address: '88 Wellness Pkwy, Denver CO 80201',
      status: 'sent',
      tax_rate: 0,
      payment_terms: 'Net 15',
      date_due: daysFromNow(10),
      notes: 'Monthly retainer – April 2026.',
      items: [
        { description: 'Website Maintenance Retainer', quantity: 1, unit_price: 1500 },
        { description: 'SEO Report & Optimizations', quantity: 1, unit_price: 750 },
        { description: 'Content Updates (5 pages)', quantity: 5, unit_price: 120 },
      ],
      company: companySnapshot,
    },
    {
      user_id: user._id,
      client_name: 'Harvest Foods Co.',
      client_email: 'ap@harvestfoods.com',
      client_address: '10 Market Street, Portland OR 97201',
      status: 'overdue',
      tax_rate: 10,
      discount: 200,
      payment_terms: 'Net 30',
      date_due: daysFromNow(-15),
      notes: 'E-commerce redesign project – Phase 1.',
      items: [
        { description: 'UX Research & Wireframes', quantity: 1, unit_price: 2000 },
        { description: 'UI Design – Homepage', quantity: 1, unit_price: 1400 },
        { description: 'UI Design – Product Pages (8)', quantity: 8, unit_price: 350 },
        { description: 'Design System Setup', quantity: 1, unit_price: 900 },
      ],
      company: companySnapshot,
    },
    {
      user_id: user._id,
      client_name: 'Nova Robotics LLC',
      client_email: 'billing@novarobotics.ai',
      client_address: '200 Innovation Dr, Seattle WA 98101',
      status: 'draft',
      tax_rate: 9.5,
      payment_terms: 'Due on Receipt',
      date_due: daysFromNow(7),
      notes: 'Pitch deck and investor presentation materials.',
      items: [
        { description: 'Pitch Deck Design (20 slides)', quantity: 1, unit_price: 3500 },
        { description: 'Infographic Creation (x4)', quantity: 4, unit_price: 400 },
        { description: 'Animation & Motion (per slide)', quantity: 5, unit_price: 250 },
      ],
      company: companySnapshot,
    },
    {
      user_id: user._id,
      client_name: 'Sunrise Real Estate Group',
      client_email: 'office@sunriserealty.com',
      client_address: '777 Palm Drive, Miami FL 33101',
      status: 'paid',
      tax_rate: 7,
      payment_terms: 'Net 30',
      date_due: daysFromNow(-30),
      date_paid: daysFromNow(-28),
      notes: 'Annual photography and marketing collateral package.',
      items: [
        { description: 'Property Photography – 10 listings', quantity: 10, unit_price: 350 },
        { description: 'Brochure Design (per listing)', quantity: 10, unit_price: 180 },
        { description: 'Social Media Asset Pack', quantity: 1, unit_price: 1200 },
        { description: 'Rush Delivery Fee', quantity: 1, unit_price: 500 },
      ],
      company: companySnapshot,
    },
  ];

  for (const data of invoices) {
    const inv = new Invoice(data);
    await inv.save();
  }

  console.log(`[SEED] Created 5 sample invoices for ${DEMO_EMAIL}`);
  console.log(`[SEED] ─────────────────────────────────────────`);
  console.log(`[SEED] Demo credentials:`);
  console.log(`[SEED]   Email:    ${DEMO_EMAIL}`);
  console.log(`[SEED]   Password: ${DEMO_PASSWORD}`);
  console.log(`[SEED] ─────────────────────────────────────────`);
}

function daysFromNow(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d;
}

module.exports = { seed, DEMO_EMAIL, DEMO_PASSWORD };
