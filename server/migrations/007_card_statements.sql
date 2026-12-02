-- When each card's statement closes and its payment is due, as days of the
-- month (the last day in shorter months). A statement covers the charges after
-- the previous closing day through this one, and is due on the first payment
-- day after it. Both blank: the card's charges count as cash on the day.
ALTER TABLE budget.cards
  ADD COLUMN IF NOT EXISTS statement_day smallint CHECK (statement_day BETWEEN 1 AND 31),
  ADD COLUMN IF NOT EXISTS payment_day smallint CHECK (payment_day BETWEEN 1 AND 31);
