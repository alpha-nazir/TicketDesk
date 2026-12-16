// server/src/middleware/rateLimit.js
const { rateLimit } = require('express-rate-limit');

const make = (opts) =>
  rateLimit({
    standardHeaders: 'draft-7', // sends RateLimit-* headers so clients can back off
    legacyHeaders: false,
    ...opts,
  });

const MINUTES_15 = 15 * 60 * 1000;

// Whole API, per IP
exports.apiLimiter = make({
  windowMs: MINUTES_15,
  limit: Number(process.env.API_RATE_LIMIT) || 500,
  message: { message: 'Too many requests. Please slow down and try again shortly.' },
});

// Login: only FAILED attempts count, so demo logins never get blocked,
// but password guessing stops after 10 wrong tries per 15 minutes.
exports.loginLimiter = make({
  windowMs: MINUTES_15,
  limit: Number(process.env.LOGIN_RATE_LIMIT) || 10,
  skipSuccessfulRequests: true,
  message: { message: 'Too many failed login attempts. Please try again in 15 minutes.' },
});

// Registration: stops scripts from creating accounts in bulk
exports.registerLimiter = make({
  windowMs: 60 * 60 * 1000,
  limit: Number(process.env.REGISTER_RATE_LIMIT) || 10,
  message: { message: 'Too many accounts created from this network. Please try again later.' },
});