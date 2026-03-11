# Invoice API

A production-ready REST API for invoice management with PDF generation, JWT authentication, and company branding.

Built with **Node.js**, **Express**, **MongoDB** (in-memory for zero-config demo), and **PDFKit**.

---

## Features

- **Auth** – Register/login with hashed passwords (bcrypt) and signed JWT tokens
- **Company Profile** – Store branding: name, logo, address, colors, footer note
- **Invoice CRUD** – Create, read, update, delete invoices with auto-numbering
- **Branding Snapshot** – Each invoice captures company branding at creation time
- **PDF Export** – Fully branded PDF with line items, totals, and color scheme
- **Validation** – Input validation on all endpoints via `express-validator`
- **Demo Seed** – 5 pre-loaded invoices with a demo user on startup

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Start the server (seeds demo data automatically)
npm start
# → Server running at http://localhost:3000

# 3. Run integration tests (in a second terminal)
npm test
```

> **No external database required** – uses MongoDB in-memory server.

---

## Demo Credentials

```
Email:    demo@invoiceapi.dev
Password: Demo1234!
```

---

## API Reference

### Auth

| Method | Endpoint              | Description          | Auth |
|--------|-----------------------|----------------------|------|
| POST   | `/api/auth/register`  | Register new account | No   |
| POST   | `/api/auth/login`     | Login → receive JWT  | No   |

**Register / Login body:**
```json
{
  "email": "you@example.com",
  "password": "SecurePass123!"
}
```

---

### Company Profile

| Method | Endpoint               | Description            | Auth |
|--------|------------------------|------------------------|------|
| GET    | `/api/company/profile` | Get company profile    | Yes  |
| PUT    | `/api/company/profile` | Update company profile | Yes  |

**Update profile body (all fields optional):**
```json
{
  "name": "Acme Design Studio",
  "logo_url": "https://example.com/logo.png",
  "address": "123 Main St",
  "city": "San Francisco",
  "state": "CA",
  "zip": "94105",
  "country": "US",
  "phone": "+1 (415) 555-0100",
  "email": "billing@acme.com",
  "website": "https://acme.com",
  "tax_id": "XX-1234567",
  "primary_color": "#2563EB",
  "accent_color": "#1E40AF",
  "footer_note": "Thank you for your business!"
}
```

---

### Invoices

| Method | Endpoint                   | Description              | Auth |
|--------|----------------------------|--------------------------|------|
| GET    | `/api/invoices`            | List invoices (paginated)| Yes  |
| POST   | `/api/invoices`            | Create invoice           | Yes  |
| GET    | `/api/invoices/:id`        | Get invoice by ID        | Yes  |
| PUT    | `/api/invoices/:id`        | Update invoice           | Yes  |
| DELETE | `/api/invoices/:id`        | Delete invoice           | Yes  |
| GET    | `/api/invoices/:id/pdf`    | Download PDF             | Yes  |

**Create/Update invoice body:**
```json
{
  "client_name": "TechCorp Inc.",
  "client_email": "accounts@techcorp.io",
  "client_address": "500 Silicon Blvd, Austin TX",
  "client_phone": "+1 (512) 555-0123",
  "tax_rate": 8.5,
  "discount": 0,
  "currency": "USD",
  "payment_terms": "Net 30",
  "status": "draft",
  "date_due": "2026-04-15T00:00:00Z",
  "notes": "Optional notes...",
  "items": [
    {
      "description": "Web Development (40h)",
      "quantity": 40,
      "unit_price": 150
    },
    {
      "description": "Design Services",
      "quantity": 10,
      "unit_price": 100
    }
  ]
}
```

**List invoices query params:**
- `page` (default: 1)
- `limit` (default: 20, max: 100)
- `status` – filter by `draft | sent | paid | overdue | cancelled`
- `client_name` – partial name search

---

## Authentication

All protected endpoints require a `Bearer` token in the `Authorization` header:

```
Authorization: Bearer <your_jwt_token>
```

Tokens expire after **7 days**.

---

## Project Structure

```
invoice-api/
├── server.js              ← Express app + DB bootstrap
├── seed.js                ← Demo data seeder
├── test.js                ← Integration test suite
├── package.json
├── models/
│   ├── User.js            ← User schema (email, password, company profile)
│   └── Invoice.js         ← Invoice schema with auto-numbering & computed totals
├── routes/
│   ├── auth.js            ← POST /register, POST /login
│   ├── company.js         ← GET/PUT /profile
│   └── invoices.js        ← CRUD + PDF endpoint
├── middleware/
│   └── auth.js            ← JWT verification middleware
└── utils/
    └── pdfGenerator.js    ← Branded PDF using PDFKit
```

---

## Example: Full Workflow with curl

```bash
# 1. Login
TOKEN=$(curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@invoiceapi.dev","password":"Demo1234!"}' \
  | node -e "process.stdin.resume();let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>console.log(JSON.parse(d).token))")

# 2. List invoices
curl -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/invoices

# 3. Create invoice
curl -X POST http://localhost:3000/api/invoices \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"client_name":"ACME Corp","client_email":"ap@acme.com","items":[{"description":"Consulting","quantity":5,"unit_price":300}],"tax_rate":10}'

# 4. Download PDF (replace INVOICE_ID)
curl -H "Authorization: Bearer $TOKEN" \
  http://localhost:3000/api/invoices/INVOICE_ID/pdf --output invoice.pdf
```

---

## Screenshot Description

**PDF Invoice Layout:**

```
┌─────────────────────────────────────────────────────┐
│  [BLUE HEADER BAND]                                 │
│  Acme Design Studio            contact@acme.com     │
│  123 Creative Ave              +1 (415) 555-0199    │
│                                       INVOICE       │
├─────────────────────────────────────────────────────┤
│  Invoice #: INV-0001    Due: March 15, 2026         │
│  Date: Feb 14, 2026     Terms: Net 30    [PAID ✓]   │
├──────────────┬──────────────────────────────────────┤
│  BILL TO     │                                      │
│  TechCorp    │                                      │
│  Inc.        │                                      │
├──────────────┴──────────────────────────────────────┤
│ [BLUE] DESCRIPTION    QTY   UNIT PRICE    AMOUNT    │
│ Web Development        40    $150.00    $6,000.00   │
│ Design Services        10    $100.00    $1,000.00   │
├─────────────────────────────────────────────────────┤
│                              Subtotal:  $7,000.00   │
│                           Tax (8.5%):    $595.00   │
│                         [BLUE] TOTAL:  $7,595.00   │
├─────────────────────────────────────────────────────┤
│  [BLUE FOOTER] Thank you for your business!         │
└─────────────────────────────────────────────────────┘
```

---

## Environment Variables

| Variable     | Default                                    | Description         |
|--------------|--------------------------------------------|---------------------|
| `PORT`       | `3000`                                     | Server port         |
| `JWT_SECRET` | `invoice-api-secret-change-in-production`  | JWT signing secret  |

For production, always set `JWT_SECRET` to a cryptographically random string.
