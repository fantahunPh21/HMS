import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { authService, TokenReplayAttackError } from './service.js';

export const authRouter = Router();

const REFRESH_COOKIE_NAME = 'hms_refresh_token';
const REFRESH_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function extractMetadata(req: any) {
  return {
    userAgent: req.headers['user-agent'] as string | undefined,
    ipAddress: (req.headers['x-forwarded-for'] || req.socket.remoteAddress) as string | undefined,
    deviceId: req.headers['x-device-id'] as string | undefined,
  };
}

authRouter.post('/login', async (req, res, next) => {
  try {
    const body = req.body as { staff_id?: string; staffId?: string; pin?: string };
    const staff_id = body.staff_id || body.staffId;
    const pin = body.pin;
    if (!staff_id || !pin) {
      res.status(400).json({ error: 'staff_id and pin are required' });
      return;
    }

    const metadata = extractMetadata(req);
    const result = await authService.login(staff_id, pin, metadata);
    if (!result) {
      res.status(401).json({ error: 'Invalid staff_id or PIN' });
      return;
    }

    // Set secure httpOnly cookie
    res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: REFRESH_COOKIE_MAX_AGE_MS,
      path: '/api/auth',
    });

    res.json(result);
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

    res.json(result);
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
    const { staff_id, staffId, pin } = req.body;
    const targetStaffId = staff_id || staffId;
    if (!targetStaffId || !pin) {
      res.status(400).json({ error: 'staff_id and pin are required' });
      return;
    }

    const metadata = extractMetadata(req);
    const result = await authService.quickSwitch(targetStaffId, pin, metadata);
    if (!result) {
      res.status(401).json({ error: 'Invalid staff credentials' });
      return;
    }

    res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: REFRESH_COOKIE_MAX_AGE_MS,
      path: '/api/auth',
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});
