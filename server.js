'use strict';

const express = require('express');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const authRoutes = require('./routes/auth');
const companyRoutes = require('./routes/company');
const invoiceRoutes = require('./routes/invoices');

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Request logger (lightweight, no external dep)
app.use((req, _res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/company', companyRoutes);
app.use('/api/invoices', invoiceRoutes);

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Root info
app.get('/', (_req, res) => {
  res.json({
    name: 'Invoice API',
    version: '1.0.0',
    endpoints: {
      auth: {
        'POST /api/auth/register': 'Register a new user',
        'POST /api/auth/login': 'Login and receive JWT token',
      },
      company: {
        'GET /api/company/profile': 'Get company profile (auth required)',
        'PUT /api/company/profile': 'Update company profile (auth required)',
      },
      invoices: {
        'GET /api/invoices': 'List all invoices (auth required)',
        'POST /api/invoices': 'Create invoice (auth required)',
        'GET /api/invoices/:id': 'Get invoice by ID (auth required)',
        'PUT /api/invoices/:id': 'Update invoice (auth required)',
        'DELETE /api/invoices/:id': 'Delete invoice (auth required)',
        'GET /api/invoices/:id/pdf': 'Download invoice PDF (auth required)',
      },
    },
  });
});

// ─── 404 handler ─────────────────────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// ─── Global error handler ─────────────────────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error('[ERROR]', err.message);
  const status = err.status || err.statusCode || 500;
  res.status(status).json({
    error: err.message || 'Internal server error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
});

// ─── Database + Server bootstrap ─────────────────────────────────────────────
async function start() {
  try {
    const mongod = await MongoMemoryServer.create();
    const uri = mongod.getUri();
    await mongoose.connect(uri);
    console.log(`[DB] Connected to in-memory MongoDB at ${uri}`);

    // Seed demo data after connection
    const { seed } = require('./seed');
    await seed();

    app.listen(PORT, () => {
      console.log(`[SERVER] Invoice API running on http://localhost:${PORT}`);
      console.log(`[SERVER] API docs at http://localhost:${PORT}/`);
    });
  } catch (err) {
    console.error('[FATAL] Could not start server:', err);
    process.exit(1);
  }
}

start();

module.exports = app; // for testing
