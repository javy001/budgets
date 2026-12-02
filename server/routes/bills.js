import express from 'express';
import pool from '../db.js';
import { PG_UNIQUE, cleanText, isCents, isDueDay, isUuid } from '../validation.js';

const router = express.Router();

// in_use: transactions paid it, so it can be archived but not deleted
const SELECT = `
  SELECT b.id, b.name, b.category_id, b.amount_cents, b.due_day, b.archived, b.sort_order,
         EXISTS (SELECT 1 FROM budget.transactions t WHERE t.bill_id = b.id) AS in_use
  FROM budget.bills b`;
const ORDER = 'ORDER BY b.sort_order, b.name';

const DUPLICATE = 'There is already a bill with that name';

// A bill's amount: absent, null (it varies) or more than zero
const badAmount = (v) => v !== undefined && v !== null && !isCents(v);
// A bill always has a due day
const badDueDay = (v) => v === null || !isDueDay(v);

// Bills belong to spending categories only
const isExpenseCategory = async (id) =>
  isUuid(id) &&
  (await pool.query(`SELECT 1 FROM budget.categories WHERE id = $1 AND kind = 'expense'`, [id])).rowCount > 0;
const CATEGORY_ERROR = 'Pick the spending category this bill is paid from';

router.get('/bills', async (_req, res) => {
  const { rows } = await pool.query(`${SELECT} ${ORDER}`);
  res.json(rows);
});

router.post('/bills', async (req, res) => {
  const { category_id, amount_cents = null, due_day } = req.body;
  const name = cleanText(req.body.name);
  if (!name || name.length > 40) return res.status(400).json({ error: 'Name (up to 40 characters) is required' });
  if (badDueDay(due_day)) return res.status(400).json({ error: 'Due day must be 1 to 31' });
  if (badAmount(amount_cents)) return res.status(400).json({ error: 'Amount must be more than zero, or blank' });
  if (!(await isExpenseCategory(category_id))) return res.status(400).json({ error: CATEGORY_ERROR });
  try {
    const { rows } = await pool.query(
      `INSERT INTO budget.bills (name, category_id, amount_cents, due_day, sort_order)
       VALUES ($1, $2, $3, $4, (SELECT coalesce(max(sort_order) + 1, 0) FROM budget.bills))
       RETURNING id`,
      [name, category_id, amount_cents, due_day],
    );
    const { rows: created } = await pool.query(`${SELECT} WHERE b.id = $1`, [rows[0].id]);
    res.status(201).json(created[0]);
  } catch (err) {
    if (err.code === PG_UNIQUE) return res.status(409).json({ error: DUPLICATE });
    throw err;
  }
});

// Body: { ids: [...] }, top first. Declared before /bills/:id.
router.put('/bills/order', async (req, res) => {
  const { ids } = req.body;
  if (!Array.isArray(ids) || ids.length === 0 || !ids.every(isUuid) || new Set(ids).size !== ids.length) {
    return res.status(400).json({ error: 'ids must be a list of bill ids' });
  }
  await pool.query(
    `UPDATE budget.bills b SET sort_order = u.pos - 1
     FROM unnest($1::uuid[]) WITH ORDINALITY AS u (id, pos)
     WHERE b.id = u.id`,
    [ids],
  );
  const { rows } = await pool.query(`${SELECT} ${ORDER}`);
  res.json(rows);
});

router.patch('/bills/:id', async (req, res) => {
  const { id } = req.params;
  if (!isUuid(id)) return res.status(404).json({ error: 'Bill not found' });
  const sets = [];
  const values = [];
  const set = (column, value) => {
    values.push(value);
    sets.push(`${column} = $${values.length}`);
  };
  const { name, category_id, amount_cents, due_day, archived } = req.body;
  if (name !== undefined) {
    const clean = cleanText(name);
    if (!clean || clean.length > 40) return res.status(400).json({ error: 'Name is required' });
    set('name', clean);
  }
  if (category_id !== undefined) {
    if (!(await isExpenseCategory(category_id))) return res.status(400).json({ error: CATEGORY_ERROR });
    set('category_id', category_id);
  }
  if (amount_cents !== undefined) {
    if (badAmount(amount_cents)) return res.status(400).json({ error: 'Amount must be more than zero, or blank' });
    set('amount_cents', amount_cents);
  }
  if (due_day !== undefined) {
    if (badDueDay(due_day)) return res.status(400).json({ error: 'Due day must be 1 to 31' });
    set('due_day', due_day);
  }
  if (archived !== undefined) {
    if (typeof archived !== 'boolean') return res.status(400).json({ error: 'Invalid archived' });
    set('archived', archived);
  }
  if (sets.length === 0) return res.status(400).json({ error: 'Nothing to update' });
  // A bill's payments are in its category: once it has any, it stays there
  if (category_id !== undefined) {
    const { rows } = await pool.query(
      `SELECT 1 FROM budget.transactions WHERE bill_id = $1 AND category_id <> $2 LIMIT 1`,
      [id, category_id],
    );
    if (rows.length > 0) {
      return res.status(409).json({ error: 'This bill has payments in its category, so it can’t move to another one' });
    }
  }
  try {
    values.push(id);
    const { rowCount } = await pool.query(
      `UPDATE budget.bills SET ${sets.join(', ')} WHERE id = $${values.length}`,
      values,
    );
    if (rowCount === 0) return res.status(404).json({ error: 'Bill not found' });
    const { rows } = await pool.query(`${SELECT} WHERE b.id = $1`, [id]);
    res.json(rows[0]);
  } catch (err) {
    if (err.code === PG_UNIQUE) return res.status(409).json({ error: DUPLICATE });
    throw err;
  }
});

// Only bills nothing has paid can be deleted; others are archived, so past
// payments keep their bill
router.delete('/bills/:id', async (req, res) => {
  const { id } = req.params;
  if (!isUuid(id)) return res.status(404).json({ error: 'Bill not found' });
  const { rowCount } = await pool.query(
    `DELETE FROM budget.bills b
     WHERE b.id = $1 AND NOT EXISTS (SELECT 1 FROM budget.transactions t WHERE t.bill_id = b.id)`,
    [id],
  );
  if (rowCount === 0) {
    const { rows } = await pool.query('SELECT 1 FROM budget.bills WHERE id = $1', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Bill not found' });
    return res.status(409).json({ error: 'This bill has payments. Archive it instead.' });
  }
  res.status(204).end();
});

export default router;
