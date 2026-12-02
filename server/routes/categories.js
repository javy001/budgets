import express from 'express';
import pool from '../db.js';
import {
  PG_CHECK,
  PG_UNIQUE,
  cleanText,
  isColor,
  isDate,
  isCents,
  isDueDay,
  isKind,
  isUuid,
} from '../validation.js';

const router = express.Router();

// Due days are for spending categories, paydays for income ones
const SCHEDULE_ERROR =
  'Only spending categories have a due day, and only income has a payday and paycheck amount';

// due_day, pay_date and paycheck_cents are optional; undefined leaves them out, null clears them
const scheduleError = ({ due_day, pay_date, paycheck_cents }) => {
  if (due_day !== undefined && !isDueDay(due_day)) return 'Due day must be 1 to 31';
  if (pay_date !== undefined && pay_date !== null && !isDate(pay_date)) return 'Payday must be a date';
  if (paycheck_cents !== undefined && paycheck_cents !== null && !isCents(paycheck_cents)) {
    return 'Paycheck amount must be more than zero';
  }
  return undefined;
};

// last_used lets the category picker put recently used categories first
const SELECT = `
  SELECT c.id, c.name, c.kind, c.color, c.archived, c.sort_order, c.due_day, c.pay_date, c.paycheck_cents,
         (SELECT max(t.created_at) FROM budget.transactions t WHERE t.category_id = c.id)
           AS last_used,
         EXISTS (SELECT 1 FROM budget.transactions t WHERE t.category_id = c.id) AS in_use
  FROM budget.categories c`;

router.get('/categories', async (_req, res) => {
  const { rows } = await pool.query(`${SELECT} ORDER BY c.kind DESC, c.sort_order, c.name`);
  res.json(rows);
});

router.post('/categories', async (req, res) => {
  const { kind, color = '#71717a', due_day = null, pay_date = null, paycheck_cents = null } = req.body;
  const name = cleanText(req.body.name);
  if (!name || name.length > 40 || !isKind(kind) || !isColor(color)) {
    return res.status(400).json({ error: 'Name (up to 40 characters), kind and color are required' });
  }
  const badSchedule = scheduleError({ due_day, pay_date, paycheck_cents });
  if (badSchedule) return res.status(400).json({ error: badSchedule });
  try {
    const { rows } = await pool.query(
      `INSERT INTO budget.categories (name, kind, color, due_day, pay_date, paycheck_cents, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6,
         (SELECT coalesce(max(sort_order) + 1, 0) FROM budget.categories WHERE kind = $2))
       RETURNING id`,
      [name, kind, color, due_day, pay_date, paycheck_cents],
    );
    const { rows: created } = await pool.query(`${SELECT} WHERE c.id = $1`, [rows[0].id]);
    res.status(201).json(created[0]);
  } catch (err) {
    if (err.code === PG_UNIQUE) return res.status(409).json({ error: 'That category already exists' });
    if (err.code === PG_CHECK) return res.status(400).json({ error: SCHEDULE_ERROR });
    throw err;
  }
});

// Body: { ids: [...] }, top first. Each gets its position as sort_order.
// Declared before /categories/:id so "order" isn't taken for an id.
router.put('/categories/order', async (req, res) => {
  const { ids } = req.body;
  if (!Array.isArray(ids) || ids.length === 0 || !ids.every(isUuid) || new Set(ids).size !== ids.length) {
    return res.status(400).json({ error: 'ids must be a list of category ids' });
  }
  await pool.query(
    `UPDATE budget.categories c SET sort_order = u.pos - 1
     FROM unnest($1::uuid[]) WITH ORDINALITY AS u (id, pos)
     WHERE c.id = u.id`,
    [ids],
  );
  const { rows } = await pool.query(`${SELECT} ORDER BY c.kind DESC, c.sort_order, c.name`);
  res.json(rows);
});

router.patch('/categories/:id', async (req, res) => {
  const { id } = req.params;
  if (!isUuid(id)) return res.status(404).json({ error: 'Category not found' });

  const sets = [];
  const values = [];
  const set = (column, value) => {
    values.push(value);
    sets.push(`${column} = $${values.length}`);
  };
  const { name, color, archived, sort_order, due_day, pay_date, paycheck_cents } = req.body;
  const badSchedule = scheduleError({ due_day, pay_date, paycheck_cents });
  if (badSchedule) return res.status(400).json({ error: badSchedule });
  if (due_day !== undefined) set('due_day', due_day);
  if (pay_date !== undefined) set('pay_date', pay_date);
  if (paycheck_cents !== undefined) set('paycheck_cents', paycheck_cents);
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
  if (sort_order !== undefined) {
    if (!Number.isInteger(sort_order)) return res.status(400).json({ error: 'Invalid order' });
    set('sort_order', sort_order);
  }
  if (sets.length === 0) return res.status(400).json({ error: 'Nothing to update' });

  try {
    values.push(id);
    const { rowCount } = await pool.query(
      `UPDATE budget.categories SET ${sets.join(', ')} WHERE id = $${values.length}`,
      values,
    );
    if (rowCount === 0) return res.status(404).json({ error: 'Category not found' });
    const { rows } = await pool.query(`${SELECT} WHERE c.id = $1`, [id]);
    res.json(rows[0]);
  } catch (err) {
    if (err.code === PG_UNIQUE) return res.status(409).json({ error: 'That category already exists' });
    if (err.code === PG_CHECK) return res.status(400).json({ error: SCHEDULE_ERROR });
    throw err;
  }
});

// Only unused categories can be deleted; ones with history are archived instead
router.delete('/categories/:id', async (req, res) => {
  const { id } = req.params;
  if (!isUuid(id)) return res.status(404).json({ error: 'Category not found' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'SELECT EXISTS (SELECT 1 FROM budget.transactions WHERE category_id = $1) AS used',
      [id],
    );
    if (rows[0].used) {
      await client.query('ROLLBACK');
      return res
        .status(409)
        .json({ error: 'This category has transactions. Archive it instead.' });
    }
    await client.query('DELETE FROM budget.budgets WHERE category_id = $1', [id]);
    const { rowCount } = await client.query('DELETE FROM budget.categories WHERE id = $1', [id]);
    await client.query('COMMIT');
    if (rowCount === 0) return res.status(404).json({ error: 'Category not found' });
    res.status(204).end();
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

export default router;
