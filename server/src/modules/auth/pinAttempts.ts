import { db } from '../../db/knex.js';

const MAX_FAILED_ATTEMPTS = 10;
const FAILED_WINDOW_MS = 5 * 60 * 1000;

/**
 * Counts the attempt before the PIN is checked, in one statement, so parallel guesses
 * cannot slip past. Returns seconds to wait once the limit is exceeded.
 */
export async function registerAttempt(key: string): Promise<number | null> {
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

export async function clearFailedAttempts(key: string): Promise<void> {
  await db('pin_attempts').where({ key }).delete();
}
