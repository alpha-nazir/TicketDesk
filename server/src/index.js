// server/src/index.js
const { isProd, port, clientUrls } = require('./config/env'); // loads .env and validates it first
const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const pool = require('./config/db');
const { initSockets } = require('./sockets');
const { apiLimiter, loginLimiter, registerLimiter } = require('./middleware/rateLimit');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();

// Behind Render's proxy, trust one hop so rate limits see the real client IP
if (isProd) app.set('trust proxy', 1);

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })); // security headers
app.use(cors({ origin: clientUrls }));
app.use(express.json({ limit: '100kb' }));

// Health check: confirms server + DB connection
app.get('/health', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT NOW()');
    res.json({ status: 'ok', dbTime: rows[0].now });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 'error', message: 'DB connection failed' });
  }
});

// Rate limits (the stricter ones go first)
app.use('/api/auth/login', loginLimiter);
app.use('/api/auth/register', registerLimiter);
app.use('/api', apiLimiter);

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/tickets', require('./routes/tickets'));
app.use('/api/tickets/:ticketId/messages', require('./routes/messages'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/users', require('./routes/users'));
app.use('/api/categories', require('./routes/categories'));
app.use('/api/ai', require('./routes/ai'));
app.use('/api/analytics', require('./routes/analytics'));

app.use(notFound);
app.use(errorHandler);

// HTTP server + Socket.io share the same port
const server = http.createServer(app);
const io = initSockets(server, clientUrls);

server.listen(port, () => console.log(`Server running on port ${port}`));

// Shut down cleanly when the host restarts the app (deploys send SIGTERM)
function shutdown(signal) {
  console.log(`${signal} received, shutting down`);
  io.close(() => pool.end().finally(() => process.exit(0))); // io.close() also closes the HTTP server
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => console.error('Unhandled rejection:', reason));