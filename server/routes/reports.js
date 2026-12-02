import express from 'express';
import pool from '../db.js';
import { isMonth, monthStart } from '../validation.js';

const router = express.Router();

// Every 'YYYY-MM' from `from` to `to`, inclusive
const monthsBetween = (from, to) => {
  const out = [];
  let [y, m] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
};

// GET /reports/trend?from=YYYY-MM&to=YYYY-MM (at most 24 months)
// Actual totals per month and category, plus the planned expense total per month.
router.get('/reports/trend', async (req, res) => {
  const { from, to } = req.query;
  if (!isMonth(from) || !isMonth(to) || from > to) {
    return res.status(400).json({ error: 'from and to must be YYYY-MM, from first' });
  }
  const months = monthsBetween(from, to);
  if (months.length > 24) return res.status(400).json({ error: 'Pick 24 months or fewer' });

  const range = [monthStart(from), monthStart(to)];
  const [actual, planned] = await Promise.all([
    pool.query(
      `SELECT to_char(t.date, 'YYYY-MM') AS month, c.id AS category_id, c.name, c.kind, c.color,
              sum(t.amount_cents)::int AS total_cents
       FROM budget.transactions t
       JOIN budget.categories c ON c.id = t.category_id
       WHERE t.date >= $1::date AND t.date < ($2::date + interval '1 month')
       GROUP BY 1, 2, 3, 4, 5
       ORDER BY 1, c.sort_order`,
      range,
    ),
    pool.query(
      `SELECT to_char(b.month, 'YYYY-MM') AS month, sum(b.planned_cents)::int AS planned_cents
       FROM budget.budgets b
       JOIN budget.categories c ON c.id = b.category_id AND c.kind = 'expense'
       WHERE b.month BETWEEN $1::date AND $2::date
       GROUP BY 1`,
      range,
    ),
  ]);
  res.json({ months, rows: actual.rows, planned: planned.rows });
});

export default router;
