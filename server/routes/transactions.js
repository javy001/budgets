import express from 'express';
import pool from '../db.js';
import {
  PG_FOREIGN_KEY,
  cleanText,
  isDate,
  isMonth,
  isOptionalText,
  isSignedCents,
  isUuid,
  monthStart,
} from '../validation.js';

const router = express.Router();

const SELECT = `
  SELECT t.id, t.date, t.amount_cents, t.category_id, t.card_id, t.payee, t.note, t.created_at,
         c.name AS category_name, c.kind AS category_kind, c.color AS category_color,
         k.name AS card_name, k.color AS card_color
  FROM budget.transactions t
  JOIN budget.categories c ON c.id = t.category_id
  LEFT JOIN budget.cards k ON k.id = t.card_id`;

const selectOne = async (id) => (await pool.query(`${SELECT} WHERE t.id = $1`, [id])).rows[0];

// GET /transactions?month=YYYY-MM[&category=<id>]
router.get('/transactions', async (req, res) => {
  const { month, category } = req.query;
  if (!isMonth(month)) return res.status(400).json({ error: 'month must be YYYY-MM' });
  const values = [monthStart(month)];
  let where = `t.date >= $1::date AND t.date < ($1::date + interval '1 month')`;
  if (category !== undefined) {
    if (!isUuid(category)) return res.status(400).json({ error: 'Invalid category' });
    values.push(category);
    where += ` AND t.category_id = $2`;
  }
  const { rows } = await pool.query(
    `${SELECT} WHERE ${where} ORDER BY t.date DESC, t.created_at DESC`,
    values,
  );
  res.json(rows);
});

const checkFields = ({ date, amount_cents, category_id, card_id, payee, note }, partial) => {
  const has = (v) => !partial || v !== undefined;
  if (has(date) && !isDate(date)) return 'Date must be YYYY-MM-DD';
  if (has(amount_cents) && !isSignedCents(amount_cents)) return 'Amount can’t be zero';
  if (has(category_id) && !isUuid(category_id)) return 'Category is required';
  // Optional: null (or left out) means no card
  if (card_id !== undefined && card_id !== null && !isUuid(card_id)) return 'Unknown card';
  if (!isOptionalText(payee) || !isOptionalText(note, 500)) return 'Payee or note is too long';
  return null;
};

router.post('/transactions', async (req, res) => {
  const error = checkFields(req.body, false);
  if (error) return res.status(400).json({ error });
  const { date, amount_cents, category_id, card_id = null, payee, note } = req.body;
  try {
    const { rows } = await pool.query(
      `INSERT INTO budget.transactions (date, amount_cents, category_id, card_id, payee, note)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [date, amount_cents, category_id, card_id, cleanText(payee), cleanText(note)],
    );
    res.status(201).json(await selectOne(rows[0].id));
  } catch (err) {
    if (err.code === PG_FOREIGN_KEY) return res.status(400).json({ error: 'Unknown category or card' });
    throw err;
  }
});

router.patch('/transactions/:id', async (req, res) => {
  const { id } = req.params;
  if (!isUuid(id)) return res.status(404).json({ error: 'Transaction not found' });
  const error = checkFields(req.body, true);
  if (error) return res.status(400).json({ error });

  const sets = [];
  const values = [];
  for (const column of ['date', 'amount_cents', 'category_id', 'card_id', 'payee', 'note']) {
    if (req.body[column] === undefined) continue;
    const value = column === 'payee' || column === 'note' ? cleanText(req.body[column]) : req.body[column];
    values.push(value);
    sets.push(`${column} = $${values.length}`);
  }
  if (sets.length === 0) return res.status(400).json({ error: 'Nothing to update' });

  try {
    values.push(id);
    const { rowCount } = await pool.query(
      `UPDATE budget.transactions SET ${sets.join(', ')} WHERE id = $${values.length}`,
      values,
    );
    if (rowCount === 0) return res.status(404).json({ error: 'Transaction not found' });
    res.json(await selectOne(id));
  } catch (err) {
    if (err.code === PG_FOREIGN_KEY) return res.status(400).json({ error: 'Unknown category or card' });
    throw err;
  }
});

router.delete('/transactions/:id', async (req, res) => {
  const { id } = req.params;
  if (!isUuid(id)) return res.status(404).json({ error: 'Transaction not found' });
  const { rowCount } = await pool.query('DELETE FROM budget.transactions WHERE id = $1', [id]);
  if (rowCount === 0) return res.status(404).json({ error: 'Transaction not found' });
  res.status(204).end();
});

export default router;
