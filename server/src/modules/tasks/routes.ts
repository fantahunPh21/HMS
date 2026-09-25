import { Router } from 'express';
import type { CreateTaskInput } from '@hms/shared';
import { requireAuth } from '../../middleware/auth.js';
import { tasksService } from './service.js';

export const tasksRouter = Router();

tasksRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const { patientId, encounterId, role, assignedTo, status } = req.query as {
      patientId?: string;
      encounterId?: string;
      role?: string;
      assignedTo?: string;
      status?: string;
    };

    const tasks = await tasksService.listTasks({
      patientId,
      encounterId,
      role: role || (req.user?.role as string),
      assignedTo,
      status,
    });

    res.json(tasks);
  } catch (err) {
    next(err);
  }
});

tasksRouter.post('/', requireAuth, async (req, res, next) => {
  try {
    const input = req.body as CreateTaskInput;
    if (!input.title || !input.patient_id || !input.type) {
      res.status(400).json({ error: 'title, patient_id, and type are required' });
      return;
    }

    const task = await tasksService.createTask(input);
    res.status(201).json(task);
  } catch (err) {
    next(err);
  }
});

tasksRouter.post('/:id/claim', requireAuth, async (req, res, next) => {
  try {
    const task = await tasksService.claimTask(req.params.id!, req.user!.id);
    res.json(task);
  } catch (err) {
    next(err);
  }
});

tasksRouter.post('/:id/complete', requireAuth, async (req, res, next) => {
  try {
    const { notes } = req.body as { notes?: string };
    const task = await tasksService.completeTask(req.params.id!, req.user!.id, notes);
    res.json(task);
  } catch (err) {
    next(err);
  }
});

tasksRouter.get('/closure-gate/:encounterId', requireAuth, async (req, res, next) => {
  try {
    const gateResult = await tasksService.checkClosureGates(req.params.encounterId!);
    res.json(gateResult);
  } catch (err) {
    next(err);
  }
});
