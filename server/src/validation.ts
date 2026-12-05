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

/** Calendar date as 'YYYY-MM-DD' (matches how `date` columns are returned). */
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'expected YYYY-MM-DD')
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
  }, 'invalid date');

export const invoiceCreate = z.object({
  client_id: z.number().int().positive(),
  entry_ids: z.array(z.number().int().positive()).min(1),
  notes: z.string().nullish(),
  // Payment terms in days (Net N). Ignored when due_date is given. Default 30.
  terms_days: z.number().int().min(0).max(120).optional(),
  due_date: isoDate.optional(),
});

export const invoicePatch = z
  .object({
    sent: z.boolean(),
    paid: z.boolean(),
    paid_on: isoDate, // implies paid; defaults to today when marking paid
    due_date: isoDate,
    payment_note: z.string().nullable(),
  })
  .partial();
