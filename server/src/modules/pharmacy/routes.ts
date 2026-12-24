import { Router } from 'express';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import { pharmacyService, type CreateIndentInput, type CreateSivInput } from './service.js';

export const pharmacyRouter = Router();

// List stores
pharmacyRouter.get('/stores', requireAuth, requirePermission('inventory:read'), async (_req, res, next) => {
  try {
    res.json(await pharmacyService.listStores());
  } catch (err) {
    next(err);
  }
});

// List batches (with FEFO order and calculated expiry bands)
pharmacyRouter.get('/batches', requireAuth, requirePermission('inventory:read'), async (req, res, next) => {
  try {
    const { item_code } = req.query;
    res.json(await pharmacyService.listBatches(typeof item_code === 'string' ? item_code : undefined));
  } catch (err) {
    next(err);
  }
});

// Expiry Dashboard summary & at-risk inventory
pharmacyRouter.get('/expiry-dashboard', requireAuth, requirePermission('inventory:read'), async (_req, res, next) => {
  try {
    res.json(await pharmacyService.getExpiryDashboard());
  } catch (err) {
    next(err);
  }
});

// Indents
pharmacyRouter.get('/indents', requireAuth, requirePermission('inventory:read'), async (req, res, next) => {
  try {
    const { status } = req.query;
    res.json(await pharmacyService.listIndents(typeof status === 'string' ? status : undefined));
  } catch (err) {
    next(err);
  }
});

pharmacyRouter.post('/indents', requireAuth, requirePermission('inventory:adjust'), async (req, res, next) => {
  try {
    const input = req.body as CreateIndentInput;
    if (!input.source_store_id) {
      res.status(400).json({ error: 'source_store_id is required' });
      return;
    }
    if (!input.items || input.items.length === 0) {
      res.status(400).json({ error: 'items are required' });
      return;
    }
    const indent = await pharmacyService.createIndent(input, req.user!.id);
    res.status(201).json(indent);
  } catch (err) {
    next(err);
  }
});

// Stock Issue Vouchers (SIV)
pharmacyRouter.get('/siv', requireAuth, requirePermission('inventory:read'), async (req, res, next) => {
  try {
    const { status } = req.query;
    res.json(await pharmacyService.listSivs(typeof status === 'string' ? status : undefined));
  } catch (err) {
    next(err);
  }
});

pharmacyRouter.post(
  '/siv',
  requireAuth,
  requirePermission('inventory:adjust'),
  async (req, res, next) => {
    try {
      const input = req.body as CreateSivInput;
      if (!input.from_store_id || !input.to_store_id) {
        res.status(400).json({ error: 'from_store_id and to_store_id are required' });
        return;
      }
      if (!input.lines || input.lines.length === 0) {
        res.status(400).json({ error: 'lines are required' });
        return;
      }
      const siv = await pharmacyService.createSiv(input, req.user!.id);
      res.status(201).json(siv);
    } catch (err) {
      next(err);
    }
  },
);

pharmacyRouter.patch(
  '/siv/:id/receive',
  requireAuth,
  requirePermission('inventory:adjust'),
  async (req, res, next) => {
    try {
      const siv = await pharmacyService.receiveSiv(req.params.id!, req.user!.id);
      if (!siv) {
        res.status(404).json({ error: 'SIV not found' });
        return;
      }
      res.json(siv);
    } catch (err) {
      next(err);
    }
  },
);
