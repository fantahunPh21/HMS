/**
 * Document ID prefixes from the guide's Section 5 (Database Schema Overview).
 */
export const DOCUMENT_ID_PREFIXES = [
  'MRN',
  'OPD',
  'ADM',
  'LAB',
  'RX',
  'REF',
  'INV',
  'EXP',
  'IND',
  'SIV',
  'PO',
  'GRN',
  'INST',
  'SPEC',
  'QC',
  'CULT',
  'AST',
  'ADMORD',
  'RCT',
  'CRN',
  'TSK',
] as const;


export type DocumentIdPrefix = (typeof DOCUMENT_ID_PREFIXES)[number];

const SEQUENCE_WIDTH = 5;

/**
 * Formats a document ID as `HMS-<PREFIX>-<YYYY>-#####`, per the Blueprint's
 * naming series referenced throughout the guide (e.g. `HMS-MRN-2026-00042`).
 *
 * This is a pure formatter only — allocating the next `sequence` per
 * prefix/year (with collision handling under concurrent writes, including
 * offline-generated IDs that later sync) is server-side work for a later
 * build step, not part of this scaffold.
 */
export function generateDocumentId(
  prefix: DocumentIdPrefix,
  year: number,
  sequence: number,
): string {
  if (!Number.isInteger(sequence) || sequence < 1) {
    throw new RangeError(`sequence must be a positive integer, got ${sequence}`);
  }
  if (!Number.isInteger(year) || year < 1000 || year > 9999) {
    throw new RangeError(`year must be a 4-digit integer, got ${year}`);
  }

  const paddedSequence = String(sequence).padStart(SEQUENCE_WIDTH, '0');
  if (paddedSequence.length > SEQUENCE_WIDTH) {
    throw new RangeError(
      `sequence ${sequence} exceeds ${SEQUENCE_WIDTH}-digit width for prefix ${prefix}/${year}`,
    );
  }

  return `HMS-${prefix}-${year}-${paddedSequence}`;
}

const DOCUMENT_ID_PATTERN = /^HMS-([A-Z]+)-(\d{4})-(\d{5})$/;

export function parseDocumentId(
  id: string,
): { prefix: string; year: number; sequence: number } | null {
  const match = DOCUMENT_ID_PATTERN.exec(id);
  if (!match) return null;
  const [, prefix, year, sequence] = match;
  return { prefix: prefix!, year: Number(year), sequence: Number(sequence) };
}
