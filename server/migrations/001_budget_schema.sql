-- Budget app tables, in their own schema next to job-tracker's "jobs".
-- Money is stored as integer cents so sums are exact.
CREATE SCHEMA IF NOT EXISTS budget;

CREATE TABLE IF NOT EXISTS budget.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (length(trim(name)) > 0),
  kind text NOT NULL CHECK (kind IN ('income', 'expense')),
  color text NOT NULL DEFAULT '#71717a' CHECK (color ~ '^#[0-9a-fA-F]{6}$'),
  archived boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS budget.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date date NOT NULL,
  -- Always positive: whether it's money in or out comes from the category's kind
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  category_id uuid NOT NULL REFERENCES budget.categories (id),
  payee text,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS transactions_date_idx ON budget.transactions (date);
CREATE INDEX IF NOT EXISTS transactions_category_idx ON budget.transactions (category_id);

-- The plan: one amount per category per month (month is always the 1st)
CREATE TABLE IF NOT EXISTS budget.budgets (
  month date NOT NULL CHECK (extract(day FROM month) = 1),
  category_id uuid NOT NULL REFERENCES budget.categories (id),
  planned_cents integer NOT NULL CHECK (planned_cents >= 0),
  PRIMARY KEY (month, category_id)
);
