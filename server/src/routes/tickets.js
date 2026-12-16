// server/src/routes/tickets.js
const express = require('express');
const { z } = require('zod');
const pool = require('../config/db');
const auth = require('../middleware/auth');
const allowRoles = require('../middleware/role');
const { notify, getIO } = require('../services/notify');
const { runTriage } = require('../services/ai');

const router = express.Router();
router.use(auth);

// SLA hours by priority
const SLA_HOURS = { urgent: 4, high: 24, medium: 48, low: 72 };
const dueFrom = (date, priority) =>
  new Date(new Date(date).getTime() + SLA_HOURS[priority] * 60 * 60 * 1000);

const STATUSES = ['open', 'in_progress', 'waiting_customer', 'resolved', 'closed'];
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];

// Allowed sort options (user input is looked up here, never put into SQL directly)
const SORTS = {
  newest: 't.created_at DESC',
  oldest: 't.created_at ASC',
  due: 't.due_at ASC NULLS LAST',
  priority:
    "CASE t.priority WHEN 'urgent' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 ELSE 4 END, t.created_at DESC",
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Malformed ids get a clean 404 here and never reach the database
router.param('id', (req, res, next, id) =>
  UUID_RE.test(id) ? next() : res.status(404).json({ message: 'Ticket not found' })
);

const createSchema = z.object({
  subject: z.string().min(3).max(200),
  description: z.string().min(5),
  priority: z.enum(PRIORITIES).default('medium'),
  category_id: z.number().int().optional(),
});

const updateSchema = z
  .object({
    status: z.enum(STATUSES).optional(),
    priority: z.enum(PRIORITIES).optional(),
  })
  .refine((d) => d.status || d.priority, { message: 'Nothing to update' });

const logHistory = (client, ticketId, actorId, action, oldV, newV) =>
  client.query(
    `INSERT INTO ticket_history (ticket_id, actor_id, action, old_value, new_value)
     VALUES ($1, $2, $3, $4, $5)`,
    [ticketId, actorId, action, oldV, newV]
  );

// Can this user see this ticket?
const canAccess = (user, ticket) =>
  user.role === 'admin' ||
  (user.role === 'customer' && ticket.customer_id === user.id) ||
  (user.role === 'agent' && ticket.assigned_to === user.id);

// Tell everyone viewing this ticket to refresh
const emitTicketUpdate = (ticketId) => {
  const io = getIO();
  if (io) io.to(`ticket:${ticketId}`).emit('ticket:updated', { ticketId });
};

// ---------- CREATE (customer) ----------
router.post('/', allowRoles('customer'), async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Invalid input', errors: parsed.error.flatten().fieldErrors });
  }
  const { subject, description, priority, category_id } = parsed.data;
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const due = dueFrom(new Date(), priority);
    const { rows } = await client.query(
      `INSERT INTO tickets (customer_id, subject, description, priority, category_id, due_at)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [req.user.id, subject, description, priority, category_id || null, due]
    );
    await logHistory(client, rows[0].id, req.user.id, 'created', null, 'open');

    // Let every admin know a new ticket arrived
    const admins = await client.query("SELECT id FROM users WHERE role = 'admin' AND is_active");
    for (const a of admins.rows) {
      await notify(client, a.id, rows[0].id, `New ticket #${rows[0].ticket_no}: ${subject}`);
    }
    await client.query('COMMIT');
    runTriage(rows[0].id); // runs in the background, never blocks or fails ticket creation
    res.status(201).json({ ticket: rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  } finally {
    client.release();
  }
});

// ---------- LIST (role scoped, search, filters, sort, pagination) ----------
// GET /api/tickets?status=open&priority=high&q=refund&assigned=unassigned&sort=due&page=1&limit=10
router.get('/', async (req, res) => {
  const { status, priority, category_id, q, overdue, assigned, sort } = req.query;
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 10, 1), 50);

  const where = [];
  const params = [];
  const add = (sql, val) => {
    params.push(val);
    where.push(sql.replace('?', `$${params.length}`));
  };

  // Role scoping
  if (req.user.role === 'customer') add('t.customer_id = ?', req.user.id);
  if (req.user.role === 'agent') add('t.assigned_to = ?', req.user.id);

  // Filters
  if (status && STATUSES.includes(status)) add('t.status = ?', status);
  if (priority && PRIORITIES.includes(priority)) add('t.priority = ?', priority);
  if (category_id && !Number.isNaN(parseInt(category_id))) add('t.category_id = ?', parseInt(category_id));
  if (q) add("t.search_vector @@ plainto_tsquery('english', ?)", q);
  if (overdue === 'true') {
    where.push("t.due_at < NOW() AND t.status NOT IN ('resolved','closed')");
  }

  // Admin only: filter by agent or unassigned
  if (req.user.role === 'admin' && assigned === 'unassigned') {
    where.push('t.assigned_to IS NULL');
  } else if (req.user.role === 'admin' && UUID_RE.test(assigned || '')) {
    add('t.assigned_to = ?', assigned);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  params.push(limit, (page - 1) * limit);

  try {
    const { rows } = await pool.query(
      `SELECT t.id, t.ticket_no, t.subject, t.status, t.priority, t.due_at, t.created_at,
              t.assigned_to, c.name AS category, u.name AS customer_name, a.name AS agent_name,
              (t.due_at < NOW() AND t.status NOT IN ('resolved','closed')) AS is_overdue,
              COUNT(*) OVER() AS total
       FROM tickets t
       JOIN users u ON u.id = t.customer_id
       LEFT JOIN users a ON a.id = t.assigned_to
       LEFT JOIN categories c ON c.id = t.category_id
       ${whereSql}
       ORDER BY ${SORTS[sort] || SORTS.newest}
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    const total = rows.length ? parseInt(rows[0].total) : 0;
    res.json({
      tickets: rows.map(({ total, ...r }) => r),
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

// ---------- STATS (role scoped) ----------
// Must stay ABOVE '/:id' or Express treats "stats" as a ticket id
router.get('/stats/summary', async (req, res) => {
  const params = [];
  let scope = '';
  if (req.user.role === 'customer') {
    params.push(req.user.id);
    scope = 'WHERE customer_id = $1';
  }
  if (req.user.role === 'agent') {
    params.push(req.user.id);
    scope = 'WHERE assigned_to = $1';
  }

  try {
    const { rows } = await pool.query(
      `SELECT
         COUNT(*)::int AS total,
         COUNT(*) FILTER (WHERE status = 'open')::int AS open,
         COUNT(*) FILTER (WHERE status = 'in_progress')::int AS in_progress,
         COUNT(*) FILTER (WHERE status = 'waiting_customer')::int AS waiting_customer,
         COUNT(*) FILTER (WHERE status IN ('resolved','closed'))::int AS resolved,
         COUNT(*) FILTER (WHERE due_at < NOW() AND status NOT IN ('resolved','closed'))::int AS overdue
       FROM tickets ${scope}`,
      params
    );
    res.json({ stats: rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

// ---------- DETAIL ----------
router.get('/:id', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT t.*, c.name AS category, u.name AS customer_name, u.email AS customer_email,
              a.name AS agent_name
       FROM tickets t
       JOIN users u ON u.id = t.customer_id
       LEFT JOIN users a ON a.id = t.assigned_to
       LEFT JOIN categories c ON c.id = t.category_id
       WHERE t.id = $1`,
      [req.params.id]
    );
    const ticket = rows[0];
    if (!ticket || !canAccess(req.user, ticket)) {
      return res.status(404).json({ message: 'Ticket not found' });
    }
    delete ticket.search_vector;

    const history = await pool.query(
      `SELECT h.action, h.old_value, h.new_value, h.created_at, u.name AS actor
       FROM ticket_history h LEFT JOIN users u ON u.id = h.actor_id
       WHERE h.ticket_id = $1 ORDER BY h.created_at ASC`,
      [ticket.id]
    );
    res.json({ ticket, history: history.rows });
  } catch (err) {
    // invalid UUID format etc.
    console.error(err.message);
    res.status(404).json({ message: 'Ticket not found' });
  }
});

// ---------- UPDATE status / priority (agent: own tickets, admin: all) ----------
router.patch('/:id', allowRoles('agent', 'admin'), async (req, res) => {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Invalid input' });
  const { status, priority } = parsed.data;
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM tickets WHERE id = $1 FOR UPDATE', [req.params.id]);
    const ticket = rows[0];
    if (!ticket || !canAccess(req.user, ticket)) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Ticket not found' });
    }

    const sets = [];
    const vals = [];
    const push = (col, v) => {
      vals.push(v);
      sets.push(`${col} = $${vals.length}`);
    };

    if (status && status !== ticket.status) {
      push('status', status);
      if (status === 'resolved') sets.push('resolved_at = NOW()');
      await logHistory(client, ticket.id, req.user.id, 'status_changed', ticket.status, status);
      await notify(
        client,
        ticket.customer_id,
        ticket.id,
        `Ticket #${ticket.ticket_no} status changed to ${status.replace(/_/g, ' ')}`
      );
    }
    if (priority && priority !== ticket.priority) {
      push('priority', priority);
      push('due_at', dueFrom(ticket.created_at, priority)); // recompute SLA
      await logHistory(client, ticket.id, req.user.id, 'priority_changed', ticket.priority, priority);
    }

    if (!sets.length) {
      await client.query('ROLLBACK');
      return res.json({ ticket });
    }

    vals.push(ticket.id);
    const updated = await client.query(
      `UPDATE tickets SET ${sets.join(', ')} WHERE id = $${vals.length} RETURNING *`,
      vals
    );
    await client.query('COMMIT');
    emitTicketUpdate(ticket.id);
    const out = updated.rows[0];
    delete out.search_vector;
    res.json({ ticket: out });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '22P02') return res.status(404).json({ message: 'Ticket not found' });
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  } finally {
    client.release();
  }
});

// ---------- ASSIGN (admin only) ----------
router.patch('/:id/assign', allowRoles('admin'), async (req, res) => {
  const parsed = z.object({ agent_id: z.string().uuid() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'agent_id (uuid) required' });
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const agent = await client.query(
      "SELECT id, name FROM users WHERE id = $1 AND role = 'agent' AND is_active",
      [parsed.data.agent_id]
    );
    if (!agent.rowCount) {
      await client.query('ROLLBACK');
      return res.status(400).json({ message: 'Agent not found' });
    }
    const { rows } = await client.query(
      'SELECT assigned_to, status, customer_id, ticket_no FROM tickets WHERE id = $1 FOR UPDATE',
      [req.params.id]
    );
    if (!rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Ticket not found' });
    }

    const newStatus = rows[0].status === 'open' ? 'in_progress' : rows[0].status;
    const updated = await client.query(
      'UPDATE tickets SET assigned_to = $1, status = $2 WHERE id = $3 RETURNING id, assigned_to, status',
      [agent.rows[0].id, newStatus, req.params.id]
    );
    await logHistory(client, req.params.id, req.user.id, 'assigned', rows[0].assigned_to, agent.rows[0].id);
    await notify(client, agent.rows[0].id, req.params.id, `Ticket #${rows[0].ticket_no} was assigned to you`);
    await notify(
      client,
      rows[0].customer_id,
      req.params.id,
      `Ticket #${rows[0].ticket_no} was assigned to ${agent.rows[0].name}`
    );
    await client.query('COMMIT');
    emitTicketUpdate(req.params.id);
    res.json({ ticket: updated.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '22P02') return res.status(404).json({ message: 'Ticket not found' });
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  } finally {
    client.release();
  }
});

// ---------- CLOSE (customer closes own ticket) ----------
router.post('/:id/close', allowRoles('customer'), async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'SELECT id, status FROM tickets WHERE id = $1 AND customer_id = $2 FOR UPDATE',
      [req.params.id, req.user.id]
    );
    if (!rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Ticket not found' });
    }
    await client.query("UPDATE tickets SET status = 'closed' WHERE id = $1", [rows[0].id]);
    await logHistory(client, rows[0].id, req.user.id, 'status_changed', rows[0].status, 'closed');
    await client.query('COMMIT');
    emitTicketUpdate(rows[0].id);
    res.json({ message: 'Ticket closed' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err.message);
    res.status(404).json({ message: 'Ticket not found' });
  } finally {
    client.release();
  }
});

module.exports = router;