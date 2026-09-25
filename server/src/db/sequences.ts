import type { DocumentIdPrefix } from '@hms/shared';
import { generateDocumentId } from '@hms/shared';
import { db } from './knex.js';

/**
 * Atomically reserves the next sequence number for a (prefix, year) pair.
 *
 * Single upsert statement, no explicit row locking needed: on first use for
 * a given prefix/year the row is inserted with next_value=2 and we return
 * 1 (the value reserved); on every later call the existing next_value is
 * incremented and we return the value it held just before the increment.
 * Postgres serializes concurrent `ON CONFLICT` upserts on the same row, so
 * this is race-safe under concurrent creates.
 */
export async function nextSequence(prefix: string, year: number): Promise<number> {
  const result = await db.raw<{ rows: Array<{ reserved: number }> }>(
    `INSERT INTO id_sequences (prefix, year, next_value)
     VALUES (?, ?, 2)
     ON CONFLICT (prefix, year)
     DO UPDATE SET next_value = id_sequences.next_value + 1
     RETURNING next_value - 1 AS reserved`,
    [prefix, year],
  );

  const reserved = result.rows[0]?.reserved;
  if (reserved === undefined) {
    throw new Error(`Failed to reserve a sequence number for ${prefix}/${year}`);
  }
  return reserved;
}

/** Allocates and formats the next document ID for `prefix`, e.g. `HMS-MRN-2026-00001`. */
export async function generateNextDocumentId(
  prefix: DocumentIdPrefix,
  date: Date = new Date(),
): Promise<string> {
  const year = date.getUTCFullYear();
  const sequence = await nextSequence(prefix, year);
  return generateDocumentId(prefix, year, sequence);
}
