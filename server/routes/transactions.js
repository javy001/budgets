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
  SELECT t.id, t.date, t.amount_cents, t.category_id, t.card_id, t.bill_id, t.payee, t.note, t.created_at,
         c.name AS category_name, c.kind AS category_kind, c.color AS category_color,
         k.name AS card_name, k.color AS card_color, b.name AS bill_name
  FROM budget.transactions t
  JOIN budget.categories c ON c.id = t.category_id
  LEFT JOIN budget.cards k ON k.id = t.card_id
  LEFT JOIN budget.bills b ON b.id = t.bill_id`;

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
    `${SELECT} WHERE ${where} ORDER BY t.date DESC, t.sort_time DESC`,
    values,
  );
  res.json(rows);
});

// A foreign key failed: the category, card or bill is gone, or the bill belongs to another category
const BAD_REFERENCE = 'Unknown category or card, or that bill isn’t in the category';

const checkFields = ({ date, amount_cents, category_id, card_id, bill_id, payee, note }, partial) => {
  const has = (v) => !partial || v !== undefined;
  if (has(date) && !isDate(date)) return 'Date must be YYYY-MM-DD';
  if (has(amount_cents) && !isSignedCents(amount_cents)) return 'Amount can’t be zero';
  if (has(category_id) && !isUuid(category_id)) return 'Category is required';
  // Optional: null (or left out) means no card
  if (card_id !== undefined && card_id !== null && !isUuid(card_id)) return 'Unknown card';
  // Optional: the bill this paid, which must be one of the category's bills
  if (bill_id !== undefined && bill_id !== null && !isUuid(bill_id)) return 'Unknown bill';
  if (!isOptionalText(payee) || !isOptionalText(note, 500)) return 'Payee or note is too long';
  return null;
};

router.post('/transactions', async (req, res) => {
  const error = checkFields(req.body, false);
  if (error) return res.status(400).json({ error });
  const { date, amount_cents, category_id, card_id = null, bill_id = null, payee, note } = req.body;
  try {
    const { rows } = await pool.query(
      `INSERT INTO budget.transactions (date, amount_cents, category_id, card_id, bill_id, payee, note)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [date, amount_cents, category_id, card_id, bill_id, cleanText(payee), cleanText(note)],
    );
    res.status(201).json(await selectOne(rows[0].id));
  } catch (err) {
    if (err.code === PG_FOREIGN_KEY) return res.status(400).json({ error: BAD_REFERENCE });
    throw err;
  }
});

// PUT /transactions/order { date, ids }: one day's transactions, top first.
// Moves any of them from another day onto this date, and gives each a new
// sort_time that keeps this order. ids must be the whole day, or nothing changes.
router.put('/transactions/order', async (req, res) => {
  const { date, ids } = req.body ?? {};
  if (!isDate(date)) return res.status(400).json({ error: 'Date must be YYYY-MM-DD' });
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 1000 || !ids.every(isUuid)) {
    return res.status(400).json({ error: 'ids must list the day’s transactions' });
  }
  if (new Set(ids).size !== ids.length) return res.status(400).json({ error: 'ids lists one twice' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // The first id gets now() and each next one a millisecond earlier, so the
    // day keeps this order and anything entered later still lands on top
    const { rowCount } = await client.query(
      `UPDATE budget.transactions t
       SET date = $1, sort_time = now() - (o.i * interval '1 millisecond')
       FROM unnest($2::uuid[]) WITH ORDINALITY AS o(id, i)
       WHERE t.id = o.id`,
      [date, ids],
    );
    if (rowCount !== ids.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Transaction not found' });
    }
    const { rows } = await client.query(
      'SELECT count(*)::int AS others FROM budget.transactions WHERE date = $1 AND NOT (id = ANY($2::uuid[]))',
      [date, ids],
    );
    if (rows[0].others > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'That day changed since the list loaded. Try again.' });
    }
    await client.query('COMMIT');
    res.status(204).end();
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

router.patch('/transactions/:id', async (req, res) => {
  const { id } = req.params;
  if (!isUuid(id)) return res.status(404).json({ error: 'Transaction not found' });
  const error = checkFields(req.body, true);
  if (error) return res.status(400).json({ error });

  const sets = [];
  const values = [];
  for (const column of ['date', 'amount_cents', 'category_id', 'card_id', 'bill_id', 'payee', 'note']) {
    if (req.body[column] === undefined) continue;
    const value = column === 'payee' || column === 'note' ? cleanText(req.body[column]) : req.body[column];
    values.push(value);
    sets.push(`${column} = $${values.length}`);
    // A new date puts it at the top of its new day, as if just entered
    if (column === 'date') {
      sets.push(`sort_time = CASE WHEN date = $${values.length}::date THEN sort_time ELSE now() END`);
    }
    // A new category without a bill given keeps the bill only if it's one of the new category's
    if (column === 'category_id' && req.body.bill_id === undefined) {
      sets.push(
        `bill_id = (SELECT b.id FROM budget.bills b WHERE b.id = bill_id AND b.category_id = $${values.length})`,
      );
    }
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
    if (err.code === PG_FOREIGN_KEY) return res.status(400).json({ error: BAD_REFERENCE });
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
