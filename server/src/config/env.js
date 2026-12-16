// server/src/config/env.js
// Loads .env and refuses to start with a missing or weak configuration.
require('dotenv').config();

const isProd = process.env.NODE_ENV === 'production';

const missing = ['DATABASE_URL', 'JWT_SECRET'].filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Missing required environment variables: ${missing.join(', ')}`);
  process.exit(1);
}

if (process.env.JWT_SECRET.length < 32) {
  const msg = 'JWT_SECRET is shorter than 32 characters. Use a long random string.';
  if (isProd) {
    console.error(msg);
    process.exit(1);
  }
  console.warn(`Warning: ${msg}`);
}

if (isProd && !process.env.CLIENT_URL) {
  console.error('CLIENT_URL must be set in production (your frontend URL, used for CORS).');
  process.exit(1);
}

module.exports = {
  isProd,
  port: process.env.PORT || 5000,
  // CLIENT_URL can hold several origins separated by commas
  clientUrls: (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean),
};