import { Router } from 'express';
import { isDepartmentType } from '@hms/shared';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import { departmentsService, type CreateDepartmentInput } from './service.js';

export const departmentsRouter = Router();

departmentsRouter.get(
  '/',
  requireAuth,
  requirePermission('department:read'),
  async (_req, res, next) => {
    try {
      res.json(await departmentsService.list());
    } catch (err) {
      next(err);
    }
  },
);

departmentsRouter.post(
  '/',
  requireAuth,
  requirePermission('department:write'),
  async (req, res, next) => {
    try {
      const input = req.body as CreateDepartmentInput;
      if (!input.name) {
        res.status(400).json({ error: 'name is required' });
        return;
      }
      if (!isDepartmentType(input.type)) {
        res.status(400).json({ error: `Invalid department type: ${input.type}` });
        return;
      }

      const department = await departmentsService.create(input, req.user!.id);
      res.status(201).json(department);
    } catch (err) {
      next(err);
    }
  },
);

departmentsRouter.patch(
  '/:id',
  requireAuth,
  requirePermission('department:write'),
  async (req, res, next) => {
    try {
      const patch = req.body as Partial<CreateDepartmentInput>;
      if (patch.name !== undefined && !patch.name.trim()) {
        res.status(400).json({ error: 'name cannot be empty' });
        return;
      }
      if (patch.type !== undefined && !isDepartmentType(patch.type)) {
        res.status(400).json({ error: `Invalid department type: ${patch.type}` });
        return;
      }

      const updated = await departmentsService.update(req.params.id!, patch, req.user!.id);
      if (!updated) {
        res.status(404).json({ error: 'Department not found' });
        return;
      }
      res.json(updated);
    } catch (err) {
      next(err);
    }
  },
);
