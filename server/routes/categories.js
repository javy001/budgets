import express from 'express';
import pool from '../db.js';
import {
  PG_UNIQUE,
  cleanText,
  isColor,
  isKind,
  isUuid,
} from '../validation.js';

const router = express.Router();

// last_used lets the category picker put recently used categories first
const SELECT = `
  SELECT c.id, c.name, c.kind, c.color, c.archived, c.sort_order,
         (SELECT max(t.created_at) FROM budget.transactions t WHERE t.category_id = c.id)
           AS last_used,
         EXISTS (SELECT 1 FROM budget.transactions t WHERE t.category_id = c.id) AS in_use
  FROM budget.categories c`;

router.get('/categories', async (_req, res) => {
  const { rows } = await pool.query(`${SELECT} ORDER BY c.kind DESC, c.sort_order, c.name`);
  res.json(rows);
});

router.post('/categories', async (req, res) => {
  const { kind, color = '#71717a' } = req.body;
  const name = cleanText(req.body.name);
  if (!name || name.length > 40 || !isKind(kind) || !isColor(color)) {
    return res.status(400).json({ error: 'Name (up to 40 characters), kind and color are required' });
  }
  try {
    const { rows } = await pool.query(
      `INSERT INTO budget.categories (name, kind, color, sort_order)
       VALUES ($1, $2, $3,
         (SELECT coalesce(max(sort_order) + 1, 0) FROM budget.categories WHERE kind = $2))
       RETURNING id`,
      [name, kind, color],
    );
    const { rows: created } = await pool.query(`${SELECT} WHERE c.id = $1`, [rows[0].id]);
    res.status(201).json(created[0]);
  } catch (err) {
    if (err.code === PG_UNIQUE) return res.status(409).json({ error: 'That category already exists' });
    throw err;
  }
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
  const { name, color, archived, sort_order } = req.body;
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
