// server/src/routes/messages.js
const express = require('express');
const { z } = require('zod');
const pool = require('../config/db');
const auth = require('../middleware/auth');
const { notify, getIO } = require('../services/notify');

// mergeParams lets us read :ticketId from the parent route
const router = express.Router({ mergeParams: true });
router.use(auth);

const messageSchema = z.object({
  body: z.string().min(1).max(5000),
  is_internal: z.boolean().optional().default(false),
});

const canAccess = (user, ticket) =>
  user.role === 'admin' ||
  (user.role === 'customer' && ticket.customer_id === user.id) ||
  (user.role === 'agent' && ticket.assigned_to === user.id);

async function loadTicket(db, id) {
  try {
    const { rows } = await db.query(
      'SELECT id, ticket_no, customer_id, assigned_to, status FROM tickets WHERE id = $1',
      [id]
    );
    return rows[0];
  } catch (err) {
    if (err.code === '22P02') return null; // invalid uuid
    throw err;
  }
}

// ---------- LIST messages ----------
// GET /api/tickets/:ticketId/messages
router.get('/', async (req, res) => {
  try {
    const ticket = await loadTicket(pool, req.params.ticketId);
    if (!ticket || !canAccess(req.user, ticket)) {
      return res.status(404).json({ message: 'Ticket not found' });
    }

    // Customers never see internal notes
    const hideInternal = req.user.role === 'customer' ? 'AND m.is_internal = FALSE' : '';
    const { rows } = await pool.query(
      `SELECT m.id, m.body, m.is_internal, m.created_at,
              u.id AS sender_id, u.name AS sender_name, u.role AS sender_role
       FROM messages m
       JOIN users u ON u.id = m.sender_id
       WHERE m.ticket_id = $1 ${hideInternal}
       ORDER BY m.created_at ASC`,
      [ticket.id]
    );
    res.json({ messages: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

// ---------- POST a reply ----------
// POST /api/tickets/:ticketId/messages   { "body": "...", "is_internal": false }
router.post('/', async (req, res) => {
  const parsed = messageSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Invalid input', errors: parsed.error.flatten().fieldErrors });
  }
  const { body } = parsed.data;
  const isCustomer = req.user.role === 'customer';

  // Only agents/admins can write internal notes
  const isInternal = isCustomer ? false : parsed.data.is_internal;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const ticket = await loadTicket(client, req.params.ticketId);
    if (!ticket || !canAccess(req.user, ticket)) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Ticket not found' });
    }
    if (ticket.status === 'closed') {
      await client.query('ROLLBACK');
      return res.status(400).json({ message: 'Ticket is closed' });
    }

    const { rows } = await client.query(
      `INSERT INTO messages (ticket_id, sender_id, body, is_internal)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [ticket.id, req.user.id, body, isInternal]
    );

    // Workflow: agent replies -> waiting_customer, customer replies -> in_progress
    if (!isInternal) {
      let newStatus = null;
      if (!isCustomer && ['open', 'in_progress'].includes(ticket.status)) newStatus = 'waiting_customer';
      if (isCustomer && ['waiting_customer', 'resolved'].includes(ticket.status)) newStatus = 'in_progress';

      if (newStatus) {
        await client.query('UPDATE tickets SET status = $1 WHERE id = $2', [newStatus, ticket.id]);
        await client.query(
          `INSERT INTO ticket_history (ticket_id, actor_id, action, old_value, new_value)
           VALUES ($1, $2, 'status_changed', $3, $4)`,
          [ticket.id, req.user.id, ticket.status, newStatus]
        );
      }

      // Notify the other side
      if (isCustomer) {
        await notify(client, ticket.assigned_to, ticket.id, `Customer replied on ticket #${ticket.ticket_no}`);
      } else {
        await notify(client, ticket.customer_id, ticket.id, `New reply on your ticket #${ticket.ticket_no}`);
      }
    }

    await client.query('COMMIT');

    // Live update: public replies go to everyone on the ticket,
    // internal notes only to the staff room (customers never receive them)
    const io = getIO();
    if (io) {
      const room = isInternal ? `ticket:${ticket.id}:staff` : `ticket:${ticket.id}`;
      io.to(room).emit('message:new', { ticketId: ticket.id });
    }

    res.status(201).json({ message: rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  } finally {
    client.release();
  }
});

module.exports = router;