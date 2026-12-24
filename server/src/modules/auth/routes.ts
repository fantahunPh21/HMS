import { Router, type Request } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { db } from '../../db/knex.js';
import { authService, TokenReplayAttackError } from './service.js';

export const authRouter = Router();

const REFRESH_COOKIE_NAME = 'hms_refresh_token';
const REFRESH_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const FAILED_WINDOW_MS = 5 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 10;

function rateLimitKey(req: { socket?: { remoteAddress?: string } }, staffId: string): string {
  const ip = req.socket?.remoteAddress ?? 'unknown';
  return `${ip}:${staffId}`;
}

/**
 * Counts the attempt before the PIN is checked, in one statement, so parallel guesses
 * cannot slip past. Returns seconds to wait once the limit is exceeded.
 */
async function registerAttempt(key: string): Promise<number | null> {
  const { rows } = await db.raw(
    `insert into pin_attempts (key, count, reset_at)
     values (?, 1, now() + ? * interval '1 millisecond')
     on conflict (key) do update set
       count = case when pin_attempts.reset_at < now() then 1 else pin_attempts.count + 1 end,
       reset_at = case when pin_attempts.reset_at < now() then excluded.reset_at else pin_attempts.reset_at end
     returning count, reset_at`,
    [key, FAILED_WINDOW_MS],
  );
  const { count, reset_at: resetAt } = rows[0] as { count: number; reset_at: Date };
  if (count <= MAX_FAILED_ATTEMPTS) return null;
  return Math.max(1, Math.ceil((new Date(resetAt).getTime() - Date.now()) / 1000));
}

async function clearFailedAttempts(key: string): Promise<void> {
  await db('pin_attempts').where({ key }).delete();
}

function extractMetadata(req: Request) {
  return {
    userAgent: req.headers['user-agent'] as string | undefined,
    ipAddress: (req.headers['x-forwarded-for'] || req.socket.remoteAddress) as string | undefined,
    deviceId: req.headers['x-device-id'] as string | undefined,
  };
}

authRouter.post('/login', async (req, res, next) => {
  try {
    const body = req.body as { staff_id?: unknown; staffId?: unknown; pin?: unknown };
    const staff_id = body.staff_id ?? body.staffId;
    const pin = body.pin;
    if (typeof staff_id !== 'string' || typeof pin !== 'string' || !staff_id || !pin) {
      res.status(400).json({ error: 'staff_id and pin are required' });
      return;
    }

    const key = rateLimitKey(req, staff_id);
    const retryAfter = await registerAttempt(key);
    if (retryAfter !== null) {
      res.setHeader('Retry-After', String(retryAfter));
      res.status(429).json({ error: 'Too many failed login attempts. Try again later.' });
      return;
    }

    const metadata = extractMetadata(req);
    const result = await authService.login(staff_id, pin, metadata);
    if (!result) {
      res.status(401).json({ error: 'Invalid staff_id or PIN' });
      return;
    }
    await clearFailedAttempts(key);

    // Set secure httpOnly cookie
    res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: REFRESH_COOKIE_MAX_AGE_MS,
      path: '/api/auth',
    });

    const { refreshToken: _cookieOnly, ...publicResult } = result;
    res.json(publicResult);
  } catch (err) {
    next(err);
  }
});

authRouter.patch('/me', requireAuth, async (req, res, next) => {
  try {
    const body = req.body as { name?: unknown; pin?: unknown };
    const patch: { name?: string; pin?: string } = {};

    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || !body.name.trim()) {
        res.status(400).json({ error: 'name must be a non-empty string' });
        return;
      }
      patch.name = body.name.trim();
    }

    if (body.pin !== undefined && body.pin !== '') {
      if (typeof body.pin !== 'string' || body.pin.length < 4) {
        res.status(400).json({ error: 'pin must be at least 4 characters' });
        return;
      }
      patch.pin = body.pin;
    }

    const updated = await authService.updateMyProfile(req.user!.id, patch);
    if (!updated) {
      res.status(404).json({ error: 'Staff member not found' });
      return;
    }

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/refresh', async (req, res, next) => {
  try {
    const rawRefreshToken =
      req.cookies?.[REFRESH_COOKIE_NAME] ||
      req.body?.refreshToken ||
      req.headers['x-refresh-token'];

    if (!rawRefreshToken) {
      res.status(401).json({ error: 'Missing refresh token' });
      return;
    }

    const metadata = extractMetadata(req);
    const result = await authService.rotateRefreshToken(rawRefreshToken, metadata);

    if (!result) {
      res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
      res.status(401).json({ error: 'Invalid or expired refresh token' });
      return;
    }

    // Rotate httpOnly cookie with newly generated refresh token
    res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: REFRESH_COOKIE_MAX_AGE_MS,
      path: '/api/auth',
    });

    const { refreshToken: _cookieOnly, ...publicResult } = result;
    res.json(publicResult);
  } catch (err) {
    if (err instanceof TokenReplayAttackError) {
      res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
      res.status(401).json({ error: err.message, code: 'TOKEN_REPLAY_DETECTED' });
      return;
    }
    next(err);
  }
});

authRouter.post('/logout', async (req, res, next) => {
  try {
    const rawRefreshToken =
      req.cookies?.[REFRESH_COOKIE_NAME] ||
      req.body?.refreshToken ||
      req.headers['x-refresh-token'];

    if (rawRefreshToken) {
      await authService.revokeRefreshToken(rawRefreshToken);
    }

    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
    res.json({ success: true, message: 'Logged out successfully' });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/revoke-all', requireAuth, async (req, res, next) => {
  try {
    const revokedCount = await authService.revokeAllStaffSessions(req.user!.id);
    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
    res.json({ success: true, revokedCount, message: 'All active sessions revoked' });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/quick-switch', async (req, res, next) => {
  try {
    const { staff_id, staffId, pin } = req.body as {
      staff_id?: unknown;
      staffId?: unknown;
      pin?: unknown;
    };
    const targetStaffId = staff_id ?? staffId;
    if (typeof targetStaffId !== 'string' || typeof pin !== 'string' || !targetStaffId || !pin) {
      res.status(400).json({ error: 'staff_id and pin are required' });
      return;
    }

    const key = rateLimitKey(req, targetStaffId);
    const retryAfter = await registerAttempt(key);
    if (retryAfter !== null) {
      res.setHeader('Retry-After', String(retryAfter));
      res.status(429).json({ error: 'Too many failed login attempts. Try again later.' });
      return;
    }

    const metadata = extractMetadata(req);
    const result = await authService.quickSwitch(targetStaffId, pin, metadata);
    if (!result) {
      res.status(401).json({ error: 'Invalid staff credentials' });
      return;
    }
    await clearFailedAttempts(key);

    res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: REFRESH_COOKIE_MAX_AGE_MS,
      path: '/api/auth',
    });

    const { refreshToken: _cookieOnly, ...publicResult } = result;
    res.json(publicResult);
  } catch (err) {
    next(err);
  }
});

authRouter.patch('/me', requireAuth, async (req, res, next) => {
  try {
    const body = req.body as { name?: unknown; pin?: unknown };
    const patch: { name?: string; pin?: string } = {};

    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || !body.name.trim()) {
        res.status(400).json({ error: 'name must be a non-empty string' });
        return;
      }
      patch.name = body.name.trim();
    }

    if (body.pin !== undefined && body.pin !== '') {
      if (typeof body.pin !== 'string' || body.pin.length < 4) {
        res.status(400).json({ error: 'pin must be at least 4 characters' });
        return;
      }
      patch.pin = body.pin;
    }

    const updated = await authService.updateMyProfile(req.user!.id, patch);
    if (!updated) {
      res.status(404).json({ error: 'Staff member not found' });
      return;
    }

    res.json(updated);
  } catch (err) {
    next(err);
  }
});
