import express from 'express';
import pool from '../db.js';
import { PG_UNIQUE, cleanText, isColor, isDueDay, isMonth, isUuid, monthStart } from '../validation.js';

const router = express.Router();

// in_use: has transactions, so it can be archived but not deleted
const SELECT = `
  SELECT k.id, k.name, k.color, k.archived, k.sort_order, k.statement_day, k.payment_day,
         (SELECT max(t.created_at) FROM budget.transactions t WHERE t.card_id = k.id) AS last_used,
         EXISTS (SELECT 1 FROM budget.transactions t WHERE t.card_id = k.id) AS in_use
  FROM budget.cards k`;
const ORDER = 'ORDER BY k.sort_order, k.name';

const DUPLICATE = 'There is already a card with that name';

router.get('/cards', async (_req, res) => {
  const { rows } = await pool.query(`${SELECT} ${ORDER}`);
  res.json(rows);
});

// Statement and payment days come as a pair: both days, or both null
const badBilling = (statement, payment) =>
  !isDueDay(statement) || !isDueDay(payment) || (statement === null) !== (payment === null);
const BILLING_ERROR = 'Give both the statement day and the payment day (1 to 31), or neither';

router.post('/cards', async (req, res) => {
  const { color = '#71717a', statement_day = null, payment_day = null } = req.body;
  const name = cleanText(req.body.name);
  if (!name || name.length > 40 || !isColor(color)) {
    return res.status(400).json({ error: 'Name (up to 40 characters) and color are required' });
  }
  if (badBilling(statement_day, payment_day)) return res.status(400).json({ error: BILLING_ERROR });
  try {
    const { rows } = await pool.query(
      `INSERT INTO budget.cards (name, color, statement_day, payment_day, sort_order)
       VALUES ($1, $2, $3, $4, (SELECT coalesce(max(sort_order) + 1, 0) FROM budget.cards))
       RETURNING id`,
      [name, color, statement_day, payment_day],
    );
    const { rows: created } = await pool.query(`${SELECT} WHERE k.id = $1`, [rows[0].id]);
    res.status(201).json(created[0]);
  } catch (err) {
    if (err.code === PG_UNIQUE) return res.status(409).json({ error: DUPLICATE });
    throw err;
  }
});

// Body: { ids: [...] }, top first. Declared before /cards/:id.
router.put('/cards/order', async (req, res) => {
  const { ids } = req.body;
  if (!Array.isArray(ids) || ids.length === 0 || !ids.every(isUuid) || new Set(ids).size !== ids.length) {
    return res.status(400).json({ error: 'ids must be a list of card ids' });
  }
  await pool.query(
    `UPDATE budget.cards k SET sort_order = u.pos - 1
     FROM unnest($1::uuid[]) WITH ORDINALITY AS u (id, pos)
     WHERE k.id = u.id`,
    [ids],
  );
  const { rows } = await pool.query(`${SELECT} ${ORDER}`);
  res.json(rows);
});

router.patch('/cards/:id', async (req, res) => {
  const { id } = req.params;
  if (!isUuid(id)) return res.status(404).json({ error: 'Card not found' });
  const sets = [];
  const values = [];
  const set = (column, value) => {
    values.push(value);
    sets.push(`${column} = $${values.length}`);
  };
  const { name, color, archived } = req.body;
  if (name !== undefined) {
    const clean = cleanText(name);
    if (!clean || clean.length > 40) return res.status(400).json({ error: 'Name is required' });
    set('name', clean);
  }
  if (color !== undefined) {
    if (!isColor(color)) return res.status(400).json({ error: 'Color must be a hex value' });
    set('color', color);
  }
  if (archived !== undefined) {
    if (typeof archived !== 'boolean') return res.status(400).json({ error: 'Invalid archived' });
    set('archived', archived);
  }
  const { statement_day, payment_day } = req.body;
  if (statement_day !== undefined || payment_day !== undefined) {
    if (badBilling(statement_day ?? null, payment_day ?? null)) {
      return res.status(400).json({ error: BILLING_ERROR });
    }
    set('statement_day', statement_day ?? null);
    set('payment_day', payment_day ?? null);
  }
  if (sets.length === 0) return res.status(400).json({ error: 'Nothing to update' });
  try {
    values.push(id);
    const { rowCount } = await pool.query(
      `UPDATE budget.cards SET ${sets.join(', ')} WHERE id = $${values.length}`,
      values,
    );
    if (rowCount === 0) return res.status(404).json({ error: 'Card not found' });
    const { rows } = await pool.query(`${SELECT} WHERE k.id = $1`, [id]);
    res.json(rows[0]);
  } catch (err) {
    if (err.code === PG_UNIQUE) return res.status(409).json({ error: DUPLICATE });
    throw err;
  }
});

// Only unused cards can be deleted; ones with transactions are archived instead,
// so past spending keeps its card
router.delete('/cards/:id', async (req, res) => {
  const { id } = req.params;
  if (!isUuid(id)) return res.status(404).json({ error: 'Card not found' });
  const { rowCount } = await pool.query(
    `DELETE FROM budget.cards k
     WHERE k.id = $1 AND NOT EXISTS (SELECT 1 FROM budget.transactions t WHERE t.card_id = k.id)`,
    [id],
  );
  if (rowCount === 0) {
    const { rows } = await pool.query('SELECT 1 FROM budget.cards WHERE id = $1', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Card not found' });
    return res.status(409).json({ error: 'This card has transactions. Archive it instead.' });
  }
  res.status(204).end();
});

// GET /reports/cards?month=YYYY-MM: the month's spending per card and category.
// card_id is null for spending on no card (cash or debit).
router.get('/reports/cards', async (req, res) => {
  const { month } = req.query;
  if (!isMonth(month)) return res.status(400).json({ error: 'month must be YYYY-MM' });
  const { rows } = await pool.query(
    `SELECT t.card_id, k.name AS card_name, k.color AS card_color,
            c.id AS category_id, c.name, c.color, sum(t.amount_cents)::int AS total_cents
     FROM budget.transactions t
     JOIN budget.categories c ON c.id = t.category_id AND c.kind = 'expense'
     LEFT JOIN budget.cards k ON k.id = t.card_id
     WHERE t.date >= $1::date AND t.date < ($1::date + interval '1 month')
     GROUP BY t.card_id, k.name, k.color, k.sort_order, c.id, c.name, c.color, c.sort_order
     ORDER BY k.sort_order NULLS LAST, k.name, c.sort_order, c.name`,
    [monthStart(month)],
  );
  res.json(rows);
});

// GET /reports/card-activity?month=YYYY-MM: spending per day, card, category
// and bill from two months before `month` through its end, enough to cover
// every card statement that's open or due in it. card_id is null for cash or
// debit, bill_id for spending that paid no bill.
router.get('/reports/card-activity', async (req, res) => {
  const { month } = req.query;
  if (!isMonth(month)) return res.status(400).json({ error: 'month must be YYYY-MM' });
  const { rows } = await pool.query(
    `SELECT t.card_id, t.category_id, t.bill_id, t.date, sum(t.amount_cents)::int AS total_cents
     FROM budget.transactions t
     JOIN budget.categories c ON c.id = t.category_id AND c.kind = 'expense'
     WHERE t.date >= ($1::date - interval '2 months') AND t.date < ($1::date + interval '1 month')
     GROUP BY t.card_id, t.category_id, t.bill_id, t.date
     ORDER BY t.date`,
    [monthStart(month)],
  );
  res.json(rows);
});

export default router;
