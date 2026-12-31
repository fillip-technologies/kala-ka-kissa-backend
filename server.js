import { apiPaths, APP_CONFIG } from './config/apiConfig.js';
// File: server.js
// Purpose: Configure Express and connect the admin and public API modules.

import 'dotenv/config';
import express from 'express';
import bodyParser from 'body-parser';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import api from './routes/api.js';
import admin from './routes/admin.js';
import { originGuard } from './middleware/auth.js';
import { db } from './config/db.js';
import paymentCallbackRoutes from './routes/paymentCallbackRoutes.js';
import { reconcilePayments } from './payments/service.js';
import { attachChatWebSocket } from './utils/chatHub.js';
const dir = path.dirname(fileURLToPath(import.meta.url)),
  root = dir;
if (
  !process.env.JWT_SECRET ||
  process.env.JWT_SECRET.length < 32 ||
  process.env.JWT_SECRET.startsWith('replace-with')
)
  throw Error('Set JWT_SECRET (at least 32 characters) in root .env');
const app = express();
app.disable('x-powered-by');

app.use(
  helmet({
    contentSecurityPolicy: false,

    crossOriginResourcePolicy: {
      policy: 'same-site',
    },

    // Preserve origin information for secure form submissions.
    referrerPolicy: {
      policy: 'strict-origin-when-cross-origin',
    },
  }),
);

const allowedOrigins = [
  process.env.APP_ORIGIN || APP_CONFIG.websiteOrigin,
  process.env.ADMIN_ORIGIN || APP_CONFIG.adminOrigin,
  ...(process.env.ALLOWED_ORIGINS || '').split(','),
]
  .map((value) => value.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      callback(null, !origin || allowedOrigins.includes(origin));
    },
    credentials: true,
  }),
);

app.use(
  bodyParser.json({
    limit: '100kb',
    verify: (req, res, buffer) => {
      req.rawBody = buffer;
    },
  }),
  bodyParser.urlencoded({ extended: false, limit: '100kb' }),
  cookieParser(),
);
// Gateway callbacks are the only write routes exempt from browser-origin checks.
// Their payment status is always fetched independently from the gateway.
app.use(apiPaths.paymentCallback, paymentCallbackRoutes);
app.use(originGuard);
fs.mkdirSync(path.join(dir, 'uploads'), { recursive: true });
app.use('/uploads', express.static(path.join(dir, 'uploads'), { dotfiles: 'deny' }));
app.use('/admin-assets', express.static(path.join(dir, 'public')));
app.use('/vendor/adminlte', express.static(path.join(root, 'node_modules/admin-lte/dist')));
// Bootstrap is installed as an AdminLTE peer dependency; serve its actual distribution.
app.use('/vendor/bootstrap', express.static(path.join(root, 'node_modules/bootstrap/dist')));
app.use(apiPaths.admin, admin);
app.use(apiPaths.public, api);
app.use(apiPaths.public, (req, res) => res.status(404).json({ message: 'Not found' }));
// Backend serves API endpoints only; the active admin UI lives on the frontend app (/admin).
app.use('/admin', (req, res) => res.status(404).json({ message: 'Not found' }));
app.get('/', (req, res) => res.json({ ok: true, service: 'kala-ka-kissa-api' }));
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  console.error(err.code || err.message);
  const status =
    err.code === 'P2002'
      ? 409
      : err.code === 'P2025'
        ? 404
        : err.code === 'LIMIT_FILE_SIZE'
          ? 413
          : err.code?.startsWith('LIMIT_')
            ? 400
            : err.status || 500;
  res.status(status).json({
    message:
      status === 409
        ? err.code === 'P2002'
          ? 'A unique value already exists'
          : err.message
        : status === 404
          ? 'Record not found'
          : status === 413
            ? 'Image exceeds 8 MB'
            : status === 500
              ? 'Server error'
              : err.message,
  });
});
const port = Number(process.env.PORT || new URL(APP_CONFIG.backendOrigin).port || 3000);
const server = app.listen(port, () =>
  console.log(`Backend ready on http://localhost:${port}`),
);
attachChatWebSocket(server);
const reconciliationTimer = setInterval(() => {
  reconcilePayments().catch((error) =>
    console.error('Payment reconciliation:', error.message),
  );
}, 60000);
reconciliationTimer.unref();
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () =>
    server.close(async () => {
      clearInterval(reconciliationTimer);
      await db.$disconnect();
      process.exit(0);
    }),
  );
