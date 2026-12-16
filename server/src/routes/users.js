// server/src/routes/users.js
const express = require('express');
const bcrypt = require('bcrypt');
const { z } = require('zod');
const pool = require('../config/db');
const auth = require('../middleware/auth');
const allowRoles = require('../middleware/role');

const router = express.Router();
router.use(auth, allowRoles('admin'));

// The public demo accounts (login page buttons) can't be disabled or changed,
// so one visitor can't break the demo for the next one.
const DEMO_EMAILS = ['customer@demo.com', 'agent@demo.com', 'admin@demo.com'];

const createSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(6).max(100),
  role: z.enum(['customer', 'agent', 'admin']),
});

const updateSchema = z
  .object({
    is_active: z.boolean().optional(),
    role: z.enum(['customer', 'agent', 'admin']).optional(),
  })
  .refine((d) => d.is_active !== undefined || d.role, { message: 'Nothing to update' });

// GET /api/users?role=agent&q=john
router.get('/', async (req, res) => {
  const { role, q } = req.query;
  const params = [];
  const where = [];

  if (['customer', 'agent', 'admin'].includes(role)) {
    params.push(role);
    where.push(`u.role = $${params.length}`);
  }
  if (q) {
    params.push(`%${q}%`);
    where.push(`(u.name ILIKE $${params.length} OR u.email ILIKE $${params.length})`);
  }

  try {
    const { rows } = await pool.query(
      `SELECT u.id, u.name, u.email, u.role, u.is_active, u.created_at,
              (u.email IN ('customer@demo.com', 'agent@demo.com', 'admin@demo.com')) AS is_demo,
              (SELECT COUNT(*) FROM tickets t
                WHERE t.assigned_to = u.id AND t.status NOT IN ('resolved','closed'))::int AS active_tickets
       FROM users u
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY u.created_at DESC`,
      params
    );
    res.json({ users: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/users  (admin creates agent/admin/customer)
router.post('/', async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Invalid input', errors: parsed.error.flatten().fieldErrors });
  }
  const { name, email, password, role } = parsed.data;

  try {
    const exists = await pool.query('SELECT 1 FROM users WHERE email = $1', [email.toLowerCase()]);
    if (exists.rowCount) return res.status(409).json({ message: 'Email already registered' });

    const hash = await bcrypt.hash(password, 10);
    const { rows } = await pool.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, role, is_active, created_at`,
      [name, email.toLowerCase(), hash, role]
    );
    res.status(201).json({ user: rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

// PATCH /api/users/:id   { is_active?, role? }
router.patch('/:id', async (req, res) => {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Invalid input' });

  if (req.params.id === req.user.id) {
    return res.status(400).json({ message: 'You cannot change your own account here' });
  }

  try {
    const target = await pool.query('SELECT email FROM users WHERE id = $1', [req.params.id]);
    if (target.rows[0] && DEMO_EMAILS.includes(target.rows[0].email)) {
      return res.status(403).json({ message: 'Demo accounts are protected' });
    }
  } catch (err) {
    if (err.code === '22P02') return res.status(404).json({ message: 'User not found' });
    console.error(err);
    return res.status(500).json({ message: 'Server error' });
  }

  const sets = [];
  const vals = [];
  if (parsed.data.is_active !== undefined) {
    vals.push(parsed.data.is_active);
    sets.push(`is_active = $${vals.length}`);
  }
  if (parsed.data.role) {
    vals.push(parsed.data.role);
    sets.push(`role = $${vals.length}`);
  }
  vals.push(req.params.id);

  try {
    const { rows } = await pool.query(
      `UPDATE users SET ${sets.join(', ')} WHERE id = $${vals.length}
       RETURNING id, name, email, role, is_active`,
      vals
    );
    if (!rows[0]) return res.status(404).json({ message: 'User not found' });
    res.json({ user: rows[0] });
  } catch (err) {
    if (err.code === '22P02') return res.status(404).json({ message: 'User not found' });
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;