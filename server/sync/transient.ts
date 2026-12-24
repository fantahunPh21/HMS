/** True for failures that may succeed later: lost connections, deadlocks, full or restarting database. */
export function isTransientError(err: unknown): boolean {
  const { code, name, message } = (err ?? {}) as { code?: string; name?: string; message?: string };
  // PostgreSQL classes: connection, rollback, resources, operator intervention, system.
  if (code && /^(08|40|53|57|58)[0-9A-Z]{3}$/.test(code)) return true;
  if (code && ['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EPIPE', 'ENOTFOUND'].includes(code)) return true;
  return name === 'KnexTimeoutError' || /connection terminated/i.test(message ?? '');
}
