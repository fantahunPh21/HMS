import cors from 'cors';
import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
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

  app.use(cors({ origin: true, credentials: true }));
  app.use(cookieParser());
  app.use(express.json());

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

  return app;
}
