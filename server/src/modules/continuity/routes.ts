import { Router } from 'express';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import { reconciliationService } from './reconciliationService.js';

export const continuityRouter = Router();

continuityRouter.get(
  '/reconciliation',
  requireAuth,
  requirePermission('analytics:read'),
  async (_req, res, next) => {
    try {
      const report = await reconciliationService.runFullReconciliation();
      res.json(report);
    } catch (err) {
      next(err);
    }
  },
);
