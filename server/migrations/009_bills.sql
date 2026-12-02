-- Bills become their own thing. Until now a bill was an expense category with a
-- due_day; now a bill belongs to an expense category, several can share one
-- (Electric, Water and Internet under Utilities), and a transaction can say
-- which bill it paid.
CREATE TABLE IF NOT EXISTS budget.bills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (length(trim(name)) > 0),
  category_id uuid NOT NULL REFERENCES budget.categories (id),
  -- What it usually costs; NULL when it varies
  amount_cents integer CHECK (amount_cents > 0),
  due_day smallint NOT NULL CHECK (due_day BETWEEN 1 AND 31),
  archived boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  -- Lets transactions check that a bill belongs to their category
  UNIQUE (id, category_id)
);
CREATE INDEX IF NOT EXISTS bills_category_idx ON budget.bills (category_id);

-- The bill a transaction paid. It must be one of the transaction's category's
-- bills: the pair is checked against the bill, and NULL skips the check.
ALTER TABLE budget.transactions ADD COLUMN IF NOT EXISTS bill_id uuid;
ALTER TABLE budget.transactions
  ADD CONSTRAINT transactions_bill_fk FOREIGN KEY (bill_id, category_id)
  REFERENCES budget.bills (id, category_id);
CREATE INDEX IF NOT EXISTS transactions_bill_idx ON budget.transactions (bill_id);

-- Each category that was a bill becomes one bill of the same name. Its amount
-- is the category's latest plan above zero, if it ever had one.
INSERT INTO budget.bills (name, category_id, amount_cents, due_day, archived, sort_order)
SELECT c.name, c.id,
       (SELECT b.planned_cents FROM budget.budgets b
        WHERE b.category_id = c.id AND b.planned_cents > 0
        ORDER BY b.month DESC LIMIT 1),
       c.due_day, c.archived,
       row_number() OVER (ORDER BY c.sort_order, c.name) - 1
FROM budget.categories c
WHERE c.kind = 'expense' AND c.due_day IS NOT NULL;

-- The whole category was the bill, so everything spent in it paid that bill
UPDATE budget.transactions t SET bill_id = b.id
FROM budget.bills b
WHERE b.category_id = t.category_id AND t.bill_id IS NULL;

ALTER TABLE budget.categories DROP CONSTRAINT IF EXISTS categories_due_day_expense;
ALTER TABLE budget.categories DROP COLUMN IF EXISTS due_day;
