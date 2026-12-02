-- A month's plan now lists only the categories added to it: a budgets row
-- (even at zero) puts a category on that month's Budget page. Until now every
-- active category showed in every month, so give each month that already has a
-- plan a zero row for the active categories it lacks, keeping those pages as they were.
INSERT INTO budget.budgets (month, category_id, planned_cents)
SELECT m.month, c.id, 0
FROM (SELECT DISTINCT month FROM budget.budgets) m
CROSS JOIN budget.categories c
WHERE NOT c.archived
ON CONFLICT (month, category_id) DO NOTHING;
