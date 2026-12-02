// Shapes the API returns. Money is integer cents; dates are 'YYYY-MM-DD' strings.

export type CategoryKind = 'income' | 'expense';

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  color: string; // '#rrggbb'
  archived: boolean;
  sort_order: number;
  due_day: number | null; // spending: a bill due this day each month
  pay_date: string | null; // income: a payday; repeats every two weeks
  last_used: string | null; // ISO timestamp of the newest transaction
  in_use: boolean; // has transactions, so it can be archived but not deleted
}

export interface Transaction {
  id: string;
  date: string;
  amount_cents: number; // always positive; the category's kind says in or out
  category_id: string;
  payee: string | null;
  note: string | null;
  created_at: string;
  category_name: string;
  category_kind: CategoryKind;
  category_color: string;
}

export interface TransactionInput {
  date: string;
  amount_cents: number;
  category_id: string;
  payee: string | null;
  note: string | null;
}

// One category's plan and actuals for a month
export interface BudgetLine {
  category_id: string;
  name: string;
  kind: CategoryKind;
  color: string;
  due_day: number | null;
  pay_date: string | null;
  planned_cents: number;
  actual_cents: number;
}

export interface TrendReport {
  months: string[];
  rows: {
    month: string;
    category_id: string;
    name: string;
    kind: CategoryKind;
    color: string;
    total_cents: number;
  }[];
  planned: { month: string; planned_cents: number }[];
}
