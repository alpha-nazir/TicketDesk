// server/src/middleware/auth.js
// Verifies the JWT AND re-checks the user in the DB, so deactivated
// users or role changes take effect immediately (not after token expiry).
const jwt = require('jsonwebtoken');
const pool = require('../config/db');

module.exports = async function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Not authenticated' });

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }

  try {
    const { rows } = await pool.query('SELECT id, role, is_active FROM users WHERE id = $1', [payload.id]);
    const user = rows[0];
    if (!user || !user.is_active) {
      return res.status(401).json({ message: 'Account is disabled' });
    }
    req.user = { id: user.id, role: user.role };
    next();
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};