// Shapes the API returns. Money is integer cents; dates are 'YYYY-MM-DD' strings.

export type CategoryKind = 'income' | 'expense';

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  color: string; // '#rrggbb'
  archived: boolean;
  sort_order: number;
  pay_date: string | null; // income: a payday; repeats every two weeks
  paycheck_cents: number | null; // income: what each of those paychecks brings in
  last_used: string | null; // ISO timestamp of the newest transaction
  in_use: boolean; // has transactions, so it can be archived but not deleted
}

// A credit card a transaction can be charged to
export interface CreditCard {
  id: string;
  name: string;
  color: string; // '#rrggbb'
  archived: boolean;
  sort_order: number;
  statement_day: number | null; // the statement closes this day each month
  payment_day: number | null; // and is due on the first of these days after it
  last_used: string | null;
  in_use: boolean; // has transactions, so it can be archived but not deleted
}

// A bill due on the same day each month, paid from a spending category.
// Several bills can share a category.
export interface Bill {
  id: string;
  name: string;
  category_id: string;
  amount_cents: number | null; // what it usually costs; null when it varies
  due_day: number; // 1-31; past a month's end it falls on the last day
  archived: boolean;
  sort_order: number;
  in_use: boolean; // transactions paid it, so it can be archived but not deleted
}

// A bill as it stands in one month: what that month's transactions paid toward it
export interface MonthBill {
  id: string;
  name: string;
  category_id: string;
  amount_cents: number | null;
  due_day: number;
  archived: boolean;
  paid_cents: number;
}

// Spending on one day, on one card (null: cash or debit), in one category,
// toward one bill (null: no bill)
export interface CardActivityRow {
  card_id: string | null;
  category_id: string;
  bill_id: string | null;
  date: string;
  total_cents: number;
}

export interface Transaction {
  id: string;
  date: string;
  amount_cents: number; // never 0; the category's kind says in or out, negative runs against it (a refund)
  category_id: string;
  card_id: string | null; // null: no card (cash or debit)
  card_name: string | null;
  card_color: string | null;
  bill_id: string | null; // the bill it paid, one of its category's
  bill_name: string | null;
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
  card_id: string | null;
  bill_id: string | null;
  payee: string | null;
  note: string | null;
}

// One category's plan and actuals for a month
export interface BudgetLine {
  category_id: string;
  name: string;
  kind: CategoryKind;
  color: string;
  pay_date: string | null;
  paycheck_cents: number | null;
  bills: MonthBill[]; // the category's bills this month (spending only)
  planned_cents: number;
  actual_cents: number;
  // On the month's plan. False: off the plan, shown only for its transactions
  in_plan: boolean;
  // Client-side: no plan was typed in, so planned_cents is paychecks x paydays
  planned_from_paychecks?: boolean;
  // Client-side: no plan was typed in, so planned_cents is its bills' amounts
  planned_from_bills?: boolean;
}

// One card's spending in one category for a month; card_id null is no card
export interface CardSpendingRow {
  card_id: string | null;
  card_name: string | null;
  card_color: string | null;
  category_id: string;
  name: string;
  color: string;
  total_cents: number;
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
