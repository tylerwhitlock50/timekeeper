import type { Client, Project, TimeEntry, Invoice, InvoiceDetail } from '@shared';
import type { Charge, ChargeCategory, ChargeFrequency, RecurringCharge } from '@shared';

export class ApiError extends Error {
  constructor(
    public status: number,
    public body: { error?: string; running?: TimeEntry }
  ) {
    super(body.error ?? `request failed (${status})`);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, body);
  return body as T;
}

const get = <T>(path: string) => request<T>(path);
const post = <T>(path: string, body: unknown) =>
  request<T>(path, { method: 'POST', body: JSON.stringify(body) });
const patch = <T>(path: string, body: unknown) =>
  request<T>(path, { method: 'PATCH', body: JSON.stringify(body) });
const del = (path: string) => request<void>(path, { method: 'DELETE' });

export interface EntryFilters {
  client_id?: number;
  project_id?: number;
  from?: string;
  to?: string;
  billed?: 'true' | 'false';
}

export interface ChargeFilters {
  client_id?: number;
  billed?: 'true' | 'false';
  from?: string; // YYYY-MM-DD, inclusive
  to?: string; // YYYY-MM-DD, inclusive
}

export interface ChargeInput {
  client_id: number;
  project_id?: number | null;
  description: string;
  category: ChargeCategory;
  charge_date: string;
  quantity: number;
  unit_amount: number;
  reference?: string | null;
}

export interface RecurringInput {
  client_id: number;
  project_id?: number | null;
  description: string;
  category: ChargeCategory;
  quantity: number;
  unit_amount: number;
  frequency: ChargeFrequency;
  day_of_month?: number;
  start_date: string;
  end_date?: string | null;
  notes?: string | null;
}

function query(params: Record<string, string | number | undefined>): string {
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') usp.set(k, String(v));
  }
  const s = usp.toString();
  return s ? `?${s}` : '';
}

export const api = {
  clients: {
    list: (includeArchived = false) =>
      get<Client[]>(`/api/clients${includeArchived ? '?includeArchived=true' : ''}`),
    create: (body: Partial<Client> & { name: string }) =>
      post<Client>('/api/clients', body),
    update: (id: number, body: Partial<Client>) =>
      patch<Client>(`/api/clients/${id}`, body),
  },
  projects: {
    list: (clientId?: number) =>
      get<Project[]>(`/api/projects${query({ client_id: clientId })}`),
    create: (body: { client_id: number; name: string }) =>
      post<Project>('/api/projects', body),
    update: (id: number, body: { name?: string; archived?: boolean }) =>
      patch<Project>(`/api/projects/${id}`, body),
  },
  timer: {
    current: () => get<TimeEntry | null>('/api/timer'),
    start: (body: {
      client_id: number;
      project_id?: number | null;
      description?: string;
      stop_current?: boolean;
    }) => post<TimeEntry>('/api/timer/start', body),
    stop: (body: { description?: string }) =>
      post<TimeEntry>('/api/timer/stop', body),
  },
  entries: {
    list: (filters: EntryFilters = {}) =>
      get<TimeEntry[]>(`/api/entries${query({ ...filters })}`),
    create: (body: {
      client_id: number;
      project_id?: number | null;
      description?: string;
      started_at: string;
      ended_at: string;
      rate?: number;
    }) => post<TimeEntry>('/api/entries', body),
    update: (id: number, body: Partial<Omit<TimeEntry, 'id'>>) =>
      patch<TimeEntry>(`/api/entries/${id}`, body),
    remove: (id: number) => del(`/api/entries/${id}`),
  },
  invoices: {
    list: () => get<Invoice[]>('/api/invoices'),
    get: (id: number) => get<InvoiceDetail>(`/api/invoices/${id}`),
    create: (body: {
      client_id: number;
      entry_ids: number[];
      charge_ids?: number[];
      notes?: string;
    }) => post<InvoiceDetail>('/api/invoices', body),
    remove: (id: number) => del(`/api/invoices/${id}`),
  },
  charges: {
    list: (filters: ChargeFilters = {}) =>
      get<Charge[]>(`/api/charges${query({ ...filters })}`),
    create: (body: ChargeInput) => post<Charge>('/api/charges', body),
    update: (id: number, body: Partial<ChargeInput> & { amount_confirmed?: true }) =>
      patch<Charge>(`/api/charges/${id}`, body),
    remove: (id: number) => del(`/api/charges/${id}`),
  },
  recurring: {
    list: () => get<RecurringCharge[]>('/api/recurring-charges'),
    create: (body: RecurringInput) => post<RecurringCharge>('/api/recurring-charges', body),
    update: (
      id: number,
      body: Partial<RecurringInput> & { active?: boolean; next_date?: string }
    ) => patch<RecurringCharge>(`/api/recurring-charges/${id}`, body),
    remove: (id: number) => del(`/api/recurring-charges/${id}`),
    run: () => post<{ created: number }>('/api/recurring-charges/run', {}),
  },
};
