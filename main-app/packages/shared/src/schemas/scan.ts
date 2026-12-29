import { z } from 'zod';
import { localeSchema } from '../i18n/locale.js';

/**
 * AI photo scan: the app reads a photo that was just uploaded as a receipt (a bill, or a screenshot
 * of a bank transfer) and suggests what to fill in. Nothing is saved until the person saves the
 * expense, and every suggested field stays editable.
 */
export const scanReceiptSchema = z.object({
  /** Key returned by the receipt upload endpoint for this group. */
  key: z.string().min(1).max(200),
  /** Language of the summary. */
  locale: localeSchema.default('en'),
});
export type ScanReceiptInput = z.input<typeof scanReceiptSchema>;

export const SCAN_KINDS = ['bill', 'transfer', 'other'] as const;
export type ScanKind = (typeof SCAN_KINDS)[number];

export interface ScanLineItem {
  name: string;
  /** In the group's minor units; null when the line has no readable price or another currency. */
  amount: number | null;
}

export interface ScanTransfer {
  from: string | null;
  to: string | null;
  bank: string | null;
  /** The transfer's content/message, often a payment code. */
  reference: string | null;
}

export interface ScanResult {
  kind: ScanKind;
  /** One or two sentences about what the photo shows, in the requested language. */
  summary: string;
  /** Suggested expense title, e.g. the shop's name. */
  title: string | null;
  /** Total in the group's minor units; null when unreadable or in another currency. */
  amount: number | null;
  /** The currency on the photo when it isn't the group's (e.g. "USD"), so amounts weren't filled in. */
  otherCurrency: string | null;
  /** YYYY-MM-DD, never in the future. */
  spentOn: string | null;
  items: ScanLineItem[];
  transfer: ScanTransfer | null;
}
