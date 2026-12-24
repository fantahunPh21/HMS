import cors from 'cors';
import cookieParser from 'cookie-parser';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { env, isProduction } from './config/env.js';
import { syncRouter } from '../sync/routes.js';
import { admissionsRouter } from './modules/admissions/routes.js';
import { authRouter } from './modules/auth/routes.js';
import { bedsRouter } from './modules/beds/routes.js';
import { departmentsRouter } from './modules/departments/routes.js';
import { hmisExportsRouter } from './modules/hmisExports/routes.js';
import { inventoryItemsRouter } from './modules/inventoryItems/routes.js';
import { labOrdersRouter } from './modules/labOrders/routes.js';
import { opdVisitsRouter } from './modules/opdVisits/routes.js';
import { patientsRouter } from './modules/patients/routes.js';
import { prescriptionsRouter } from './modules/prescriptions/routes.js';
import { referralsRouter } from './modules/referrals/routes.js';
import { staffRouter } from './modules/staff/routes.js';
import { invoicesRouter } from './modules/invoices/routes.js';
import { analyticsRouter } from './modules/analytics/routes.js';
import { settingsRouter } from './modules/settings/routes.js';
import { pharmacyRouter } from './modules/pharmacy/routes.js';
import { labInstrumentsRouter } from './modules/labInstruments/routes.js';
import { tasksRouter } from './modules/tasks/routes.js';
import { continuityRouter } from './modules/continuity/routes.js';

export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    next();
  });

  app.use(
    cors({
      origin(origin, callback) {
        // Allow non-browser / same-origin requests with no Origin header,
        // and explicitly allow configured origins.
        if (!origin || env.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authRouter);

  // One route module per Blueprint module, per the guide's Section 4.
  app.use('/api/patients', patientsRouter);
  app.use('/api/staff', staffRouter);
  app.use('/api/departments', departmentsRouter);
  app.use('/api/opd-visits', opdVisitsRouter);
  app.use('/api/admissions', admissionsRouter);
  app.use('/api/beds', bedsRouter);
  app.use('/api/lab-orders', labOrdersRouter);
  app.use('/api/prescriptions', prescriptionsRouter);
  app.use('/api/inventory-items', inventoryItemsRouter);
  app.use('/api/pharmacy', pharmacyRouter);
  app.use('/api/lab-instruments', labInstrumentsRouter);
  app.use('/api/referrals', referralsRouter);
  app.use('/api/invoices', invoicesRouter);
  app.use('/api/hmis-exports', hmisExportsRouter);
  app.use('/api/analytics', analyticsRouter);
  app.use('/api/tasks', tasksRouter);
  app.use('/api/continuity', continuityRouter);
  app.use('/api/settings', settingsRouter);
  app.use('/api/sync', syncRouter);

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status =
      typeof err === 'object' && err !== null && 'status' in err && typeof (err as { status: unknown }).status === 'number'
        ? (err as { status: number }).status
        : 500;
    const message =
      isProduction && status >= 500
        ? 'Internal server error'
        : err instanceof Error
          ? err.message
          : 'Internal server error';
    res.status(status).json({ error: message });
  });

  return app;
}
