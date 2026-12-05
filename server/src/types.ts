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
  charge_count: number;
  created_at: string;
}

export interface InvoiceDetail extends Invoice {
  contact_name: string | null;
  email: string | null;
  address: string | null;
  entries: TimeEntry[];
  charges: Charge[];
  time_subtotal: number; // computed: sum of entry amounts
  charges_subtotal: number; // computed: sum of charge amounts
}

export type ChargeCategory = 'reimbursement' | 'subscription' | 'fixed_fee' | 'other';
export type ChargeFrequency = 'monthly' | 'quarterly' | 'yearly';

/** A non-time invoice line: reimbursement, subscription, fixed fee, etc. */
export interface Charge {
  id: number;
  client_id: number;
  project_id: number | null;
  description: string;
  category: ChargeCategory;
  charge_date: string; // 'YYYY-MM-DD'
  quantity: number;
  unit_amount: number;
  reference: string | null;
  recurring_charge_id: number | null;
  amount_confirmed: boolean; // false = generated estimate not yet checked
  invoice_id: number | null;
  created_at: string;
  updated_at: string;
  client_name: string;
  project_name: string | null;
  invoice_number: string | null;
  amount: number; // computed: round(quantity * unit_amount, 2)
}

export interface RecurringCharge {
  id: number;
  client_id: number;
  project_id: number | null;
  description: string;
  category: ChargeCategory;
  quantity: number;
  unit_amount: number;
  frequency: ChargeFrequency;
  day_of_month: number; // 1-28
  start_date: string;
  end_date: string | null;
  next_date: string; // next occurrence still to be generated
  active: boolean;
  notes: string | null;
  created_at: string;
  client_name: string;
  project_name: string | null;
  amount: number; // computed
}
