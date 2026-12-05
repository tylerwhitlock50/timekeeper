import { z } from 'zod';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public extra?: Record<string, unknown>
  ) {
    super(message);
  }
}

export function parse<S extends z.ZodTypeAny>(
  schema: S,
  data: unknown
): z.infer<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issue = result.error.issues[0];
    const where = issue.path.length ? `${issue.path.join('.')}: ` : '';
    throw new HttpError(400, `${where}${issue.message}`);
  }
  return result.data;
}

export function idParam(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'invalid id');
  return id;
}

const rate = z.number().nonnegative().multipleOf(0.01);

export const clientCreate = z.object({
  name: z.string().trim().min(1),
  contact_name: z.string().nullish(),
  email: z.string().nullish(),
  address: z.string().nullish(),
  default_rate: rate.default(0),
});

export const clientPatch = z
  .object({
    name: z.string().trim().min(1),
    contact_name: z.string().nullable(),
    email: z.string().nullable(),
    address: z.string().nullable(),
    default_rate: rate,
    archived: z.boolean(),
  })
  .partial();

export const projectCreate = z.object({
  client_id: z.number().int().positive(),
  name: z.string().trim().min(1),
});

export const projectPatch = z
  .object({
    name: z.string().trim().min(1),
    archived: z.boolean(),
  })
  .partial();

export const timerStart = z.object({
  client_id: z.number().int().positive(),
  project_id: z.number().int().positive().nullish(),
  description: z.string().default(''),
  stop_current: z.boolean().default(false),
});

export const timerStop = z.object({
  description: z.string().optional(),
});

export const entryCreate = z.object({
  client_id: z.number().int().positive(),
  project_id: z.number().int().positive().nullish(),
  description: z.string().default(''),
  started_at: z.coerce.date(),
  ended_at: z.coerce.date(),
  rate: rate.optional(),
});

export const entryPatch = z
  .object({
    client_id: z.number().int().positive(),
    project_id: z.number().int().positive().nullable(),
    description: z.string(),
    started_at: z.coerce.date(),
    ended_at: z.coerce.date(),
    rate,
  })
  .partial();

export const entryFilters = z.object({
  client_id: z.coerce.number().int().positive().optional(),
  project_id: z.coerce.number().int().positive().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  billed: z.enum(['true', 'false']).optional(),
});

export const invoiceCreate = z
  .object({
    client_id: z.number().int().positive(),
    entry_ids: z.array(z.number().int().positive()).default([]),
    charge_ids: z.array(z.number().int().positive()).default([]),
    notes: z.string().nullish(),
  })
  .refine((b) => b.entry_ids.length + b.charge_ids.length > 0, {
    message: 'select at least one entry or charge',
  });

// ---------- charges ----------

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'expected YYYY-MM-DD');
const money = z.number().multipleOf(0.01);
const quantity = z.number().positive().multipleOf(0.01);
const chargeCategory = z.enum(['reimbursement', 'subscription', 'fixed_fee', 'other']);

export const chargeCreate = z.object({
  client_id: z.number().int().positive(),
  project_id: z.number().int().positive().nullish(),
  description: z.string().trim().min(1),
  category: chargeCategory.default('other'),
  charge_date: isoDate,
  quantity: quantity.default(1),
  unit_amount: money,
  reference: z.string().nullish(),
});

export const chargePatch = z
  .object({
    client_id: z.number().int().positive(),
    project_id: z.number().int().positive().nullable(),
    description: z.string().trim().min(1),
    category: chargeCategory,
    charge_date: isoDate,
    quantity,
    unit_amount: money,
    reference: z.string().nullable(),
    amount_confirmed: z.literal(true), // confirm an estimate without changing it
  })
  .partial();

export const chargeFilters = z.object({
  client_id: z.coerce.number().int().positive().optional(),
  billed: z.enum(['true', 'false']).optional(),
  from: isoDate.optional(), // inclusive
  to: isoDate.optional(), // inclusive
});

const frequency = z.enum(['monthly', 'quarterly', 'yearly']);
const dayOfMonth = z.number().int().min(1).max(28);

export const recurringCreate = z.object({
  client_id: z.number().int().positive(),
  project_id: z.number().int().positive().nullish(),
  description: z.string().trim().min(1),
  category: chargeCategory.default('reimbursement'),
  quantity: quantity.default(1),
  unit_amount: money,
  frequency: frequency.default('monthly'),
  day_of_month: dayOfMonth.optional(), // defaults to start_date's day, capped at 28
  start_date: isoDate,
  end_date: isoDate.nullish(),
  notes: z.string().nullish(),
});

export const recurringPatch = z
  .object({
    client_id: z.number().int().positive(),
    project_id: z.number().int().positive().nullable(),
    description: z.string().trim().min(1),
    category: chargeCategory,
    quantity,
    unit_amount: money,
    frequency,
    day_of_month: dayOfMonth,
    start_date: isoDate,
    end_date: isoDate.nullable(),
    next_date: isoDate,
    active: z.boolean(),
    notes: z.string().nullable(),
  })
  .partial();
