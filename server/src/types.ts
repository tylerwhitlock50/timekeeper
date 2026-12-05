// Shared API types. The client imports these type-only via the `@shared` alias.

export interface Client {
  id: number;
  name: string;
  contact_name: string | null;
  email: string | null;
  address: string | null;
  default_rate: number;
  archived: boolean;
  created_at: string;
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

// ---- Reports (/api/reports/summary) ----

export type ReportGroup = 'month' | 'week';

export interface ReportTotals {
  hours: number;
  amount: number; // billable value of tracked time
  billed: number; // portion already on an invoice
  unbilled: number;
  effective_rate: number | null; // amount / hours; null when no hours
  entry_count: number;
  client_count: number;
}

export interface ReportClientRow {
  client_id: number;
  client_name: string;
  hours: number;
  amount: number;
  billed: number;
  unbilled: number;
  entry_count: number;
  share: number; // 0..1 share of hours in range
}

export interface ReportProjectRow {
  project_id: number | null; // null = time logged without a project
  project_name: string | null;
  client_id: number;
  client_name: string;
  hours: number;
  amount: number;
  entry_count: number;
  share: number; // 0..1 share of hours in range
}

export interface ReportPeriodRow {
  period_start: string; // 'YYYY-MM-DD' (local to the requested tz)
  hours: number;
  amount: number;
  billed: number;
}

export interface ReportWeekdayRow {
  weekday: number; // ISO: 1 = Monday … 7 = Sunday
  hours: number;
  amount: number;
}

export interface ReportSummary {
  range: {
    from: string;
    to: string;
    group: ReportGroup;
    tz: string;
    client_id: number | null;
  };
  totals: ReportTotals;
  previous: ReportTotals; // same-length window immediately before `from`
  by_client: ReportClientRow[];
  by_project: ReportProjectRow[];
  by_period: ReportPeriodRow[];
  by_weekday: ReportWeekdayRow[];
}
