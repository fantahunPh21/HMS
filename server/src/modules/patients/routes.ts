import { Router } from 'express';
import { DEFAULT_ROLE_PERMISSIONS } from '@hms/shared';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import {
  patientsService,
  SuspectedDuplicatePatientError,
  InvalidMergeError,
  type CreatePatientInput,
  type UpdatePatientInput,
  type QuickRegisterUnidentifiedInput,
} from './service.js';

export const patientsRouter = Router();

patientsRouter.get('/', requireAuth, requirePermission('patient:read'), async (req, res, next) => {
  try {
    const { mrn, name, phone, unmask } = req.query;
    res.json(
      await patientsService.search(
        {
          mrn: typeof mrn === 'string' ? mrn : undefined,
          name: typeof name === 'string' ? name : undefined,
          phone: typeof phone === 'string' ? phone : undefined,
        },
        unmask !== 'true',
      ),
    );
  } catch (err) {
    next(err);
  }
});

patientsRouter.post('/check-duplicates', requireAuth, requirePermission('patient:write'), async (req, res, next) => {
  try {
    const { full_name, phone, date_of_birth } = req.body;
    if (!full_name) {
      res.status(400).json({ error: 'full_name is required' });
      return;
    }
    const matches = await patientsService.checkPotentialDuplicates(full_name, phone, date_of_birth);
    res.json({ matches, hasMatches: matches.length > 0 });
  } catch (err) {
    next(err);
  }
});

patientsRouter.post('/quick-unidentified', requireAuth, requirePermission('patient:write'), async (req, res, next) => {
  try {
    const input = req.body as QuickRegisterUnidentifiedInput;
    const patient = await patientsService.quickRegisterUnidentified(input, req.user!.id);
    res.status(201).json(patient);
  } catch (err) {
    next(err);
  }
});

// Validate Merge Safeguards
patientsRouter.post('/merge/validate', requireAuth, requirePermission('patient:merge'), async (req, res, next) => {
  try {
    const { survivor_id, retired_id } = req.body;
    if (!survivor_id || !retired_id) {
      res.status(400).json({ error: 'survivor_id and retired_id are required' });
      return;
    }
    const result = await patientsService.validateMergeSafeguards(survivor_id, retired_id);
    res.json(result);
  } catch (err) {
    if (err instanceof InvalidMergeError) {
      res.status(400).json({ error: err.message });
      return;
    }
    next(err);
  }
});

// Perform Audited Reversible Merge
patientsRouter.post('/merge', requireAuth, requirePermission('patient:merge'), async (req, res, next) => {
  try {
    const { survivor_id, retired_id, reason, second_approver_id } = req.body;
    if (!survivor_id || !retired_id || !reason) {
      res.status(400).json({ error: 'survivor_id, retired_id, and reason are required' });
      return;
    }

    const merged = await patientsService.mergePatients(survivor_id, retired_id, reason, req.user!.id, second_approver_id);
    res.json(merged);
  } catch (err) {
    if (err instanceof InvalidMergeError) {
      res.status(400).json({ error: err.message });
      return;
    }
    next(err);
  }
});

// Reversible Unmerge
patientsRouter.post('/unmerge', requireAuth, requirePermission('patient:unmerge'), async (req, res, next) => {
  try {
    const { merge_id, reason } = req.body;
    if (!merge_id || !reason) {
      res.status(400).json({ error: 'merge_id and reason are required' });
      return;
    }

    const result = await patientsService.unmergePatients(merge_id, reason, req.user!.id);
    res.json(result);
  } catch (err) {
    if (err instanceof InvalidMergeError) {
      res.status(400).json({ error: err.message });
      return;
    }
    next(err);
  }
});

patientsRouter.get(
  '/:id',
  requireAuth,
  requirePermission('patient:read'),
  async (req, res, next) => {
    try {
      const patient = await patientsService.getById(req.params.id!);
      if (!patient) {
        res.status(404).json({ error: 'Patient not found' });
        return;
      }
      res.json(patient);
    } catch (err) {
      next(err);
    }
  },
);

// Longitudinal EMR Profile
patientsRouter.get(
  '/:id/emr',
  requireAuth,
  requirePermission('patient:read'),
  async (req, res, next) => {
    try {
      const userPermissions = DEFAULT_ROLE_PERMISSIONS[req.user!.role] || [];
      const canReadSensitive = userPermissions.includes('emr:read:sensitive');
      const emr = await patientsService.getEmrRecord(req.params.id!, {
        id: req.user!.id,
        name: req.user!.staffId || req.user!.id,
        role: req.user!.role,
        canReadSensitive,
      });
      if (!emr) {
        res.status(404).json({ error: 'Patient not found' });
        return;
      }
      res.json(emr);
    } catch (err) {
      next(err);
    }
  },
);

// Break-glass Access Log
patientsRouter.post('/:id/break-glass', requireAuth, requirePermission('emr:break_glass'), async (req, res, next) => {
  try {
    const { reason, section } = req.body;
    if (!reason) {
      res.status(400).json({ error: 'reason is required for break-glass access' });
      return;
    }
    await patientsService.logChartAccess(
      req.params.id!,
      req.user!.id,
      req.user!.staffId || req.user!.id,
      req.user!.role,
      section || 'sensitive_clinical_record',
      reason,
      true,
    );
    res.json({ success: true, message: 'Break-glass access granted and logged' });
  } catch (err) {
    next(err);
  }
});

// Curated Problems CRUD
patientsRouter.post('/:id/problems', requireAuth, requirePermission('emr:problem:write'), async (req, res, next) => {
  try {
    const { diagnosis_code, diagnosis_title, status, onset_date, notes } = req.body;
    if (!diagnosis_code) {
      res.status(400).json({ error: 'diagnosis_code is required' });
      return;
    }
    const problem = await patientsService.addCuratedProblem(
      req.params.id!,
      { diagnosis_code, diagnosis_title, status, onset_date, notes },
      req.user!.id,
      req.user!.staffId || req.user!.id,
    );
    res.status(201).json(problem);
  } catch (err) {
    next(err);
  }
});

patientsRouter.patch('/problems/:problemId', requireAuth, requirePermission('emr:problem:write'), async (req, res, next) => {
  try {
    const { status, notes } = req.body;
    if (!status) {
      res.status(400).json({ error: 'status is required' });
      return;
    }
    const updated = await patientsService.updateCuratedProblemStatus(req.params.problemId!, status, notes, req.user!.id);
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// Clinical Notes & Addenda
patientsRouter.post('/:id/notes', requireAuth, requirePermission('emr:note:sign'), async (req, res, next) => {
  try {
    const { encounter_type, encounter_id, title, note_type, content, is_sensitive, sensitive_category, is_draft } = req.body;
    if (!title || !content) {
      res.status(400).json({ error: 'title and content are required' });
      return;
    }
    const note = await patientsService.createClinicalNote(
      req.params.id!,
      { encounter_type, encounter_id, title, note_type, content, is_sensitive, sensitive_category, is_draft },
      req.user!.id,
      req.user!.staffId || req.user!.id,
      req.user!.role,
    );
    res.status(201).json(note);
  } catch (err) {
    next(err);
  }
});

patientsRouter.post('/notes/:noteId/sign', requireAuth, requirePermission('emr:note:sign'), async (req, res, next) => {
  try {
    const note = await patientsService.signClinicalNote(req.params.noteId!, req.user!.id);
    res.json(note);
  } catch (err) {
    next(err);
  }
});

patientsRouter.post('/notes/:noteId/addenda', requireAuth, requirePermission('emr:note:amend'), async (req, res, next) => {
  try {
    const { content } = req.body;
    if (!content) {
      res.status(400).json({ error: 'content is required' });
      return;
    }
    const addendum = await patientsService.addNoteAddendum(req.params.noteId!, content, req.user!.id, req.user!.staffId);
    res.status(201).json(addendum);
  } catch (err) {
    next(err);
  }
});

// Immunizations
patientsRouter.post('/:id/immunizations', requireAuth, requirePermission('emr:history:write'), async (req, res, next) => {
  try {
    const record = await patientsService.addImmunization(req.params.id!, req.body, req.user!.id);
    res.status(201).json(record);
  } catch (err) {
    next(err);
  }
});

// Past History
patientsRouter.post('/:id/past-history', requireAuth, requirePermission('emr:history:write'), async (req, res, next) => {
  try {
    const item = await patientsService.addPastHistory(req.params.id!, req.body, req.user!.id);
    res.status(201).json(item);
  } catch (err) {
    next(err);
  }
});

// Care Alerts
patientsRouter.post('/:id/care-alerts', requireAuth, requirePermission('patient:write'), async (req, res, next) => {
  try {
    const alert = await patientsService.addCareAlert(req.params.id!, req.body);
    res.status(201).json(alert);
  } catch (err) {
    next(err);
  }
});

patientsRouter.post('/', requireAuth, requirePermission('patient:write'), async (req, res, next) => {
  try {
    const input = req.body as CreatePatientInput;
    if (!input.full_name && !input.first_name) {
      res.status(400).json({ error: 'full_name or first_name is required' });
      return;
    }

    const patient = await patientsService.create(input, req.user!.id);
    res.status(201).json(patient);
  } catch (err) {
    if (err instanceof SuspectedDuplicatePatientError) {
      res.status(409).json({ error: err.message, matches: err.matches });
      return;
    }
    next(err);
  }
});

patientsRouter.patch(
  '/:id',
  requireAuth,
  requirePermission('patient:write'),
  async (req, res, next) => {
    try {
      const patch = req.body as UpdatePatientInput;
      const patient = await patientsService.update(req.params.id!, patch, req.user!.id);
      if (!patient) {
        res.status(404).json({ error: 'Patient not found' });
        return;
      }
      res.json(patient);
    } catch (err) {
      next(err);
    }
  },
);
