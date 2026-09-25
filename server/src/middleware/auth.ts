import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { Permission, Role } from '@hms/shared';
import { DEFAULT_ROLE_PERMISSIONS } from '@hms/shared';
import { env } from '../config/env.js';

export interface AuthenticatedUser {
  id: string;
  staffId: string;
  role: Role;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

/**
 * Verifies the JWT issued at login/PIN-switch and attaches the caller to
 * `req.user`. Per authorization-enterprise: this is the transport-layer
 * check only — `requirePermission` below (or a service-layer check) is what
 * actually authorizes an action, never the presence of a valid token alone.
 */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : undefined;

  if (!token) {
    res.status(401).json({ error: 'Missing bearer token' });
    return;
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret) as AuthenticatedUser;
    req.user = payload;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

/**
 * Route-level permission guard, per authorization-enterprise §2.2: enforce
 * `resource:action` permissions, never role strings, and treat this as a
 * cheap early filter — modules that call into shared services from more
 * than one route must repeat the equivalent check at the service layer.
 */
export function requirePermission(permission: Permission) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = req.user;
    if (!user) {
      res.status(401).json({ error: 'Missing bearer token' });
      return;
    }

    const granted = DEFAULT_ROLE_PERMISSIONS[user.role] ?? [];
    if (!granted.includes(permission)) {
      res.status(403).json({ error: `Missing permission: ${permission}` });
      return;
    }

    next();
  };
}
