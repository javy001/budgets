-- Transactions can be dragged into any order within a day. sort_time is the
-- time a transaction sorts by (latest first); dropping one gives the day's
-- transactions new times that fit the order it was dropped in. created_at stays
-- when it was entered, for "recently used".
ALTER TABLE budget.transactions ADD COLUMN IF NOT EXISTS sort_time timestamptz NOT NULL DEFAULT now();
UPDATE budget.transactions SET sort_time = created_at;
CREATE INDEX IF NOT EXISTS transactions_date_order_idx ON budget.transactions (date, sort_time);
