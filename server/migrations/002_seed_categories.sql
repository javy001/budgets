-- Starter categories; rename, recolor or archive them in the app
INSERT INTO budget.categories (name, kind, color, sort_order) VALUES
  ('Salary',    'income',  '#2563eb', 0),
  ('Freelance', 'income',  '#0ea5e9', 1),
  ('Rent',      'expense', '#6366f1', 0),
  ('Groceries', 'expense', '#0891b2', 1),
  ('Dining',    'expense', '#db2777', 2),
  ('Utilities', 'expense', '#ca8a04', 3),
  ('Transport', 'expense', '#0d9488', 4),
  ('Fun',       'expense', '#9333ea', 5),
  ('Savings',   'expense', '#16a34a', 6)
ON CONFLICT (name) DO NOTHING;
