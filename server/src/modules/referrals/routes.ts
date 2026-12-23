import { Router } from 'express';
import type { ReferralDirection, ReferralStatus } from '@hms/shared';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import {
  referralsService,
  ReferralNotFoundError,
  InvalidReferralStatusError,
} from './service.js';

export const referralsRouter = Router();

referralsRouter.get('/', requireAuth, requirePermission('referral:read'), async (req, res, next) => {
  try {
    const direction = req.query.direction as ReferralDirection | undefined;
    const status = req.query.status as ReferralStatus | undefined;
    const patient_id = req.query.patient_id as string | undefined;

    const referrals = await referralsService.list({ direction, status, patient_id });
    res.json(referrals);
  } catch (err) {
    next(err);
  }
});

referralsRouter.post(
  '/',
  requireAuth,
  requirePermission('referral:create'),
  async (req, res, next) => {
    try {
      const { patient_id, direction, facility, reason } = req.body ?? {};

      if (!patient_id || typeof patient_id !== 'string') {
        res.status(400).json({ error: 'patient_id is required' });
        return;
      }
      if (direction !== 'in' && direction !== 'out') {
        res.status(400).json({ error: 'direction must be "in" or "out"' });
        return;
      }
      if (!facility || typeof facility !== 'string' || !facility.trim()) {
        res.status(400).json({ error: 'facility is required' });
        return;
      }

      const referral = await referralsService.create(
        { patient_id, direction, facility, reason },
        req.user!.id,
      );

      res.status(201).json(referral);
    } catch (err) {
      next(err);
    }
  },
);

referralsRouter.get(
  '/:id',
  requireAuth,
  requirePermission('referral:read'),
  async (req, res, next) => {
    try {
      const referral = await referralsService.getById(req.params.id!);
      if (!referral) {
        res.status(404).json({ error: 'Referral not found' });
        return;
      }
      res.json(referral);
    } catch (err) {
      next(err);
    }
  },
);

referralsRouter.patch(
  '/:id/status',
  requireAuth,
  requirePermission('referral:update'),
  async (req, res, next) => {
    try {
      const { status } = req.body ?? {};
      if (!status || typeof status !== 'string') {
        res.status(400).json({ error: 'status is required' });
        return;
      }

      const updated = await referralsService.updateStatus(
        req.params.id!,
        status as ReferralStatus,
        req.user!.id,
      );

      res.json(updated);
    } catch (err) {
      if (err instanceof ReferralNotFoundError) {
        res.status(404).json({ error: err.message });
        return;
      }
      if (err instanceof InvalidReferralStatusError) {
        res.status(400).json({ error: err.message });
        return;
      }
      next(err);
    }
  },
);
