// server/src/sockets.js
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const pool = require('./config/db');
const { setIO } = require('./services/notify');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function initSockets(httpServer, clientUrl) {
  const io = new Server(httpServer, {
    cors: { origin: clientUrl, credentials: true },
    maxHttpBufferSize: 1e5, // 100 KB cap per socket message
  });

  // Authenticate every connection with the same JWT used for the REST API
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
      const { rows } = await pool.query('SELECT id, role, is_active FROM users WHERE id = $1', [payload.id]);
      if (!rows[0] || !rows[0].is_active) return next(new Error('unauthorized'));
      socket.user = { id: rows[0].id, role: rows[0].role };
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    // Private room for notifications
    socket.join(`user:${socket.user.id}`);

    // Join a ticket room only if the user is allowed to see that ticket
    socket.on('ticket:join', async (ticketId) => {
      if (!UUID_RE.test(String(ticketId))) return;
      try {
        const { rows } = await pool.query('SELECT customer_id, assigned_to FROM tickets WHERE id = $1', [ticketId]);
        const t = rows[0];
        const u = socket.user;
        const allowed =
          t &&
          (u.role === 'admin' ||
            (u.role === 'customer' && t.customer_id === u.id) ||
            (u.role === 'agent' && t.assigned_to === u.id));
        if (!allowed) return;

        socket.join(`ticket:${ticketId}`);
        // Staff-only room: internal notes are emitted here, customers never join it
        if (u.role !== 'customer') socket.join(`ticket:${ticketId}:staff`);
      } catch (err) {
        console.error('ticket:join error', err.message);
      }
    });

    socket.on('ticket:leave', (ticketId) => {
      socket.leave(`ticket:${ticketId}`);
      socket.leave(`ticket:${ticketId}:staff`);
    });
  });

  setIO(io);
  return io;
}

module.exports = { initSockets };