import { Router } from 'express';
import { isRole } from '@hms/shared';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import { staffService, type CreateStaffInput, type UpdateStaffInput } from './service.js';

export const staffRouter = Router();

staffRouter.get('/', requireAuth, requirePermission('staff:read'), async (_req, res, next) => {
  try {
    res.json(await staffService.list());
  } catch (err) {
    next(err);
  }
});

staffRouter.get('/:id', requireAuth, requirePermission('staff:read'), async (req, res, next) => {
  try {
    const staff = await staffService.getById(req.params.id!);
    if (!staff) {
      res.status(404).json({ error: 'Staff not found' });
      return;
    }
    res.json(staff);
  } catch (err) {
    next(err);
  }
});

staffRouter.post('/', requireAuth, requirePermission('staff:write'), async (req, res, next) => {
  try {
    const input = req.body as CreateStaffInput;
    if (!input.staff_id || !input.name) {
      res.status(400).json({ error: 'staff_id and name are required' });
      return;
    }
    if (!isRole(input.role)) {
      res.status(400).json({ error: `Invalid role: ${input.role}` });
      return;
    }

    const staff = await staffService.create(input, req.user!.id);
    res.status(201).json(staff);
  } catch (err) {
    next(err);
  }
});

staffRouter.patch(
  '/:id',
  requireAuth,
  requirePermission('staff:write'),
  async (req, res, next) => {
    try {
      const patch = req.body as UpdateStaffInput;
      if (patch.role !== undefined && !isRole(patch.role)) {
        res.status(400).json({ error: `Invalid role: ${patch.role}` });
        return;
      }

      const staff = await staffService.update(req.params.id!, patch, req.user!.id);
      if (!staff) {
        res.status(404).json({ error: 'Staff not found' });
        return;
      }
      res.json(staff);
    } catch (err) {
      next(err);
    }
  },
);
