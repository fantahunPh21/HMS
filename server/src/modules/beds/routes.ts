import { Router } from 'express';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import { bedsService } from './service.js';

export const bedsRouter = Router();

bedsRouter.get('/', requireAuth, requirePermission('bed:read'), async (_req, res, next) => {
  try {
    res.json(await bedsService.listWard());
  } catch (err) {
    next(err);
  }
});
