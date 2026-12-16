// server/src/middleware/error.js

function notFound(req, res) {
  res.status(404).json({ message: 'Route not found' });
}

// Last middleware: every error ends up here and returns clean JSON,
// so stack traces and database details never reach the client.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  // Errors raised by express.json()
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON body' });
  if (err.type === 'entity.too.large') return res.status(413).json({ message: 'Request body too large' });

  const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) console.error(err);
  res.status(status).json({ message: status === 500 ? 'Server error' : err.message });
}

module.exports = { notFound, errorHandler };