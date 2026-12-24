import { Router, type NextFunction, type Request, type Response } from 'express';
import type { CreateHmisExportInput } from '@hms/shared';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import { hmisExportsService, InvalidPeriodError } from './service.js';

export const hmisExportsRouter = Router();

hmisExportsRouter.get(
  '/preview',
  requireAuth,
  requirePermission('hmis:export:read'),
  async (req, res, next) => {
    try {
      const period = req.query.period as string | undefined;
      if (!period) {
        res.status(400).json({ error: 'period parameter is required (format: YYYY-MM)' });
        return;
      }

      const summary = await hmisExportsService.aggregatePeriod(period);
      res.json(summary);
    } catch (err) {
      if (err instanceof InvalidPeriodError) {
        res.status(400).json({ error: err.message });
        return;
      }
      next(err);
    }
  },
);

hmisExportsRouter.get(
  '/',
  requireAuth,
  requirePermission('hmis:export:read'),
  async (_req, res, next) => {
    try {
      const exportsList = await hmisExportsService.listExports();
      res.json(exportsList);
    } catch (err) {
      next(err);
    }
  },
);

hmisExportsRouter.post(
  '/',
  requireAuth,
  requirePermission('hmis:export:create'),
  async (req, res, next) => {
    try {
      const input = req.body as CreateHmisExportInput;
      if (!input?.period) {
        res.status(400).json({ error: 'period is required (format: YYYY-MM)' });
        return;
      }
      if (input.format !== 'json' && input.format !== 'csv') {
        res.status(400).json({ error: 'format must be "json" or "csv"' });
        return;
      }

      const result = await hmisExportsService.createExport(input, req.user!.id);
      res.status(201).json(result);
    } catch (err) {
      if (err instanceof InvalidPeriodError) {
        res.status(400).json({ error: err.message });
        return;
      }
      next(err);
    }
  },
);

const handleApprove = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const updated = await hmisExportsService.approveExport(req.params.id!, req.user!.id);
    res.json(updated);
  } catch (err) {
    next(err);
  }
};

hmisExportsRouter.post(
  '/:id/approve',
  requireAuth,
  requirePermission('hmis:export:approve'),
  handleApprove,
);

hmisExportsRouter.patch(
  '/:id/approve',
  requireAuth,
  requirePermission('hmis:export:approve'),
  handleApprove,
);

hmisExportsRouter.get(
  '/:id',
  requireAuth,
  requirePermission('hmis:export:read'),
  async (req, res, next) => {
    try {
      const record = await hmisExportsService.getExportById(req.params.id!);
      if (!record) {
        res.status(404).json({ error: 'Export record not found' });
        return;
      }
      res.json(record);
    } catch (err) {
      next(err);
    }
  },
);

hmisExportsRouter.get(
  '/:id/download',
  requireAuth,
  requirePermission('hmis:export:read'),
  async (req, res, next) => {
    try {
      const record = await hmisExportsService.getExportById(req.params.id!);
      if (!record) {
        res.status(404).json({ error: 'Export record not found' });
        return;
      }

      const summary = await hmisExportsService.aggregatePeriod(record.period);
      const isCsv = (record.file_path || '').endsWith('.csv');
      const { payload, contentType, filename } = hmisExportsService.formatDhis2Payload(
        summary,
        isCsv ? 'csv' : 'json',
      );

      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(payload);
    } catch (err) {
      next(err);
    }
  },
);
