import { Router } from 'express';
import type { Permission } from '@hms/shared';
import { db } from '../db/knex.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';

/**
 * Minimal service for a module that isn't built out yet: lists the table's
 * rows. Each module's real `service.ts` replaces this in place (create/
 * update/delete, business logic, MRN-style ID generation, etc.) without
 * changing the module's file layout.
 */
export function createStubService(tableName: string) {
  return {
    async list() {
      return db(tableName).select().limit(50);
    },
  };
}

/** Single authenticated, permission-checked `GET /` backed by a stub service. */
export function createStubRouter(
  service: { list: () => Promise<unknown> },
  readPermission: Permission,
): Router {
  const router = Router();
  router.get('/', requireAuth, requirePermission(readPermission), async (_req, res, next) => {
    try {
      res.json(await service.list());
    } catch (err) {
      next(err);
    }
  });
  return router;
}
