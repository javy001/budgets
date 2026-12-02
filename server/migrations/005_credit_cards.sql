-- Credit cards a transaction can be charged to. No card means cash or debit.
CREATE TABLE IF NOT EXISTS budget.cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (length(trim(name)) > 0),
  color text NOT NULL DEFAULT '#71717a' CHECK (color ~ '^#[0-9a-fA-F]{6}$'),
  archived boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0
);

ALTER TABLE budget.transactions
  ADD COLUMN IF NOT EXISTS card_id uuid REFERENCES budget.cards (id);
CREATE INDEX IF NOT EXISTS transactions_card_idx ON budget.transactions (card_id);
