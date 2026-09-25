/**
 * Payer categories referenced in the guide's Billing section ("Cash/CBHI/Fee-Waiver
 * flows"). PROVISIONAL — confirm against the Business Blueprint's actual payer
 * list once available (see docs/README.md).
 */
export const PAYER_CATEGORIES = ['Cash', 'CBHI', 'FeeWaiver'] as const;

export type PayerCategory = (typeof PAYER_CATEGORIES)[number];
