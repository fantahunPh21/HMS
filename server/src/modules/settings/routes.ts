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

settingsRouter.get(
  '/fees',
  requireAuth,
  requirePermission('settings:read'),
  async (_req, res, next) => {
    try {
      res.json(await settingsService.listServiceFees());
    } catch (err) {
      next(err);
    }
  },
);

settingsRouter.post(
  '/fees',
  requireAuth,
  requirePermission('settings:write'),
  async (req, res, next) => {
    try {
      const { service_code, service_name, category, unit_price } = req.body ?? {};
      if (!service_code || !service_name || unit_price === undefined || Number(unit_price) < 0) {
        res.status(400).json({ error: 'service_code, service_name, and non-negative unit_price are required' });
        return;
      }
      const created = await settingsService.createServiceFee(
        { service_code, service_name, category, unit_price: Number(unit_price) },
        req.user!.id,
      );
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  },
);

settingsRouter.patch(
  '/fees/:id',
  requireAuth,
  requirePermission('settings:write'),
  async (req, res, next) => {
    try {
      const updated = await settingsService.updateServiceFee(
        req.params.id!,
        req.body ?? {},
        req.user!.id,
      );
      if (!updated) {
        res.status(404).json({ error: 'Service fee not found' });
        return;
      }
      res.json(updated);
    } catch (err) {
      next(err);
    }
  },
);

settingsRouter.delete(
  '/fees/:id',
  requireAuth,
  requirePermission('settings:write'),
  async (req, res, next) => {
    try {
      const deleted = await settingsService.deleteServiceFee(req.params.id!, req.user!.id);
      if (!deleted) {
        res.status(404).json({ error: 'Service fee not found' });
        return;
      }
      res.json({ success: true });
    } catch (err) {
      next(err);
    }
  },
);
