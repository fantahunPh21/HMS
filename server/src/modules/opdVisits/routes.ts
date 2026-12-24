import { Router } from 'express';
import type { Vitals } from '@hms/shared';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import {
  opdVisitsService,
  InvalidStateTransitionError,
  ClosureGateBlockedError,
  type CheckInInput,
  type TriageInput,
  type ConsultationInput,
} from './service.js';

export const opdVisitsRouter = Router();

opdVisitsRouter.get('/', requireAuth, requirePermission('opd:visit:read'), async (req, res, next) => {
  try {
    const { status, queue_type } = req.query;
    res.json(
      await opdVisitsService.listQueue(
        typeof status === 'string' ? status : undefined,
        typeof queue_type === 'string'
          ? (queue_type as Parameters<typeof opdVisitsService.listQueue>[1])
          : undefined,
      ),
    );
  } catch (err) {
    next(err);
  }
});

opdVisitsRouter.get('/check-duplicate', requireAuth, requirePermission('opd:visit:read'), async (req, res, next) => {
  try {
    const { patient_id } = req.query;
    if (!patient_id || typeof patient_id !== 'string') {
      res.status(400).json({ error: 'patient_id is required' });
      return;
    }
    const duplicate = await opdVisitsService.checkDuplicatePatientOpenToday(patient_id);
    res.json({ hasOpenEncounter: Boolean(duplicate), encounter: duplicate });
  } catch (err) {
    next(err);
  }
});

opdVisitsRouter.get(
  '/:id',
  requireAuth,
  requirePermission('opd:visit:read'),
  async (req, res, next) => {
    try {
      const visit = await opdVisitsService.getById(req.params.id!);
      if (!visit) {
        res.status(404).json({ error: 'OPD visit not found' });
        return;
      }
      res.json(visit);
    } catch (err) {
      next(err);
    }
  },
);

opdVisitsRouter.get(
  '/:id/closure-gates',
  requireAuth,
  requirePermission('opd:visit:read'),
  async (req, res, next) => {
    try {
      const gates = await opdVisitsService.checkClosureGates(req.params.id!);
      res.json(gates);
    } catch (err) {
      next(err);
    }
  },
);

opdVisitsRouter.post('/', requireAuth, requirePermission('opd:visit:create'), async (req, res, next) => {
  try {
    const input = req.body as CheckInInput;
    if (!input.patient_id) {
      res.status(400).json({ error: 'patient_id is required' });
      return;
    }

    const visit = await opdVisitsService.checkIn(input, req.user!.id);
    res.status(201).json(visit);
  } catch (err) {
    next(err);
  }
});

opdVisitsRouter.patch(
  '/:id/claim',
  requireAuth,
  requirePermission('opd:visit:read'),
  async (req, res, next) => {
    try {
      const visit = await opdVisitsService.claim(req.params.id!, req.user!.id);
      if (!visit) {
        res.status(404).json({ error: 'OPD visit not found' });
        return;
      }
      res.json(visit);
    } catch (err) {
      next(err);
    }
  },
);

opdVisitsRouter.patch(
  '/:id/unclaim',
  requireAuth,
  requirePermission('opd:visit:read'),
  async (req, res, next) => {
    try {
      const visit = await opdVisitsService.unclaim(req.params.id!, req.user!.id);
      if (!visit) {
        res.status(404).json({ error: 'OPD visit not found' });
        return;
      }
      res.json(visit);
    } catch (err) {
      next(err);
    }
  },
);

// Nurse Triage Endpoints
opdVisitsRouter.patch(
  '/:id/triage/start',
  requireAuth,
  requirePermission('opd:visit:vitals:update'),
  async (req, res, next) => {
    try {
      const visit = await opdVisitsService.startTriage(req.params.id!, req.user!.id, req.user!.role);
      res.json(visit);
    } catch (err) {
      if (err instanceof InvalidStateTransitionError) {
        res.status(400).json({ error: err.message });
        return;
      }
      next(err);
    }
  },
);

opdVisitsRouter.patch(
  '/:id/triage/complete',
  requireAuth,
  requirePermission('opd:visit:vitals:update'),
  async (req, res, next) => {
    try {
      const input = req.body as TriageInput;
      const visit = await opdVisitsService.completeTriage(req.params.id!, input, req.user!.id, req.user!.role);
      res.json(visit);
    } catch (err) {
      if (err instanceof InvalidStateTransitionError) {
        res.status(400).json({ error: err.message });
        return;
      }
      next(err);
    }
  },
);

// Doctor Consultation Endpoints
opdVisitsRouter.patch(
  '/:id/consultation/start',
  requireAuth,
  requirePermission('opd:visit:consultation:update'),
  async (req, res, next) => {
    try {
      const visit = await opdVisitsService.startConsultation(req.params.id!, req.user!.id, req.user!.role);
      res.json(visit);
    } catch (err) {
      if (err instanceof InvalidStateTransitionError) {
        res.status(400).json({ error: err.message });
        return;
      }
      next(err);
    }
  },
);

opdVisitsRouter.patch(
  '/:id/consultation/complete',
  requireAuth,
  requirePermission('opd:visit:consultation:update'),
  async (req, res, next) => {
    try {
      const input = req.body as ConsultationInput;
      const visit = await opdVisitsService.completeConsultation(req.params.id!, input, req.user!.id, req.user!.role);
      res.json(visit);
    } catch (err) {
      if (err instanceof InvalidStateTransitionError) {
        res.status(400).json({ error: err.message });
        return;
      }
      next(err);
    }
  },
);

// Closure Gates & Finalize Visit
opdVisitsRouter.patch(
  '/:id/close',
  requireAuth,
  requirePermission('opd:visit:consultation:update'),
  async (req, res, next) => {
    try {
      const { closure_notes } = req.body;
      const visit = await opdVisitsService.closeEncounter(req.params.id!, closure_notes, req.user!.id, req.user!.role);
      res.json(visit);
    } catch (err) {
      if (err instanceof ClosureGateBlockedError) {
        res.status(409).json({ error: err.message, blockers: err.blockers });
        return;
      }
      next(err);
    }
  },
);

opdVisitsRouter.patch(
  '/:id/exit',
  requireAuth,
  requirePermission('opd:visit:create'),
  async (req, res, next) => {
    try {
      const { status, reason } = req.body;
      const visit = await opdVisitsService.exitEncounter(req.params.id!, status, reason || 'Patient exit', req.user!.id, req.user!.role);
      res.json(visit);
    } catch (err) {
      if (err instanceof InvalidStateTransitionError) {
        res.status(400).json({ error: err.message });
        return;
      }
      next(err);
    }
  },
);

// Addenda on Closed Encounters
opdVisitsRouter.post(
  '/:id/addenda',
  requireAuth,
  requirePermission('opd:visit:consultation:update'),
  async (req, res, next) => {
    try {
      const { note } = req.body;
      if (!note || !note.trim()) {
        res.status(400).json({ error: 'Addendum note is required' });
        return;
      }
      const visit = await opdVisitsService.addConsultationAddendum(
        req.params.id!,
        note,
        req.user!.id,
        req.user!.staffId || 'Staff',
        req.user!.role,
      );
      res.status(201).json(visit);
    } catch (err) {
      next(err);
    }
  },
);

// Legacy routes
opdVisitsRouter.patch(
  '/:id/vitals',
  requireAuth,
  requirePermission('opd:visit:vitals:update'),
  async (req, res, next) => {
    try {
      const vitals = req.body as Vitals;
      const visit = await opdVisitsService.updateVitals(req.params.id!, vitals, req.user!.id);
      res.json(visit);
    } catch (err) {
      if (err instanceof InvalidStateTransitionError) {
        res.status(409).json({ error: err.message });
        return;
      }
      next(err);
    }
  },
);

opdVisitsRouter.patch(
  '/:id/consultation',
  requireAuth,
  requirePermission('opd:visit:consultation:update'),
  async (req, res, next) => {
    try {
      const input = req.body as ConsultationInput;
      const visit = await opdVisitsService.updateConsultation(req.params.id!, input, req.user!.id);
      res.json(visit);
    } catch (err) {
      if (err instanceof InvalidStateTransitionError) {
        res.status(409).json({ error: err.message });
        return;
      }
      next(err);
    }
  },
);
