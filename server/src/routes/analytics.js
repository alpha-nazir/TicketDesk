// server/src/routes/analytics.js
const express = require('express');
const pool = require('../config/db');
const auth = require('../middleware/auth');
const allowRoles = require('../middleware/role');

const router = express.Router();
router.use(auth, allowRoles('admin'));

const RANGES = [7, 30, 90];
const STATUSES = ['open', 'in_progress', 'waiting_customer', 'resolved', 'closed'];
const PRIORITIES = ['urgent', 'high', 'medium', 'low'];

// Everything is scoped to tickets created in the last N days ($1 = N)
const IN_RANGE = 't.created_at >= NOW() - make_interval(days => $1::int)';

// GET /api/analytics?days=30&tz=Asia/Kolkata   (admin only)
router.get('/', async (req, res) => {
  const requested = parseInt(req.query.days, 10);
  const days = RANGES.includes(requested) ? requested : 30;

  try {
    // Only accept a time zone that Postgres knows, otherwise fall back to UTC
    let tz = 'UTC';
    if (typeof req.query.tz === 'string' && req.query.tz.length < 64) {
      const ok = await pool.query('SELECT 1 FROM pg_timezone_names WHERE name = $1', [req.query.tz]);
      if (ok.rows.length) tz = req.query.tz;
    }

    const [summary, status, priority, category, daily, agents] = await Promise.all([
      pool.query(
        `SELECT
           COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE t.status NOT IN ('resolved','closed'))::int AS active,
           COUNT(*) FILTER (WHERE t.due_at < NOW() AND t.status NOT IN ('resolved','closed'))::int AS overdue,
           COUNT(*) FILTER (WHERE t.resolved_at IS NOT NULL)::int AS resolved_count,
           COUNT(*) FILTER (WHERE t.resolved_at IS NOT NULL AND t.resolved_at <= t.due_at)::int AS resolved_in_sla,
           ROUND((AVG(EXTRACT(EPOCH FROM (t.resolved_at - t.created_at)) / 3600)
                  FILTER (WHERE t.resolved_at IS NOT NULL))::numeric, 1)::float AS avg_resolution_hours
         FROM tickets t
         WHERE ${IN_RANGE}`,
        [days]
      ),
      pool.query(`SELECT t.status::text AS name, COUNT(*)::int AS count FROM tickets t WHERE ${IN_RANGE} GROUP BY t.status`, [days]),
      pool.query(`SELECT t.priority::text AS name, COUNT(*)::int AS count FROM tickets t WHERE ${IN_RANGE} GROUP BY t.priority`, [days]),
      pool.query(
        `SELECT COALESCE(c.name, 'Uncategorized') AS name, COUNT(*)::int AS count
         FROM tickets t LEFT JOIN categories c ON c.id = t.category_id
         WHERE ${IN_RANGE}
         GROUP BY 1
         ORDER BY count DESC, name`,
        [days]
      ),
      // One row per day (zero-filled), grouped by the viewer's local calendar day
      pool.query(
        `WITH days AS (
           SELECT generate_series(
             date_trunc('day', NOW() AT TIME ZONE $1::text) - ($2::int - 1) * INTERVAL '1 day',
             date_trunc('day', NOW() AT TIME ZONE $1::text),
             INTERVAL '1 day'
           ) AS day
         )
         SELECT to_char(d.day, 'YYYY-MM-DD') AS day, COUNT(t.id)::int AS count
         FROM days d
         LEFT JOIN tickets t ON date_trunc('day', t.created_at AT TIME ZONE $1::text) = d.day
         GROUP BY d.day
         ORDER BY d.day`,
        [tz, days]
      ),
      pool.query(
        `SELECT u.id, u.name, u.is_active,
                COUNT(t.id) FILTER (WHERE t.status NOT IN ('resolved','closed'))::int AS active,
                COUNT(t.id) FILTER (WHERE t.resolved_at IS NOT NULL)::int AS resolved,
                COUNT(t.id) FILTER (WHERE t.due_at < NOW() AND t.status NOT IN ('resolved','closed'))::int AS overdue,
                ROUND((AVG(EXTRACT(EPOCH FROM (t.resolved_at - t.created_at)) / 3600)
                       FILTER (WHERE t.resolved_at IS NOT NULL))::numeric, 1)::float AS avg_resolution_hours
         FROM users u
         LEFT JOIN tickets t ON t.assigned_to = u.id AND ${IN_RANGE}
         WHERE u.role = 'agent'
         GROUP BY u.id
         ORDER BY resolved DESC, u.name`,
        [days]
      ),
    ]);

    // Make sure every status / priority shows up, even with zero tickets
    const fill = (keys, rows) => keys.map((k) => ({ name: k, count: rows.find((r) => r.name === k)?.count ?? 0 }));

    res.json({
      range: { days, tz },
      summary: summary.rows[0],
      byStatus: fill(STATUSES, status.rows),
      byPriority: fill(PRIORITIES, priority.rows),
      byCategory: category.rows,
      daily: daily.rows,
      agents: agents.rows,
    });
  } catch (err) {
    console.error('analytics error:', err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;