-- Transactions may be negative: a refund on an expense, or a correction to
-- income. The category's kind still says which way money normally flows; a
-- negative amount runs the other way and nets against that category. Zero is
-- still refused.
ALTER TABLE budget.transactions DROP CONSTRAINT IF EXISTS transactions_amount_cents_check;
ALTER TABLE budget.transactions
  ADD CONSTRAINT transactions_amount_cents_check CHECK (amount_cents <> 0);
