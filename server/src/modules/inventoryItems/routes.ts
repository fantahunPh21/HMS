import { Router } from 'express';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import { inventoryItemsService, NegativeStockError } from './service.js';

export const inventoryItemsRouter = Router();

inventoryItemsRouter.get(
  '/',
  requireAuth,
  requirePermission('inventory:read'),
  async (req, res, next) => {
    try {
      const { q } = req.query;
      res.json(await inventoryItemsService.list(typeof q === 'string' ? q : undefined));
    } catch (err) {
      next(err);
    }
  },
);

inventoryItemsRouter.get(
  '/alerts',
  requireAuth,
  requirePermission('inventory:read'),
  async (_req, res, next) => {
    try {
      res.json(await inventoryItemsService.listAlerts());
    } catch (err) {
      next(err);
    }
  },
);

inventoryItemsRouter.patch(
  '/:id/adjust',
  requireAuth,
  requirePermission('inventory:adjust'),
  async (req, res, next) => {
    try {
      const { delta } = req.body as { delta?: number };
      if (typeof delta !== 'number' || !Number.isInteger(delta) || delta === 0) {
        res.status(400).json({ error: 'delta must be a non-zero integer' });
        return;
      }

      const updated = await inventoryItemsService.adjust(req.params.id!, delta, req.user!.id);
      if (!updated) {
        res.status(404).json({ error: 'Inventory item not found' });
        return;
      }
      res.json(updated);
    } catch (err) {
      if (err instanceof NegativeStockError) {
        res.status(400).json({ error: err.message });
        return;
      }
      next(err);
    }
  },
);
