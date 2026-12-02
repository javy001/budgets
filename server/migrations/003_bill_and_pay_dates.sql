-- Bills and paydays. An expense category with a due_day is a bill, due that day
-- each month (the last day in shorter months). An income category with a
-- pay_date is paid every two weeks, counting forward and back from that date.
ALTER TABLE budget.categories
  ADD COLUMN IF NOT EXISTS due_day smallint CHECK (due_day BETWEEN 1 AND 31),
  ADD COLUMN IF NOT EXISTS pay_date date;

ALTER TABLE budget.categories
  ADD CONSTRAINT categories_due_day_expense CHECK (due_day IS NULL OR kind = 'expense'),
  ADD CONSTRAINT categories_pay_date_income CHECK (pay_date IS NULL OR kind = 'income');

-- Salary: every other Friday, starting Fri Dec 4, 2026
UPDATE budget.categories SET pay_date = '2026-12-04'
WHERE name = 'Salary' AND kind = 'income' AND pay_date IS NULL;
