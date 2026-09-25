import { Router } from 'express';
import { login } from './service.js';

export const authRouter = Router();

authRouter.post('/login', async (req, res, next) => {
  try {
    const body = req.body as { staff_id?: string; staffId?: string; pin?: string };
    const staff_id = body.staff_id || body.staffId;
    const pin = body.pin;
    if (!staff_id || !pin) {
      res.status(400).json({ error: 'staff_id and pin are required' });
      return;
    }

    const result = await login(staff_id, pin);
    if (!result) {
      res.status(401).json({ error: 'Invalid staff_id or PIN' });
      return;
    }

    res.json(result);
  } catch (err) {
    next(err);
  }
});
