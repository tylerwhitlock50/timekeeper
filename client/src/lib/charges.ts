import type { Charge, ChargeCategory, ChargeFrequency } from '@shared';

export const CATEGORY_LABELS: Record<ChargeCategory, string> = {
  reimbursement: 'Reimbursement',
  subscription: 'Subscription',
  fixed_fee: 'Fixed fee',
  other: 'Other',
};

export const FREQUENCY_LABELS: Record<ChargeFrequency, string> = {
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  yearly: 'Yearly',
};

/** Parse a plain 'YYYY-MM-DD' as a local date so it doesn't shift a day. */
const localDay = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`);

export const fmtDay = (iso: string) =>
  localDay(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

export const fmtDayShort = (iso: string) =>
  localDay(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** An unbilled generated charge still carrying the schedule's estimated amount. */
export const isEstimate = (c: Charge) => !c.amount_confirmed && c.invoice_id == null;
