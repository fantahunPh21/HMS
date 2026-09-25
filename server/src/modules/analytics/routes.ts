import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { analyticsService } from './service.js';

export const analyticsRouter = Router();

analyticsRouter.get('/dashboard', requireAuth, async (_req, res, next) => {
  try {
    const dashboard = await analyticsService.getHospitalDashboard();
    res.json(dashboard);
  } catch (err) {
    next(err);
  }
});
