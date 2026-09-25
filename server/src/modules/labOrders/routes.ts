import { Router } from 'express';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import {
  labOrdersService,
  AlreadyCollectedError,
  AlreadyResultedError,
  SampleNotCollectedError,
  type CreateLabOrderInput,
  type EnterResultInput,
} from './service.js';

export const labOrdersRouter = Router();

labOrdersRouter.get(
  '/',
  requireAuth,
  requirePermission('lab:order:read'),
  async (req, res, next) => {
    try {
      const { status } = req.query;
      res.json(await labOrdersService.listQueue(typeof status === 'string' ? status : undefined));
    } catch (err) {
      next(err);
    }
  },
);

labOrdersRouter.get(
  '/:id',
  requireAuth,
  requirePermission('lab:order:read'),
  async (req, res, next) => {
    try {
      const order = await labOrdersService.getById(req.params.id!);
      if (!order) {
        res.status(404).json({ error: 'Lab order not found' });
        return;
      }
      res.json(order);
    } catch (err) {
      next(err);
    }
  },
);

labOrdersRouter.post(
  '/',
  requireAuth,
  requirePermission('lab:order:create'),
  async (req, res, next) => {
    try {
      const input = req.body as CreateLabOrderInput;
      if (!input.test_type) {
        res.status(400).json({ error: 'test_type is required' });
        return;
      }
      if (!input.visit_id && !input.admission_id) {
        res.status(400).json({ error: 'visit_id or admission_id is required' });
        return;
      }

      const order = await labOrdersService.create(input, req.user!.id);
      res.status(201).json(order);
    } catch (err) {
      next(err);
    }
  },
);

labOrdersRouter.patch(
  '/:id/claim',
  requireAuth,
  requirePermission('lab:order:read'),
  async (req, res, next) => {
    try {
      const order = await labOrdersService.claim(req.params.id!, req.user!.id);
      if (!order) {
        res.status(404).json({ error: 'Lab order not found' });
        return;
      }
      res.json(order);
    } catch (err) {
      next(err);
    }
  },
);

labOrdersRouter.patch(
  '/:id/unclaim',
  requireAuth,
  requirePermission('lab:order:read'),
  async (req, res, next) => {
    try {
      const order = await labOrdersService.unclaim(req.params.id!, req.user!.id);
      if (!order) {
        res.status(404).json({ error: 'Lab order not found' });
        return;
      }
      res.json(order);
    } catch (err) {
      next(err);
    }
  },
);

labOrdersRouter.patch(
  '/:id/collect',
  requireAuth,
  requirePermission('lab:sample:collect'),
  async (req, res, next) => {
    try {
      const order = await labOrdersService.collect(req.params.id!, req.user!.id);
      if (!order) {
        res.status(404).json({ error: 'Lab order not found' });
        return;
      }
      res.json(order);
    } catch (err) {
      if (err instanceof AlreadyCollectedError) {
        res.status(409).json({ error: err.message });
        return;
      }
      next(err);
    }
  },
);

labOrdersRouter.patch(
  '/:id/reject',
  requireAuth,
  requirePermission('lab:sample:collect'),
  async (req, res, next) => {
    try {
      const { reason } = req.body as { reason?: string };
      if (!reason) {
        res.status(400).json({ error: 'rejection reason is required' });
        return;
      }
      const order = await labOrdersService.rejectSample(req.params.id!, reason, req.user!.id);
      if (!order) {
        res.status(404).json({ error: 'Lab order not found' });
        return;
      }
      res.json(order);
    } catch (err) {
      next(err);
    }
  },
);

labOrdersRouter.patch(
  '/:id/result',
  requireAuth,
  requirePermission('lab:result:enter'),
  async (req, res, next) => {
    try {
      const input = req.body as EnterResultInput;
      if (!input.result) {
        res.status(400).json({ error: 'result is required' });
        return;
      }

      const order = await labOrdersService.enterResult(req.params.id!, input, req.user!.id);
      if (!order) {
        res.status(404).json({ error: 'Lab order not found' });
        return;
      }
      res.json(order);
    } catch (err) {
      if (err instanceof AlreadyResultedError) {
        res.status(409).json({ error: err.message });
        return;
      }
      if (err instanceof SampleNotCollectedError) {
        res.status(400).json({ error: err.message });
        return;
      }
      next(err);
    }
  },
);

labOrdersRouter.patch(
  '/:id/verify',
  requireAuth,
  requirePermission('lab:result:enter'),
  async (req, res, next) => {
    try {
      const order = await labOrdersService.verifyResult(req.params.id!, req.user!.id);
      if (!order) {
        res.status(404).json({ error: 'Lab order not found' });
        return;
      }
      res.json(order);
    } catch (err) {
      next(err);
    }
  },
);

labOrdersRouter.patch(
  '/:id/review',
  requireAuth,
  requirePermission('lab:order:read'),
  async (req, res, next) => {
    try {
      const order = await labOrdersService.reviewResult(req.params.id!, req.user!.id);
      if (!order) {
        res.status(404).json({ error: 'Lab order not found' });
        return;
      }
      res.json(order);
    } catch (err) {
      next(err);
    }
  },
);

