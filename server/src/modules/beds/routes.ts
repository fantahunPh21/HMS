import { Router } from 'express';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import {
  BedConflictError,
  bedsService,
  type CreateBedInput,
  type UpdateBedInput,
} from './service.js';

export const bedsRouter = Router();

bedsRouter.get('/', requireAuth, requirePermission('bed:read'), async (_req, res, next) => {
  try {
    res.json(await bedsService.listWard());
  } catch (err) {
    next(err);
  }
});

bedsRouter.post('/', requireAuth, requirePermission('settings:write'), async (req, res, next) => {
  try {
    const input = req.body as Partial<CreateBedInput>;
    if (!input.bed_id?.trim() || !input.ward_id) {
      res.status(400).json({ error: 'bed_id and ward_id are required' });
      return;
    }
    const bed = await bedsService.create(
      {
        bed_id: input.bed_id,
        ward_id: input.ward_id,
        tier: input.tier,
        is_isolation: input.is_isolation,
      },
      req.user!.id,
    );
    res.status(201).json(bed);
  } catch (err) {
    if (err instanceof BedConflictError) {
      res.status(409).json({ error: err.message });
      return;
    }
    next(err);
  }
});

bedsRouter.patch('/:id', requireAuth, requirePermission('settings:write'), async (req, res, next) => {
  try {
    const patch = req.body as UpdateBedInput;
    const updated = await bedsService.update(req.params.id!, patch, req.user!.id);
    if (!updated) {
      res.status(404).json({ error: 'Bed not found' });
      return;
    }
    res.json(updated);
  } catch (err) {
    if (err instanceof BedConflictError) {
      res.status(409).json({ error: err.message });
      return;
    }
    next(err);
  }
});

bedsRouter.delete('/:id', requireAuth, requirePermission('settings:write'), async (req, res, next) => {
  try {
    const deleted = await bedsService.remove(req.params.id!, req.user!.id);
    if (!deleted) {
      res.status(404).json({ error: 'Bed not found' });
      return;
    }
    res.json({ success: true });
  } catch (err) {
    if (err instanceof BedConflictError) {
      res.status(409).json({ error: err.message });
      return;
    }
    next(err);
  }
});
