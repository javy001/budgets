import express from 'express';
import pool from '../db.js';
import { isCents, isMonth, isUuid, monthStart } from '../validation.js';

const router = express.Router();

// One line per category on the month's plan: what was planned and what actually
// happened. A category is on the plan once it has a budgets row for the month,
// even at zero. One that's off the plan still shows if it has activity that
// month, so the totals add up; in_plan tells the two apart.
//
// Each line carries its category's bills: the active ones, plus archived ones
// that were paid this month. paid_cents is what the month's transactions paid
// toward each.
const linesFor = async (month) => {
  const { rows } = await pool.query(
    `SELECT c.id AS category_id, c.name, c.kind, c.color, c.pay_date, c.paycheck_cents,
            coalesce(b.planned_cents, 0) AS planned_cents,
            coalesce(a.actual_cents, 0) AS actual_cents,
            b.category_id IS NOT NULL AS in_plan
     FROM budget.categories c
     LEFT JOIN budget.budgets b ON b.category_id = c.id AND b.month = $1::date
     LEFT JOIN (
       SELECT category_id, sum(amount_cents)::int AS actual_cents
       FROM budget.transactions
       WHERE date >= $1::date AND date < ($1::date + interval '1 month')
       GROUP BY category_id
     ) a ON a.category_id = c.id
     WHERE b.category_id IS NOT NULL OR a.actual_cents IS NOT NULL
     ORDER BY c.kind DESC, c.sort_order, c.name`,
    [monthStart(month)],
  );
  const { rows: bills } = await pool.query(
    `SELECT b.id, b.name, b.category_id, b.amount_cents, b.due_day, b.archived,
            coalesce(p.paid_cents, 0) AS paid_cents
     FROM budget.bills b
     LEFT JOIN (
       SELECT bill_id, sum(amount_cents)::int AS paid_cents
       FROM budget.transactions
       WHERE bill_id IS NOT NULL AND date >= $1::date AND date < ($1::date + interval '1 month')
       GROUP BY bill_id
     ) p ON p.bill_id = b.id
     WHERE NOT b.archived OR p.paid_cents IS NOT NULL
     ORDER BY b.due_day, b.sort_order, b.name`,
    [monthStart(month)],
  );
  return rows.map((l) => ({ ...l, bills: bills.filter((b) => b.category_id === l.category_id) }));
};

router.get('/budgets/:month', async (req, res) => {
  const { month } = req.params;
  if (!isMonth(month)) return res.status(400).json({ error: 'month must be YYYY-MM' });
  res.json(await linesFor(month));
});

// What every earlier month left behind: all income minus all spending before
// this month. A running balance, so a surplus or deficit keeps carrying forward.
router.get('/carryover/:month', async (req, res) => {
  const { month } = req.params;
  if (!isMonth(month)) return res.status(400).json({ error: 'month must be YYYY-MM' });
  const { rows } = await pool.query(
    `SELECT coalesce(sum(CASE WHEN c.kind = 'income' THEN t.amount_cents ELSE -t.amount_cents END), 0)
              AS carryover_cents
     FROM budget.transactions t
     JOIN budget.categories c ON c.id = t.category_id
     WHERE t.date < $1::date`,
    [monthStart(month)],
  );
  // sum() of integers is a bigint, which pg hands back as a string
  res.json({ carryover_cents: Number(rows[0].carryover_cents) });
});

// Body: { lines: [{ category_id, planned_cents }] }. Sets the plan for those
// categories and leaves the rest alone.
router.put('/budgets/:month', async (req, res) => {
  const { month } = req.params;
  const { lines } = req.body;
  if (!isMonth(month)) return res.status(400).json({ error: 'month must be YYYY-MM' });
  if (
    !Array.isArray(lines) ||
    lines.length === 0 ||
    !lines.every((l) => isUuid(l?.category_id) && isCents(l?.planned_cents, { allowZero: true }))
  ) {
    return res.status(400).json({ error: 'Each line needs a category and an amount of zero or more' });
  }
  await pool.query(
    `INSERT INTO budget.budgets (month, category_id, planned_cents)
     SELECT $1::date, u.category_id, u.planned_cents
     FROM unnest($2::uuid[], $3::int[]) AS u (category_id, planned_cents)
     ON CONFLICT (month, category_id) DO UPDATE SET planned_cents = EXCLUDED.planned_cents`,
    [monthStart(month), lines.map((l) => l.category_id), lines.map((l) => l.planned_cents)],
  );
  res.json(await linesFor(month));
});

// Body: { category_ids: [...] }. Puts those categories on the month's plan at
// zero; ones already on it keep their amounts.
router.post('/budgets/:month/categories', async (req, res) => {
  const { month } = req.params;
  const ids = req.body?.category_ids;
  if (!isMonth(month)) return res.status(400).json({ error: 'month must be YYYY-MM' });
  if (!Array.isArray(ids) || ids.length === 0 || !ids.every(isUuid)) {
    return res.status(400).json({ error: 'Pick at least one category to add' });
  }
  const { rowCount } = await pool.query(
    `INSERT INTO budget.budgets (month, category_id, planned_cents)
     SELECT $1::date, c.id, 0
     FROM budget.categories c
     WHERE c.id = ANY($2::uuid[])
     ON CONFLICT (month, category_id) DO NOTHING`,
    [monthStart(month), ids],
  );
  res.json({ added: rowCount, lines: await linesFor(month) });
});

// Takes a category off the month's plan, amount and all. Its transactions stay.
router.delete('/budgets/:month/categories/:id', async (req, res) => {
  const { month, id } = req.params;
  if (!isMonth(month) || !isUuid(id)) return res.status(400).json({ error: 'Bad month or category' });
  await pool.query('DELETE FROM budget.budgets WHERE month = $1::date AND category_id = $2', [
    monthStart(month),
    id,
  ]);
  res.json(await linesFor(month));
});

// Copy another month's plan (its categories and amounts) into this one, without
// overwriting amounts already set here
router.post('/budgets/:month/copy-from/:from', async (req, res) => {
  const { month, from } = req.params;
  if (!isMonth(month) || !isMonth(from) || month === from) {
    return res.status(400).json({ error: 'Pick two different months (YYYY-MM)' });
  }
  const { rowCount } = await pool.query(
    `INSERT INTO budget.budgets (month, category_id, planned_cents)
     SELECT $1::date, b.category_id, b.planned_cents
     FROM budget.budgets b
     JOIN budget.categories c ON c.id = b.category_id AND NOT c.archived
     WHERE b.month = $2::date
     ON CONFLICT (month, category_id) DO NOTHING`,
    [monthStart(month), monthStart(from)],
  );
  res.json({ copied: rowCount, lines: await linesFor(month) });
});

export default router;
