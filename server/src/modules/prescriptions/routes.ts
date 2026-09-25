import { Router } from 'express';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import {
  prescriptionsService,
  AlreadyDispensedError,
  InsufficientStockError,
  UnknownItemCodeError,
  type CreatePrescriptionInput,
} from './service.js';

export const prescriptionsRouter = Router();

prescriptionsRouter.get(
  '/',
  requireAuth,
  requirePermission('prescription:read'),
  async (req, res, next) => {
    try {
      const { status } = req.query;
      res.json(await prescriptionsService.list(typeof status === 'string' ? status : undefined));
    } catch (err) {
      next(err);
    }
  },
);

prescriptionsRouter.get(
  '/:id',
  requireAuth,
  requirePermission('prescription:read'),
  async (req, res, next) => {
    try {
      const prescription = await prescriptionsService.getById(req.params.id!);
      if (!prescription) {
        res.status(404).json({ error: 'Prescription not found' });
        return;
      }
      res.json(prescription);
    } catch (err) {
      next(err);
    }
  },
);

prescriptionsRouter.post(
  '/',
  requireAuth,
  requirePermission('prescription:create'),
  async (req, res, next) => {
    try {
      const input = req.body as CreatePrescriptionInput;
      if (!input.items || input.items.length === 0) {
        res.status(400).json({ error: 'At least one item is required' });
        return;
      }
      if (!input.visit_id && !input.admission_id) {
        res.status(400).json({ error: 'visit_id or admission_id is required' });
        return;
      }

      const prescription = await prescriptionsService.create(input, req.user!.id);
      res.status(201).json(prescription);
    } catch (err) {
      if (err instanceof UnknownItemCodeError) {
        res.status(400).json({ error: err.message, unknownItemCodes: err.itemCodes });
        return;
      }
      next(err);
    }
  },
);

prescriptionsRouter.patch(
  '/:id/dispense',
  requireAuth,
  requirePermission('pharmacy:prescription:dispense'),
  async (req, res, next) => {
    try {
      const prescription = await prescriptionsService.dispense(req.params.id!, req.user!.id);
      if (!prescription) {
        res.status(404).json({ error: 'Prescription not found' });
        return;
      }
      res.json(prescription);
    } catch (err) {
      if (err instanceof AlreadyDispensedError) {
        res.status(409).json({ error: err.message });
        return;
      }
      if (err instanceof InsufficientStockError) {
        res.status(400).json({ error: err.message, shortages: err.shortages });
        return;
      }
      next(err);
    }
  },
);
