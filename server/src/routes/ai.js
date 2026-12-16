// server/src/routes/ai.js
const express = require('express');
const { z } = require('zod');
const pool = require('../config/db');
const auth = require('../middleware/auth');
const allowRoles = require('../middleware/role');
const { suggestReply } = require('../services/ai');

const router = express.Router();
router.use(auth, allowRoles('agent', 'admin'));

// Simple in-memory rate limit: 10 AI requests per minute per user
const hits = new Map();
function limited(userId) {
  const now = Date.now();
  const recent = (hits.get(userId) || []).filter((t) => now - t < 60000);
  if (recent.length >= 10) {
    hits.set(userId, recent);
    return true;
  }
  recent.push(now);
  hits.set(userId, recent);
  return false;
}

const canAccess = (user, ticket) =>
  user.role === 'admin' || (user.role === 'agent' && ticket.assigned_to === user.id);

// POST /api/ai/suggest-reply   { ticket_id }
router.post('/suggest-reply', async (req, res) => {
  const parsed = z.object({ ticket_id: z.string().uuid() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'ticket_id (uuid) required' });

  if (limited(req.user.id)) {
    return res.status(429).json({ message: 'Too many AI requests. Please wait a minute.' });
  }

  try {
    const t = await pool.query(
      'SELECT id, subject, description, assigned_to FROM tickets WHERE id = $1',
      [parsed.data.ticket_id]
    );
    const ticket = t.rows[0];
    if (!ticket || !canAccess(req.user, ticket)) {
      return res.status(404).json({ message: 'Ticket not found' });
    }

    const m = await pool.query(
      `SELECT m.body, m.is_internal, u.role AS sender_role
       FROM messages m JOIN users u ON u.id = m.sender_id
       WHERE m.ticket_id = $1 ORDER BY m.created_at ASC`,
      [ticket.id]
    );

    const suggestion = await suggestReply(ticket, m.rows);
    res.json({ suggestion });
  } catch (err) {
    console.error('AI suggest-reply failed:', err.message);
    res.status(503).json({ message: 'AI suggestion is unavailable right now. Please write the reply manually.' });
  }
});

module.exports = router;