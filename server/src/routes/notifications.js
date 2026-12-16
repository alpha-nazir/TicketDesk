// server/src/routes/notifications.js
const express = require('express');
const pool = require('../config/db');
const auth = require('../middleware/auth');

const router = express.Router();
router.use(auth);

// GET /api/notifications?unread=true
router.get('/', async (req, res) => {
  try {
    const unreadOnly = req.query.unread === 'true' ? 'AND is_read = FALSE' : '';
    const { rows } = await pool.query(
      `SELECT id, ticket_id, message, is_read, created_at
       FROM notifications
       WHERE user_id = $1 ${unreadOnly}
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.user.id]
    );
    const count = await pool.query(
      'SELECT COUNT(*)::int AS unread FROM notifications WHERE user_id = $1 AND is_read = FALSE',
      [req.user.id]
    );
    res.json({ notifications: rows, unread: count.rows[0].unread });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

// PATCH /api/notifications/read-all   (keep this above /:id/read)
router.patch('/read-all', async (req, res) => {
  try {
    await pool.query('UPDATE notifications SET is_read = TRUE WHERE user_id = $1', [req.user.id]);
    res.json({ message: 'All marked as read' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

// PATCH /api/notifications/:id/read
router.patch('/:id/read', async (req, res) => {
  try {
    const { rowCount } = await pool.query(
      'UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (!rowCount) return res.status(404).json({ message: 'Notification not found' });
    res.json({ message: 'Marked as read' });
  } catch (err) {
    if (err.code === '22P02') return res.status(404).json({ message: 'Notification not found' });
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;