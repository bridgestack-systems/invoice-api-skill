'use strict';

/**
 * Integration test script – runs against the live server.
 * Usage: node test.js
 * Expects server to be running on PORT (default 3000).
 *
 * Tests:
 *  1. Health check
 *  2. Register a new user
 *  3. Login with demo credentials
 *  4. Get/update company profile
 *  5. Create 3 invoices
 *  6. List all invoices
 *  7. Get single invoice
 *  8. Update invoice status
 *  9. Generate PDF (checks Content-Type header)
 * 10. Test auth protection on protected route
 * 11. Delete an invoice
 */

const http = require('http');

const BASE = `http://localhost:${process.env.PORT || 3000}`;
let TOKEN = '';
let invoiceId = '';
let passed = 0;
let failed = 0;

// ─── HTTP helper ──────────────────────────────────────────────────────────────
function request(method, path, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const url = new URL(path, BASE);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
        ...headers,
      },
    };
    if (payload) options.headers['Content-Length'] = Buffer.byteLength(payload);

    const req = http.request(options, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const raw = Buffer.concat(chunks).toString();
        let data;
        try { data = JSON.parse(raw); } catch { data = raw; }
        resolve({ status: res.statusCode, headers: res.headers, data });
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function assert(name, condition, detail = '') {
  if (condition) {
    console.log(`  ✓ ${name}`);
    passed++;
  } else {
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
    failed++;
  }
}

// ─── Test cases ───────────────────────────────────────────────────────────────
async function runTests() {
  console.log('\n═══════════════════════════════════════');
  console.log('  Invoice API Integration Tests');
  console.log('═══════════════════════════════════════\n');

  // 1. Health check
  console.log('1. Health check');
  const health = await request('GET', '/health');
  assert('GET /health returns 200', health.status === 200);
  assert('health.status is "ok"', health.data.status === 'ok');

  // 2. Register new user
  console.log('\n2. Register new user');
  const ts = Date.now();
  const reg = await request('POST', '/api/auth/register', {
    email: `test_${ts}@example.com`,
    password: 'TestPass123!',
  });
  assert('POST /register returns 201', reg.status === 201, `got ${reg.status}`);
  assert('response has token', typeof reg.data.token === 'string');
  assert('response has user', reg.data.user && reg.data.user.email);
  TOKEN = reg.data.token;

  // 3. Login with demo credentials (seeded)
  console.log('\n3. Login (demo user)');
  const login = await request('POST', '/api/auth/login', {
    email: 'demo@invoiceapi.dev',
    password: 'Demo1234!',
  });
  assert('POST /login returns 200', login.status === 200, `got ${login.status}`);
  assert('login returns token', typeof login.data.token === 'string');
  TOKEN = login.data.token; // use demo user token for rest of tests

  // 4. Get company profile
  console.log('\n4. Company profile');
  const profile = await request('GET', '/api/company/profile');
  assert('GET /company/profile returns 200', profile.status === 200);
  assert('company has name', profile.data.company && profile.data.company.name === 'Acme Design Studio');

  // 4b. Update company profile
  const updateProfile = await request('PUT', '/api/company/profile', {
    footer_note: 'Updated via test suite!',
    primary_color: '#7C3AED',
  });
  assert('PUT /company/profile returns 200', updateProfile.status === 200);
  assert('footer_note updated', updateProfile.data.company.footer_note === 'Updated via test suite!');
  assert('primary_color updated', updateProfile.data.company.primary_color === '#7C3AED');

  // 5. Create invoices
  console.log('\n5. Create invoices');
  const inv1 = await request('POST', '/api/invoices', {
    client_name: 'Test Client A',
    client_email: 'client.a@test.com',
    tax_rate: 10,
    items: [
      { description: 'Web Development', quantity: 40, unit_price: 150 },
      { description: 'Design Services', quantity: 10, unit_price: 100 },
    ],
  });
  assert('POST /invoices returns 201', inv1.status === 201, JSON.stringify(inv1.data));
  assert('invoice_number auto-generated', inv1.data.invoice && inv1.data.invoice.invoice_number);
  assert('totals computed correctly', inv1.data.invoice.total === 7700); // (6000+1000)*1.1
  invoiceId = inv1.data.invoice._id;

  const inv2 = await request('POST', '/api/invoices', {
    client_name: 'Test Client B',
    client_email: 'client.b@test.com',
    items: [{ description: 'Consulting', quantity: 5, unit_price: 200 }],
  });
  assert('second invoice created', inv2.status === 201);

  const inv3 = await request('POST', '/api/invoices', {
    client_name: 'Test Client C',
    client_email: 'client.c@test.com',
    tax_rate: 5,
    discount: 50,
    items: [{ description: 'Monthly Retainer', quantity: 1, unit_price: 1000 }],
  });
  assert('third invoice with discount created', inv3.status === 201);
  assert('discount applied to total', inv3.data.invoice.total === 1000); // 1000*1.05 - 50 = 1000

  // 6. List invoices
  console.log('\n6. List invoices');
  const list = await request('GET', '/api/invoices?page=1&limit=10');
  assert('GET /invoices returns 200', list.status === 200);
  assert('returns array of invoices', Array.isArray(list.data.data));
  assert('pagination present', list.data.pagination && typeof list.data.pagination.total === 'number');
  assert('at least 8 invoices (5 seed + 3 created)', list.data.pagination.total >= 8);

  // 7. Get single invoice
  console.log('\n7. Get single invoice');
  const single = await request('GET', `/api/invoices/${invoiceId}`);
  assert('GET /invoices/:id returns 200', single.status === 200);
  assert('invoice has company branding snapshot', single.data.invoice.company && single.data.invoice.company.name);

  // 8. Update invoice
  console.log('\n8. Update invoice');
  const updated = await request('PUT', `/api/invoices/${invoiceId}`, {
    status: 'sent',
    client_name: 'Test Client A – Updated',
    client_email: 'client.a.updated@test.com',
    items: [{ description: 'Updated Service', quantity: 2, unit_price: 500 }],
  });
  assert('PUT /invoices/:id returns 200', updated.status === 200);
  assert('status updated to sent', updated.data.invoice.status === 'sent');
  assert('client name updated', updated.data.invoice.client_name === 'Test Client A – Updated');

  // 9. PDF generation
  console.log('\n9. PDF generation');
  const pdfResp = await request('GET', `/api/invoices/${invoiceId}/pdf`);
  assert('GET /invoices/:id/pdf returns 200', pdfResp.status === 200, `got ${pdfResp.status}`);
  assert('Content-Type is application/pdf', pdfResp.headers['content-type'] === 'application/pdf');

  // 10. Auth protection
  console.log('\n10. Auth protection');
  const savedToken = TOKEN;
  TOKEN = '';
  const noAuth = await request('GET', '/api/invoices');
  assert('GET /invoices without token returns 401', noAuth.status === 401);
  TOKEN = 'invalid.token.here';
  const badAuth = await request('GET', '/api/invoices');
  assert('GET /invoices with invalid token returns 401', badAuth.status === 401);
  TOKEN = savedToken;

  // 11. Delete invoice
  console.log('\n11. Delete invoice');
  const del = await request('DELETE', `/api/invoices/${inv2.data.invoice._id}`);
  assert('DELETE /invoices/:id returns 200', del.status === 200);
  const gone = await request('GET', `/api/invoices/${inv2.data.invoice._id}`);
  assert('Deleted invoice returns 404', gone.status === 404);

  // 12. Validation errors
  console.log('\n12. Input validation');
  const badInvoice = await request('POST', '/api/invoices', {
    client_name: '',
    client_email: 'not-an-email',
    items: [],
  });
  assert('Invalid invoice returns 422', badInvoice.status === 422);
  assert('Validation errors returned', Array.isArray(badInvoice.data.errors));

  // ── Summary ────────────────────────────────────────────────────────────────
  console.log('\n═══════════════════════════════════════');
  console.log(`  Results: ${passed} passed, ${failed} failed`);
  console.log('═══════════════════════════════════════\n');

  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error('Test runner error:', err.message);
  process.exit(1);
});
