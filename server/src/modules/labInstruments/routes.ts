import { Router } from 'express';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import {
  labInstrumentsService,
  QcFailureBlockingError,
  type CreateInstrumentInput,
  type CreateMappingInput,
  type RecordQcRunInput,
} from './service.js';

export const labInstrumentsRouter = Router();

// Instruments Master
labInstrumentsRouter.get(
  '/instruments',
  requireAuth,
  requirePermission('lab:order:read'),
  async (req, res, next) => {
    try {
      res.json(await labInstrumentsService.listInstruments());
    } catch (err) {
      next(err);
    }
  },
);

labInstrumentsRouter.post(
  '/instruments',
  requireAuth,
  requirePermission('settings:write'),
  async (req, res, next) => {
    try {
      const inst = await labInstrumentsService.createInstrument(req.body as CreateInstrumentInput, req.user!.id);
      res.status(201).json(inst);
    } catch (err) {
      next(err);
    }
  },
);

labInstrumentsRouter.patch(
  '/instruments/:id/status',
  requireAuth,
  requirePermission('lab:result:enter'),
  async (req, res, next) => {
    try {
      const { status } = req.body;
      if (!status) {
        res.status(400).json({ error: 'Status is required' });
        return;
      }
      const updated = await labInstrumentsService.updateStatus(req.params.id!, status, req.user!.id);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  },
);

// Test Mappings
labInstrumentsRouter.get(
  '/mappings',
  requireAuth,
  requirePermission('lab:order:read'),
  async (req, res, next) => {
    try {
      const { test_type } = req.query;
      res.json(await labInstrumentsService.listMappings(typeof test_type === 'string' ? test_type : undefined));
    } catch (err) {
      next(err);
    }
  },
);

labInstrumentsRouter.post(
  '/mappings',
  requireAuth,
  requirePermission('settings:write'),
  async (req, res, next) => {
    try {
      const mapping = await labInstrumentsService.createMapping(req.body as CreateMappingInput, req.user!.id);
      res.status(201).json(mapping);
    } catch (err) {
      next(err);
    }
  },
);

// Quality Control (QC)
labInstrumentsRouter.get(
  '/qc/materials',
  requireAuth,
  requirePermission('lab:order:read'),
  async (req, res, next) => {
    try {
      const { instrument_id } = req.query;
      res.json(await labInstrumentsService.listQcMaterials(typeof instrument_id === 'string' ? instrument_id : undefined));
    } catch (err) {
      next(err);
    }
  },
);

labInstrumentsRouter.get(
  '/qc/runs',
  requireAuth,
  requirePermission('lab:order:read'),
  async (req, res, next) => {
    try {
      const { instrument_id, test_type } = req.query;
      res.json(
        await labInstrumentsService.listQcRuns(
          typeof instrument_id === 'string' ? instrument_id : undefined,
          typeof test_type === 'string' ? test_type : undefined,
        ),
      );
    } catch (err) {
      next(err);
    }
  },
);

labInstrumentsRouter.post(
  '/qc/runs',
  requireAuth,
  requirePermission('lab:result:enter'),
  async (req, res, next) => {
    try {
      const qcRun = await labInstrumentsService.recordQcRun(req.body as RecordQcRunInput, req.user!.id);
      res.status(201).json(qcRun);
    } catch (err) {
      next(err);
    }
  },
);

labInstrumentsRouter.patch(
  '/qc/runs/:id/sign-off',
  requireAuth,
  requirePermission('settings:write'), // Senior Lab Tech / Admin privilege
  async (req, res, next) => {
    try {
      const { corrective_action } = req.body;
      if (!corrective_action) {
        res.status(400).json({ error: 'Corrective action description is required' });
        return;
      }
      const updated = await labInstrumentsService.signOffQcViolation(req.params.id!, corrective_action, req.user!.id);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  },
);

// Specimen Tracking
labInstrumentsRouter.get(
  '/specimens/:specimenId',
  requireAuth,
  requirePermission('lab:order:read'),
  async (req, res, next) => {
    try {
      const specimen = await labInstrumentsService.ensureSpecimen(req.params.specimenId!, 'whole_blood', req.user!.id);
      res.json(specimen);
    } catch (err) {
      next(err);
    }
  },
);

labInstrumentsRouter.post(
  '/specimens/:specimenId/events',
  requireAuth,
  requirePermission('lab:sample:collect'),
  async (req, res, next) => {
    try {
      const { event, location, notes } = req.body;
      const log = await labInstrumentsService.logSpecimenEvent(req.params.specimenId!, event, location, notes, req.user!.id);
      res.status(201).json(log);
    } catch (err) {
      next(err);
    }
  },
);

labInstrumentsRouter.post(
  '/specimens/:specimenId/storage',
  requireAuth,
  requirePermission('lab:sample:collect'),
  async (req, res, next) => {
    try {
      const { rack_id, rack_position, storage_location } = req.body;
      const stored = await labInstrumentsService.updateSpecimenStorage(
        req.params.specimenId!,
        rack_id,
        rack_position,
        storage_location,
        req.user!.id,
      );
      res.json(stored);
    } catch (err) {
      next(err);
    }
  },
);

// Microbiology Cultures & AST
labInstrumentsRouter.get(
  '/microbiology/:orderId',
  requireAuth,
  requirePermission('lab:order:read'),
  async (req, res, next) => {
    try {
      const culture = await labInstrumentsService.getCultureByOrderId(req.params.orderId!);
      res.json(culture || null);
    } catch (err) {
      next(err);
    }
  },
);

labInstrumentsRouter.post(
  '/microbiology/:orderId',
  requireAuth,
  requirePermission('lab:result:enter'),
  async (req, res, next) => {
    try {
      const saved = await labInstrumentsService.saveCultureRecord(req.params.orderId!, req.body, req.user!.id);
      res.json(saved);
    } catch (err) {
      next(err);
    }
  },
);

// Maintenance & Calibration
labInstrumentsRouter.get(
  '/maintenance',
  requireAuth,
  requirePermission('lab:order:read'),
  async (req, res, next) => {
    try {
      const { instrument_id } = req.query;
      res.json(await labInstrumentsService.listMaintenanceLogs(typeof instrument_id === 'string' ? instrument_id : undefined));
    } catch (err) {
      next(err);
    }
  },
);

labInstrumentsRouter.post(
  '/maintenance',
  requireAuth,
  requirePermission('lab:result:enter'),
  async (req, res, next) => {
    try {
      const { instrument_id, task_type, task_name, status, notes } = req.body;
      const log = await labInstrumentsService.logMaintenance(
        instrument_id,
        task_type,
        task_name,
        status,
        notes,
        req.user!.id,
      );
      res.status(201).json(log);
    } catch (err) {
      next(err);
    }
  },
);

// Interface Message Drop & Simulator
labInstrumentsRouter.post(
  '/interface/ingest',
  requireAuth,
  requirePermission('lab:result:enter'),
  async (req, res, next) => {
    try {
      const { instrument_id, raw_payload, protocol } = req.body;
      const result = await labInstrumentsService.ingestInterfacePayload(
        instrument_id,
        raw_payload,
        protocol || 'hl7',
        req.user!.id,
      );
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  },
);
