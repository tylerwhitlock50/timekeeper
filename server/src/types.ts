// Shared API types. The client imports these type-only via the `@shared` alias.

export interface Client {
  id: number;
  name: string;
  contact_name: string | null;
  email: string | null;
  address: string | null;
  default_rate: number;
  monthly_hours_budget: number | null;
  budget_kind: BudgetKind | null;
  archived: boolean;
  created_at: string;
}

/** cap = don't exceed; retainer = target hours to deliver. */
export type BudgetKind = 'cap' | 'retainer';

export type BudgetState = 'ok' | 'warning' | 'over' | 'under-pace';

/** GET /api/clients/budget-status: one row per active client with a budget. */
export interface ClientBudgetStatus {
  client_id: number;
  client_name: string;
  month: string; // 'YYYY-MM'
  budget_kind: BudgetKind;
  budget_hours: number;
  used_hours: number; // completed entries + running timer so far
  percent: number; // used / budget * 100, 1dp
  month_elapsed: number; // 0..1 fraction of the month that has passed
  projected_hours: number; // month-end hours at the current pace
  state: BudgetState;
}

export interface Project {
  id: number;
  client_id: number;
  name: string;
  archived: boolean;
  created_at: string;
}

export interface TimeEntry {
  id: number;
  client_id: number;
  project_id: number | null;
  description: string;
  started_at: string;
  ended_at: string | null; // null = timer running
  rate: number;
  invoice_id: number | null;
  client_name: string;
  project_name: string | null;
  invoice_number: string | null;
  hours: number | null; // computed; null while running
  amount: number | null; // computed; null while running
}

export interface Invoice {
  id: number;
  invoice_number: string;
  client_id: number;
  client_name: string;
  issue_date: string;
  total: number;
  notes: string | null;
  entry_count: number;
  created_at: string;
}

export interface InvoiceDetail extends Invoice {
  contact_name: string | null;
  email: string | null;
  address: string | null;
  entries: TimeEntry[];
}
