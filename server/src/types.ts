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
  due_date: string; // 'YYYY-MM-DD'
  sent_at: string | null;
  paid_on: string | null; // 'YYYY-MM-DD'
  payment_note: string | null;
  status: InvoiceStatus; // derived in SQL
  days_overdue: number; // 0 unless status is 'overdue'
}

/** draft = not sent yet; overdue = unpaid past due_date (sent or not). */
export type InvoiceStatus = 'draft' | 'sent' | 'overdue' | 'paid';

export interface InvoiceDetail extends Invoice {
  contact_name: string | null;
  email: string | null;
  address: string | null;
  entries: TimeEntry[];
}
