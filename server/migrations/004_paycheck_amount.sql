-- How much each paycheck brings in, for income paid every two weeks. A month's
-- expected income is this times the month's paydays unless a plan is typed in.
ALTER TABLE budget.categories
  ADD COLUMN IF NOT EXISTS paycheck_cents integer CHECK (paycheck_cents > 0);

ALTER TABLE budget.categories
  ADD CONSTRAINT categories_paycheck_income CHECK (paycheck_cents IS NULL OR kind = 'income');
