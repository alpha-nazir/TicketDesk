// server/src/services/notify.js
const pool = require('../config/db');

let io = null; // set once in index.js via setIO()
const setIO = (instance) => {
  io = instance;
};
const getIO = () => io;

// db can be the pool or a transaction client
async function notify(db, userId, ticketId, message) {
  if (!userId) return;
  const { rows } = await (db || pool).query(
    `INSERT INTO notifications (user_id, ticket_id, message)
     VALUES ($1, $2, $3) RETURNING *`,
    [userId, ticketId, message]
  );
  // Real-time push to that user's private room
  if (io) io.to(`user:${userId}`).emit('notification', rows[0]);
  return rows[0];
}

module.exports = { notify, setIO, getIO };