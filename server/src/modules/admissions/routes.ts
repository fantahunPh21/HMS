import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import {
  admissionsService,
  AlreadyDischargedError,
  BedNotAvailableError,
  PatientAlreadyAdmittedError,
  type AdmitInput,
  type CreateAdmissionOrderInput,
  type TransferBedInput,
  type VitalsObservationInput,
  type NursingNoteInput,
  type ProgressNoteInput,
  type CreateInpatientMedOrderInput,
  type AdministerMarDoseInput,
  type DischargeInput,
} from './service.js';

export const admissionsRouter = Router();

// ----------------------------------------------------------------------------
// 1. Admission Orders
// ----------------------------------------------------------------------------
admissionsRouter.post(
  '/orders',
  requireAuth,
  requirePermission('admission:order:create'),
  async (req, res, next) => {
    try {
      const input = req.body as CreateAdmissionOrderInput;
      if (!input.patient_id || !input.clinical_indication) {
        res.status(400).json({ error: 'patient_id and clinical_indication are required' });
        return;
      }
      const order = await admissionsService.createAdmissionOrder(input, req.user!.id);
      res.status(201).json(order);
    } catch (err) {
      next(err);
    }
  },
);

admissionsRouter.get(
  '/orders/pending',
  requireAuth,
  requirePermission('admission:read'),
  async (_req, res, next) => {
    try {
      res.json(await admissionsService.listPendingAdmissionOrders());
    } catch (err) {
      next(err);
    }
  },
);

// ----------------------------------------------------------------------------
// 2. Active Admissions & Details
// ----------------------------------------------------------------------------
admissionsRouter.get(
  '/',
  requireAuth,
  requirePermission('admission:read'),
  async (_req, res, next) => {
    try {
      res.json(await admissionsService.listActive());
    } catch (err) {
      next(err);
    }
  },
);

admissionsRouter.get(
  '/:id',
  requireAuth,
  requirePermission('admission:read'),
  async (req, res, next) => {
    try {
      const admission = await admissionsService.getById(req.params.id!);
      if (!admission) {
        res.status(404).json({ error: 'Admission not found' });
        return;
      }
      res.json(admission);
    } catch (err) {
      next(err);
    }
  },
);

admissionsRouter.post(
  '/',
  requireAuth,
  requirePermission('admission:create'),
  async (req, res, next) => {
    try {
      const input = req.body as AdmitInput;
      if (!input.patient_id || !input.bed_id) {
        res.status(400).json({ error: 'patient_id and bed_id are required' });
        return;
      }

      const admission = await admissionsService.admit(input, req.user!.id);
      res.status(201).json(admission);
    } catch (err) {
      if (err instanceof BedNotAvailableError || err instanceof PatientAlreadyAdmittedError) {
        res.status(409).json({ error: err.message });
        return;
      }
      next(err);
    }
  },
);

// ----------------------------------------------------------------------------
// 3. Bed Transfers & Bed Cleaning
// ----------------------------------------------------------------------------
admissionsRouter.post(
  '/:id/transfer',
  requireAuth,
  requirePermission('admission:transfer'),
  async (req, res, next) => {
    try {
      const input = req.body as TransferBedInput;
      if (!input.destination_bed_id || !input.destination_ward_id) {
        res.status(400).json({ error: 'destination_bed_id and destination_ward_id are required' });
        return;
      }
      const updated = await admissionsService.transferBed(req.params.id!, input, req.user!.id);
      res.json(updated);
    } catch (err) {
      if (err instanceof BedNotAvailableError || err instanceof AlreadyDischargedError) {
        res.status(409).json({ error: err.message });
        return;
      }
      next(err);
    }
  },
);

admissionsRouter.post(
  '/beds/:bedId/cleaning',
  requireAuth,
  requirePermission('bed:clean'),
  async (req, res, next) => {
    try {
      const { action } = req.body as { action: 'request_cleaning' | 'start_cleaning' | 'complete_cleaning' };
      if (!action) {
        res.status(400).json({ error: 'action is required' });
        return;
      }
      const bed = await admissionsService.updateBedCleaningStatus(req.params.bedId!, action, req.user!.id);
      res.json(bed);
    } catch (err) {
      next(err);
    }
  },
);

// ----------------------------------------------------------------------------
// 4. Normalized Clinical Charting (Vitals, Nursing, Rounds)
// ----------------------------------------------------------------------------
admissionsRouter.post(
  '/:id/vitals-observations',
  requireAuth,
  requirePermission('admission:chart:vitals'),
  async (req, res, next) => {
    try {
      const input = req.body as VitalsObservationInput;
      if (!input.vitals) {
        res.status(400).json({ error: 'vitals object is required' });
        return;
      }
      const observation = await admissionsService.addVitalsObservation(req.params.id!, input, req.user!.id);
      res.status(201).json(observation);
    } catch (err) {
      if (err instanceof AlreadyDischargedError) {
        res.status(409).json({ error: err.message });
        return;
      }
      next(err);
    }
  },
);

admissionsRouter.post(
  '/:id/nursing-notes',
  requireAuth,
  requirePermission('admission:chart:nursing'),
  async (req, res, next) => {
    try {
      const input = req.body as NursingNoteInput;
      if (!input.note) {
        res.status(400).json({ error: 'note is required' });
        return;
      }
      const note = await admissionsService.addNursingNote(req.params.id!, input, req.user!.id);
      res.status(201).json(note);
    } catch (err) {
      if (err instanceof AlreadyDischargedError) {
        res.status(409).json({ error: err.message });
        return;
      }
      next(err);
    }
  },
);

admissionsRouter.post(
  '/:id/progress-notes',
  requireAuth,
  requirePermission('admission:chart:rounds'),
  async (req, res, next) => {
    try {
      const input = req.body as ProgressNoteInput;
      if (!input.assessment || !input.plan) {
        res.status(400).json({ error: 'assessment and plan are required' });
        return;
      }
      const note = await admissionsService.addProgressNote(req.params.id!, input, req.user!.id);
      res.status(201).json(note);
    } catch (err) {
      if (err instanceof AlreadyDischargedError) {
        res.status(409).json({ error: err.message });
        return;
      }
      next(err);
    }
  },
);

admissionsRouter.get(
  '/:id/timeline',
  requireAuth,
  requirePermission('admission:read'),
  async (req, res, next) => {
    try {
      res.json(await admissionsService.getAdmissionChartTimeline(req.params.id!));
    } catch (err) {
      next(err);
    }
  },
);

// ----------------------------------------------------------------------------
// 5. Inpatient Medication Orders & MAR
// ----------------------------------------------------------------------------
admissionsRouter.post(
  '/:id/med-orders',
  requireAuth,
  requirePermission('admission:chart:rounds'),
  async (req, res, next) => {
    try {
      const input = req.body as CreateInpatientMedOrderInput;
      if (!input.drug_name || !input.dosage || !input.frequency) {
        res.status(400).json({ error: 'drug_name, dosage, and frequency are required' });
        return;
      }
      const order = await admissionsService.createInpatientMedOrder(req.params.id!, input, req.user!.id);
      res.status(201).json(order);
    } catch (err) {
      if (err instanceof AlreadyDischargedError) {
        res.status(409).json({ error: err.message });
        return;
      }
      next(err);
    }
  },
);

admissionsRouter.get(
  '/:id/med-orders',
  requireAuth,
  requirePermission('admission:read'),
  async (req, res, next) => {
    try {
      res.json(await admissionsService.listInpatientMedOrders(req.params.id!));
    } catch (err) {
      next(err);
    }
  },
);

admissionsRouter.post(
  '/:id/mar',
  requireAuth,
  requirePermission('admission:mar:administer'),
  async (req, res, next) => {
    try {
      const input = req.body as AdministerMarDoseInput;
      if (!input.order_id || !input.scheduled_time || !input.status) {
        res.status(400).json({ error: 'order_id, scheduled_time, and status are required' });
        return;
      }
      const mar = await admissionsService.recordMarAdministration(req.params.id!, input, req.user!.id);
      res.status(201).json(mar);
    } catch (err) {
      next(err);
    }
  },
);

admissionsRouter.get(
  '/:id/mar',
  requireAuth,
  requirePermission('admission:read'),
  async (req, res, next) => {
    try {
      res.json(await admissionsService.listMarAdministrations(req.params.id!));
    } catch (err) {
      next(err);
    }
  },
);

// ----------------------------------------------------------------------------
// 6. Discharge Clearance & Discharge
// ----------------------------------------------------------------------------
admissionsRouter.get(
  '/:id/clearance-gates',
  requireAuth,
  requirePermission('admission:read'),
  async (req, res, next) => {
    try {
      res.json(await admissionsService.getDischargeClearance(req.params.id!));
    } catch (err) {
      next(err);
    }
  },
);

admissionsRouter.patch(
  '/:id/discharge',
  requireAuth,
  requirePermission('admission:discharge'),
  async (req, res, next) => {
    try {
      const input = req.body as DischargeInput;
      if (!input.discharge_summary || !input.discharge_type) {
        res.status(400).json({ error: 'discharge_summary and discharge_type are required' });
        return;
      }

      const admission = await admissionsService.discharge(req.params.id!, input, req.user!.id);
      if (!admission) {
        res.status(404).json({ error: 'Admission not found' });
        return;
      }
      res.json(admission);
    } catch (err) {
      if (err instanceof AlreadyDischargedError) {
        res.status(409).json({ error: err.message });
        return;
      }
      next(err);
    }
  },
);

// ----------------------------------------------------------------------------
// 7. SBAR Handovers
// ----------------------------------------------------------------------------
admissionsRouter.post(
  '/handovers',
  requireAuth,
  requirePermission('ipd:handover'),
  async (req, res, next) => {
    try {
      const input = req.body;
      if (!input.ward_id || !input.shift_date || !input.shift_type || !input.situation) {
        res.status(400).json({ error: 'ward_id, shift_date, shift_type, and situation are required' });
        return;
      }
      const handover = await admissionsService.createSbarHandover(input, req.user!.id);
      res.status(201).json(handover);
    } catch (err) {
      next(err);
    }
  },
);

admissionsRouter.patch(
  '/handovers/:id/ack',
  requireAuth,
  requirePermission('ipd:handover'),
  async (req, res, next) => {
    try {
      const handover = await admissionsService.acknowledgeSbarHandover(req.params.id!, req.user!.id);
      res.json(handover);
    } catch (err) {
      next(err);
    }
  },
);

admissionsRouter.get(
  '/handovers/ward/:wardId',
  requireAuth,
  requirePermission('ipd:handover'),
  async (req, res, next) => {
    try {
      res.json(await admissionsService.listWardHandovers(req.params.wardId!));
    } catch (err) {
      next(err);
    }
  },
);
