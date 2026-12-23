import { Router } from 'express';
import type { UpdateHospitalSettingsInput } from '@hms/shared';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import { settingsService } from './service.js';

export const settingsRouter = Router();

settingsRouter.get(
  '/',
  requireAuth,
  requirePermission('settings:read'),
  async (_req, res, next) => {
    try {
      const settings = await settingsService.getSettings();
      res.json(settings);
    } catch (err) {
      next(err);
    }
  },
);

settingsRouter.patch(
  '/',
  requireAuth,
  requirePermission('settings:write'),
  async (req, res, next) => {
    try {
      const input = req.body as UpdateHospitalSettingsInput;
      const updated = await settingsService.updateSettings(input, req.user!.id);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  },
);
